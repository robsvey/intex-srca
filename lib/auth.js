// Staff login, two-step email verification, password resets and logout. This is our main security file.
const crypto = require('node:crypto');
// bcrypt is how we handle passwords. We never save the real password, only a bcrypt hash of it.
// To check a login, bcrypt hashes what the user typed and compares it to the saved hash.
const bcrypt = require('bcryptjs');
const express = require('express');
// Rate limiting slows down anyone trying to guess passwords.
const {rateLimit} = require('express-rate-limit');
const {wrap, db, fail, audit, transaction} = require('./common');
// staff-access handles invite and reset links. email-challenge emails the one-time sign-in code.
const access = require('./staff-access');
const codes = require('./email-challenge');
const router = express.Router();
// A fake hash we check against when the email doesn't exist. That way a wrong email takes the same time
// as a wrong password, so someone can't figure out which emails have accounts.
const dummy = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);
// These turn the session's callback functions into promises so we can use await.
// regenerate gives the user a brand new session id when they log in, so an old id can't be reused.
const regenerate = req => new Promise((ok,no) => req.session.regenerate(err => err ? no(err) : ok()));
const save = req => new Promise((ok,no) => req.session.save(err => err ? no(err) : ok()));
// Each IP address only gets a certain number of failed tries every 15 minutes. Successful logins don't count.
const limit = (count) => rateLimit({windowMs:15*60*1000, limit:count, standardHeaders:'draft-7', legacyHeaders:false, skipSuccessfulRequests:true});
const credentialLimit = limit(24), codeLimit = limit(24), linkLimit = limit(18);
// Loads one staff member and their role (admin, editor, viewer or field). JOIN staff_role gets the role name.
// Only active staff who have accepted their invite can sign in.
const account = `SELECT s.staff_id,s.email,s.first_name,r.role_name,s.access_version,s.passcode_version,
  (s.field_passcode_hash IS NOT NULL) AS has_pin,(r.role_name<>'field' OR coalesce(s.field_email_override,p.require_email)) AS require_email
  FROM staff s JOIN staff_role r USING(role_id) CROSS JOIN field_access_policy p
  WHERE s.is_active AND NOT s.invitation_pending AND s.staff_id=$1`;
const fetchAccount = async id => (await db.query(account,[id])).rows[0];
// After login we only send people to /admin or /field pages, so nobody can use our login link to send people to another site.
const cleanNext = path => typeof path === 'string' && /^\/(?:admin|field)(?:\/[a-z0-9/-]*)?$/.test(path) ? path : '/admin';
const json = req => req.is('application/json');
const form = (res, step, title, values={}) => res.render('workspace/login',{title,step,...values});

// finish() is what actually logs someone in. It makes a new session and saves their staff id, which part of the app
// they signed into, and when their email check expires (8 hours). That session is what keeps them logged in.
async function finish(req,res,user,scope,verified,next) {
  await regenerate(req);
  Object.assign(req.session,{staffId:user.staff_id, accessVersion:user.access_version, scope, emailVerified:verified, verifiedUntil:verified ? Date.now()+8*3600000 : 0});
  await save(req);
  // New users set up a device passcode first, field workers go to the field app, everyone else goes to /admin.
  const destination = !user.has_pin ? '/login/device' : scope==='field' || user.role_name==='field' ? '/field' : cleanNext(next);
  return json(req) ? res.json({destination}) : res.redirect(303,destination);
}
// challenge() is step 2 of login. Once the password is right we email them a code and remember in the session
// who is waiting to verify. The code expires in 10 minutes.
async function challenge(req,res,user,scope,next,replacementHash) {
  await regenerate(req);
  const key = crypto.randomUUID();
  await codes.issue(user.staff_id,key);
  req.session.challenge={id:user.staff_id,version:user.access_version,key,scope,next,replacementHash,ends:Date.now()+600000};
  await save(req);
  return json(req) ? res.json({step:'email'}) : form(res,'email','Check your email');
}
// Login pages should never be saved in the browser cache.
router.use('/login',(_req,res,next)=>{res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});next();});
// GET /login shows the sign-in form.
router.get('/login',(req,res)=>{
  const next=cleanNext(req.query.next);
  if(next==='/field') return res.redirect(303,'/field/offline');
  form(res,'password','Staff sign in',{next});
});
// POST /login is step 1: check the email and password.
router.post('/login',credentialLimit,wrap(async(req,res)=>{
  const address=String(req.body.email||'').slice(0,255);
  // Look up the staff member by email (case doesn't matter). $1 is a placeholder so the typed email never becomes part of the SQL.
  const {rows:[u]}=await db.query('SELECT staff_id,password_hash,access_version FROM staff WHERE lower(email)=lower($1) AND is_active AND NOT invitation_pending',[address]);
  // bcrypt.compare hashes the typed password and checks it against the saved hash. If there's no user we still
  // compare against the dummy hash so the response time is the same.
  const valid=await bcrypt.compare(String(req.body.password||'').slice(0,128),u?.password_hash?.startsWith('$2')?u.password_hash:dummy);
  const next=cleanNext(req.body.next);
  // Same error for a wrong email or a wrong password, so we don't reveal which emails have accounts.
  if(!u || !valid) return form(res.status(401),'password','Staff sign in',{next,address,error:'The email or password was incorrect.'});
  const user=await fetchAccount(u.staff_id);
  if(!user || user.access_version!==u.access_version)fail(401,'Start sign-in again.');
  // Password was right, so now email them a code (two-step verification).
  return challenge(req,res,user,user.role_name==='field'?'field':'office',next);
}));

// Only rotate after the existing passcode and any required email challenge have been verified.
async function replaceFieldPin(user,hash) {
  return transaction(async c=>{
    const {rows:[updated]}=await c.query(`UPDATE staff SET field_passcode_hash=$1,
      passcode_version=passcode_version+1,access_version=access_version+1
      WHERE staff_id=$2 AND is_active AND access_version=$3 RETURNING access_version`,
      [hash,user.staff_id,user.access_version]);
    if(!updated)fail(409,'Your passcode changed. Sign in again.');
    await audit(c,user.staff_id,'set field passcode','staff',user.staff_id);
    return {...user,access_version:updated.access_version};
  });
}
// Field workers sign in on their phone with their email and a short device passcode (used by the field app).
router.post('/login/field',credentialLimit,wrap(async(req,res)=>{
  const address=String(req.body.email||'').slice(0,255);
  const pin=String(req.body.pin||'').slice(0,72);
  // This runs in a transaction so the failed-attempt counter updates safely. After 8 wrong tries they wait 15 minutes.
  const result=await transaction(async c=>{
    const {rows:[s]}=await c.query(`SELECT staff_id,access_version,field_passcode_hash,field_failures,field_retry_at FROM staff
      WHERE lower(email)=lower($1) AND is_active AND NOT invitation_pending FOR UPDATE`,[address]);
    if (s?.field_retry_at && s.field_retry_at > new Date() && s.field_failures>=8) return null;
    const valid=await bcrypt.compare(pin,s?.field_passcode_hash||dummy);
    if(!s?.field_passcode_hash) return null;
    if(!valid){
      await c.query(`UPDATE staff SET field_failures=CASE WHEN field_retry_at>now() THEN field_failures+1 ELSE 1 END,
        field_retry_at=now()+interval '15 minutes' WHERE staff_id=$1`,[s.staff_id]);
      return null;
    }
    await c.query('UPDATE staff SET field_failures=0,field_retry_at=NULL WHERE staff_id=$1',[s.staff_id]);
    return s;
  });
  if(!result)fail(401,'Check your email address and device passcode. After repeated attempts, wait 15 minutes.');
  let user=await fetchAccount(result.staff_id);
  if(!user || user.access_version!==result.access_version)fail(401,'Start sign-in again.');
  let replacementHash;
  if(pin.length===8){
    if(req.body.replacement==null)return res.json({step:'replace-pin'});
    replacementHash=await access.passcodeHash(req.body.replacement);
  }
  const signedIn=req.user?.id===user.staff_id;
  if(!signedIn && user.require_email)return challenge(req,res,user,'field','/field',replacementHash);
  if(replacementHash)user=await replaceFieldPin(user,replacementHash);
  if(signedIn){
    if(replacementHash){req.session.accessVersion=user.access_version;await save(req);}
    return res.json({destination:'/field'});
  }
  await audit(db,user.staff_id,'field sign in','staff',user.staff_id);
  return finish(req,res,user,'field',false,'/field');
}));
// pending() makes sure there is a sign-in waiting for an email code and that it hasn't expired.
async function pending(req) {
  const ch=req.session.challenge;
  const user=ch && ch.ends>Date.now() && await fetchAccount(ch.id);
  if(!user || user.access_version!==ch.version) fail(401,'Start sign-in again.');
  return {ch,user};
}
// Sends a new email code.
router.post('/login/resend',codeLimit,wrap(async(req,res)=>{
  const {ch}=await pending(req);
  await codes.issue(ch.id,ch.key);
  ch.ends=Date.now()+600000;await save(req);
  return json(req)?res.json({step:'email'}):form(res,'email','Check your email');
}));
// POST /login/verify is step 2: check the emailed code. If it's right, finish() logs them in.
router.post('/login/verify',codeLimit,wrap(async(req,res)=>{
  const {ch,user}=await pending(req);
  try {await codes.verify(ch.id,ch.key,req.body.code);}
  catch(err){
    if(err.status!==401 || json(req))throw err;
    return form(res.status(401),'email','Check your email',{error:'Check the code or request a new one.'});
  }
  const verified=ch.replacementHash?await replaceFieldPin(user,ch.replacementHash):user;
  return finish(req,res,verified,ch.scope,true,ch.next);
}));
// Forgot password emails a reset link. We show the same "check your email" page whether or not the email exists.
router.get('/login/forgot',(_req,res)=>form(res,'forgot','Forgot password?'));
router.post('/login/forgot',rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:'draft-7',legacyHeaders:false}),wrap(async(req,res)=>{
  await transaction(async c=>{
    const {rows:[staff]}=await c.query(`SELECT staff_id,email FROM staff JOIN staff_role USING(role_id)
      WHERE lower(email)=lower($1) AND is_active AND role_name<>'field' AND NOT invitation_pending AND password_hash LIKE '$2%' FOR UPDATE OF staff`,
      [String(req.body.email||'').slice(0,255)]);
    if(staff)await access.queueLink(c,staff,'reset');
  });
  form(res,'requested','Check your email');
}));
// Invite links and password reset links work the same way. The link has a one-time key and the user picks a password,
// which gets hashed with bcrypt before it's saved (see staff-access.js).
for(const purpose of ['invite','reset']){
  const title=purpose==='invite'?'Accept your invitation':'Choose a new password';
  router.get('/login/'+purpose,wrap(async(req,res)=>{
    await access.findLink(db,req.query.key,purpose);
    form(res,purpose,title,{key:req.query.key});
  }));
  router.post('/login/'+purpose,linkLimit,wrap(async(req,res)=>{
    await access.redeem(req.body.key,purpose,req.body.password,req.body.pin);
    await regenerate(req);
    form(res,'ready',purpose==='invite'?'Your account is ready':'Password updated');
  }));
}
// Page where staff set the passcode they use in the field app. They must pass the email code first.
router.get('/login/device',(req,res)=>{
  if(!req.user || !req.session.emailVerified) return res.redirect(303,'/login');
  if(req.user.hasPin && req.session.scope!=='office')return res.redirect(303,'/field');
  form(res,'device',req.user.hasPin?'Change your field passcode':'Set your field passcode',{changing:req.user.hasPin});
});
// Saves a new passcode. It's hashed with bcrypt just like a password. Raising access_version signs out their other devices.
router.post('/login/device',credentialLimit,wrap(async(req,res)=>{
  if(!req.user || !req.session.emailVerified)fail(401,'Sign in with your email code first.');
  const version=await transaction(async c=>{
    const {rows:[s]}=await c.query('SELECT field_passcode_hash,password_hash,access_version FROM staff WHERE staff_id=$1 AND is_active FOR UPDATE',[req.user.id]);
    if(!s || s.access_version!==req.session.accessVersion)fail(409,'Your account changed. Sign in again.');
    if(s.field_passcode_hash && (req.session.scope!=='office' || !await bcrypt.compare(String(req.body.password||'').slice(0,128),s.password_hash)))
      fail(401,'Enter your current office password.');
    const hash=await access.passcodeHash(req.body.pin);
    const {rows:[u]}=await c.query('UPDATE staff SET field_passcode_hash=$2,passcode_version=passcode_version+1,access_version=access_version+1,field_failures=0,field_retry_at=NULL WHERE staff_id=$1 RETURNING access_version',[req.user.id,hash]);
    await audit(c,req.user.id,'set field passcode','staff',req.user.id);
    return u.access_version;
  });
  req.session.accessVersion=version;await save(req);
  res.redirect(303,req.user.role==='field'?'/field':'/admin');
}));
// Logout deletes the session from the database and clears the cookie, then sends them to the home page.
router.post('/logout',(req,res,next)=>req.session.destroy(err=>err?next(err):res.clearCookie('srca.sid').redirect(303,'/')));
// loadUser runs on every request (see index.js). If the session has a staff id, we reload that staff member from the
// database to make sure they're still active and nothing about their access changed. If everything checks out we set req.user.
async function loadUser(req,res,next){
  try{
    const s=req.session;
    if(s.staffId && ['office','field'].includes(s.scope)){
      const u=await fetchAccount(s.staffId);
      if(u && u.access_version===s.accessVersion && ((s.emailVerified && s.verifiedUntil>Date.now()) || (s.scope==='field' && !u.require_email))){
        const fieldRoute=/^\/(?:field|api\/field)(?:\/|$)/.test(req.path);
        const role=s.scope==='field' || (fieldRoute && u.role_name==='viewer')?'field':u.role_name;
        // req.user is how the rest of the app knows who is logged in. Routes use the role to allow or block actions.
        req.user={id:u.staff_id,name:u.first_name,role,hasPin:u.has_pin};
        if(fieldRoute)Object.assign(req.user,{email:u.email,pinVersion:u.passcode_version,requireEmail:u.require_email,
          offlineUntil:s.verifiedUntil || 0});
        if(!u.has_pin && (fieldRoute || /^\/admin(?:\/|$)/.test(req.path))){
          if(req.path.startsWith('/api/'))return res.status(409).json({setup:'/login/device'});
          return res.redirect(303,'/login/device');
        }
      }
    }
    // res.locals.user makes the logged-in user available in every EJS view, which is how the nav shows their name.
    res.locals.user=req.user||null;
    // Pages for logged-in users are never cached, so private info doesn't stay on a shared computer.
    if(req.user || /^\/(?:login|field|admin|api|milestone)/.test(req.path))res.set('Cache-Control','private, no-store');
    next();
  }catch(err){next(err);}
}
module.exports={router,loadUser};
