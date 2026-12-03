const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const express = require('express');
const {rateLimit} = require('express-rate-limit');
const {wrap, db, fail, audit, transaction} = require('./common');
const access = require('./staff-access');
const codes = require('./email-challenge');
const router = express.Router();
const dummy = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);
const regenerate = req => new Promise((ok,no) => req.session.regenerate(err => err ? no(err) : ok()));
const save = req => new Promise((ok,no) => req.session.save(err => err ? no(err) : ok()));
const limit = (count) => rateLimit({windowMs:15*60*1000, limit:count, standardHeaders:'draft-7', legacyHeaders:false, skipSuccessfulRequests:true});
const credentialLimit = limit(24), codeLimit = limit(24), linkLimit = limit(18);
const account = `SELECT s.staff_id,s.email,s.first_name,r.role_name,s.access_version,s.passcode_version,
  (s.field_passcode_hash IS NOT NULL) AS has_pin,(r.role_name<>'field' OR coalesce(s.field_email_override,p.require_email)) AS require_email
  FROM staff s JOIN staff_role r USING(role_id) CROSS JOIN field_access_policy p
  WHERE s.is_active AND NOT s.invitation_pending AND s.staff_id=$1`;
const fetchAccount = async id => (await db.query(account,[id])).rows[0];
const cleanNext = path => typeof path === 'string' && /^\/(?:admin|field)(?:\/[a-z0-9/-]*)?$/.test(path) ? path : '/admin';
const json = req => req.is('application/json');
const form = (res, step, title, values={}) => res.render('workspace/login',{title,step,...values});

async function finish(req,res,user,scope,verified,next) {
  await regenerate(req);
  Object.assign(req.session,{staffId:user.staff_id, accessVersion:user.access_version, scope, emailVerified:verified, verifiedUntil:verified ? Date.now()+8*3600000 : 0});
  await save(req);
  const destination = !user.has_pin ? '/login/device' : scope==='field' || user.role_name==='field' ? '/field' : cleanNext(next);
  return json(req) ? res.json({destination}) : res.redirect(303,destination);
}
async function challenge(req,res,user,scope,next) {
  await regenerate(req);
  const key = crypto.randomUUID();
  await codes.issue(user.staff_id,key);
  req.session.challenge={id:user.staff_id,version:user.access_version,key,scope,next,ends:Date.now()+600000};
  await save(req);
  return json(req) ? res.json({step:'email'}) : form(res,'email','Check your email');
}
router.use('/login',(_req,res,next)=>{res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});next();});
router.get('/login',(req,res)=>{
  const next=cleanNext(req.query.next);
  if(next==='/field') return res.redirect(303,'/field/offline');
  form(res,'password','Staff sign in',{next});
});
router.post('/login',credentialLimit,wrap(async(req,res)=>{
  const address=String(req.body.email||'').slice(0,255);
  const {rows:[u]}=await db.query('SELECT staff_id,password_hash,access_version FROM staff WHERE lower(email)=lower($1) AND is_active AND NOT invitation_pending',[address]);
  const valid=await bcrypt.compare(String(req.body.password||'').slice(0,128),u?.password_hash?.startsWith('$2')?u.password_hash:dummy);
  const next=cleanNext(req.body.next);
  if(!u || !valid) return form(res.status(401),'password','Staff sign in',{next,address,error:'The email or password was incorrect.'});
  const user=await fetchAccount(u.staff_id);
  if(!user || user.access_version!==u.access_version)fail(401,'Start sign-in again.');
  return challenge(req,res,user,user.role_name==='field'?'field':'office',next);
}));

router.post('/login/field',credentialLimit,wrap(async(req,res)=>{
  const address=String(req.body.email||'').slice(0,255);
  const pin=String(req.body.pin||'').slice(0,72);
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
  const user=await fetchAccount(result.staff_id);
  if(!user || user.access_version!==result.access_version)fail(401,'Start sign-in again.');
  if(req.user?.id===user.staff_id) return res.json({destination:'/field'});
  if(user.require_email) return challenge(req,res,user,'field','/field');
  await audit(db,user.staff_id,'field sign in','staff',user.staff_id);
  return finish(req,res,user,'field',false,'/field');
}));
async function pending(req) {
  const ch=req.session.challenge;
  const user=ch && ch.ends>Date.now() && await fetchAccount(ch.id);
  if(!user || user.access_version!==ch.version) fail(401,'Start sign-in again.');
  return {ch,user};
}
router.post('/login/resend',codeLimit,wrap(async(req,res)=>{
  const {ch}=await pending(req);
  await codes.issue(ch.id,ch.key);
  ch.ends=Date.now()+600000;await save(req);
  return json(req)?res.json({step:'email'}):form(res,'email','Check your email');
}));
router.post('/login/verify',codeLimit,wrap(async(req,res)=>{
  const {ch,user}=await pending(req);
  try {await codes.verify(ch.id,ch.key,req.body.code);}
  catch(err){
    if(err.status!==401 || json(req))throw err;
    return form(res.status(401),'email','Check your email',{error:'Check the code or request a new one.'});
  }
  return finish(req,res,user,ch.scope,true,ch.next);
}));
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
router.get('/login/device',(req,res)=>{
  if(!req.user || !req.session.emailVerified) return res.redirect(303,'/login');
  if(req.user.hasPin && req.session.scope!=='office')return res.redirect(303,'/field');
  form(res,'device',req.user.hasPin?'Change your field passcode':'Set your field passcode',{changing:req.user.hasPin});
});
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
router.post('/logout',(req,res,next)=>req.session.destroy(err=>err?next(err):res.clearCookie('srca.sid').redirect(303,'/')));
async function loadUser(req,res,next){
  try{
    const s=req.session;
    if(s.staffId && ['office','field'].includes(s.scope)){
      const u=await fetchAccount(s.staffId);
      if(u && u.access_version===s.accessVersion && ((s.emailVerified && s.verifiedUntil>Date.now()) || (s.scope==='field' && !u.require_email))){
        const fieldRoute=/^\/(?:field|api\/field)(?:\/|$)/.test(req.path);
        const role=s.scope==='field' || (fieldRoute && u.role_name==='viewer')?'field':u.role_name;
        req.user={id:u.staff_id,name:u.first_name,role,hasPin:u.has_pin};
        if(fieldRoute)Object.assign(req.user,{email:u.email,pinVersion:u.passcode_version,requireEmail:u.require_email,
          offlineUntil:s.verifiedUntil || 0});
        if(!u.has_pin && (fieldRoute || /^\/admin(?:\/|$)/.test(req.path))){
          if(req.path.startsWith('/api/'))return res.status(409).json({setup:'/login/device'});
          return res.redirect(303,'/login/device');
        }
      }
    }
    res.locals.user=req.user||null;
    if(req.user || /^\/(?:login|field|admin|api|milestone)/.test(req.path))res.set('Cache-Control','private, no-store');
    next();
  }catch(err){next(err);}
}
module.exports={router,loadUser};
