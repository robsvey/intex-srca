const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const OTP = require('otpauth');
const express = require('express');
const {rateLimit} = require('express-rate-limit');
const {wrap,db,fail,audit,transaction} = require('./common');
const router = express.Router();
const dummy = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);
const key = () => crypto.hkdfSync('sha256',process.env.SESSION_SECRET,'srca-staff','totp-v1',32);
function protect(value) {
  const iv=crypto.randomBytes(12), cipher=crypto.createCipheriv('aes-256-gcm',key(),iv);
  const data=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(v=>v.toString('base64')).join('.');
}
function reveal(value) {
  const [iv,tag,data]=value.split('.').map(x=>Buffer.from(x,'base64'));
  const cipher=crypto.createDecipheriv('aes-256-gcm',key(),iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8');
}
function nextArea(value) { return typeof value==='string' && /^\/(?:field|admin)(?:\/[a-z0-9/-]*)?$/.test(value) ? value : '/admin'; }
const regenerate=req=>new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
const save=req=>new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
const saveLimit=rateLimit({windowMs:15*60*1000,limit:24,standardHeaders:'draft-7',legacyHeaders:false});
const emailMode=()=>process.env.STAFF_VERIFICATION_METHOD==='email';
const mfaRequired=()=>emailMode() || process.env.STAFF_MFA_REQUIRED!=='false';
async function finishLogin(req,res,staffId,role,destination,method){
  await regenerate(req);
  req.session.staffId=staffId;
  req.session.signInMethod=method;
  await save(req);
  res.redirect(303,role==='field'?'/field':destination);
}
router.get('/login',(req,res)=>res.render('workspace/login',{title:'Staff sign in',step:'password',mfaRequired:mfaRequired(),emailMode:emailMode(),destination:nextArea(req.query.next)}));
router.post('/login',saveLimit,wrap(async(req,res)=>{
  const result=await db.query('SELECT staff_id,password_hash,mfa_secret,role_name FROM staff JOIN staff_role USING(role_id) WHERE lower(email)=lower($1) AND is_active',[String(req.body.email||'').slice(0,255)]);
  const user=result.rows[0], candidate=String(req.body.password||'').slice(0,128);
  const valid=await bcrypt.compare(candidate,user?.password_hash?.startsWith('$2')?user.password_hash:dummy);
  if (!valid || !user) return res.status(401).render('workspace/login',{
    title:'Staff sign in',step:'password',mfaRequired:mfaRequired(),emailMode:emailMode(),destination:nextArea(req.body.next),
    loginError:'The email or password was incorrect.',address:String(req.body.email||'').slice(0,255)
  });
  if(!mfaRequired()){
    await audit(db,user.staff_id,'password login','staff',user.staff_id);
    return finishLogin(req,res,user.staff_id,user.role_name,nextArea(req.body.next),'password');
  }
  await regenerate(req);
  if(emailMode() && !(req.body.method==='authenticator' && user.mfa_secret)){
    const key=crypto.randomUUID(),destination=nextArea(req.body.next);
    req.session.challenge={id:user.staff_id,emailKey:key,ends:Date.now()+10*60e3,destination};
    await require('./email-challenge').issue(user.staff_id,key);
    await save(req);
    return res.render('workspace/login',{title:'Check your email',step:'email',destination});
  }
  const newSecret=user.mfa_secret?null:new OTP.Secret({size:20}).base32;
  req.session.challenge={id:user.staff_id,secret:newSecret && protect(newSecret),ends:Date.now()+5*60e3,destination:nextArea(req.body.next)};
  await save(req);
  res.render('workspace/login',{title:'Authenticator verification',step:'totp',secret:newSecret,destination:req.session.challenge.destination});
}));
router.post('/login/resend',saveLimit,wrap(async(req,res)=>{
  const challenge=req.session.challenge;
  if(!challenge?.emailKey || !emailMode() || challenge.ends<Date.now())fail(401,'Start sign-in again.');
  await require('./email-challenge').issue(challenge.id,challenge.emailKey);
  challenge.ends=Date.now()+10*60e3;await save(req);
  res.render('workspace/login',{title:'Check your email',step:'email',destination:challenge.destination});
}));
router.post('/login/verify',saveLimit,wrap(async(req,res)=>{
  const challenge=req.session.challenge;
  if (!challenge || challenge.ends<Date.now()) fail(401,'The sign-in window expired. Start again.');
  if(challenge.emailKey){
    if(!emailMode())fail(401,'Start sign-in again.');
    let role;
    try{role=await require('./email-challenge').verify(challenge.id,challenge.emailKey,req.body.code);}
    catch(err){
      if(err.status!==401)throw err;
      return res.status(401).render('workspace/login',{title:'Check your email',step:'email',destination:challenge.destination,loginError:'Check the code or request a new one.'});
    }
    return finishLogin(req,res,challenge.id,role,challenge.destination,'email');
  }
  const role=await transaction(async c=>{
    const {rows:[u]}=await c.query('SELECT s.*,r.role_name FROM staff s JOIN staff_role r USING(role_id) WHERE s.staff_id=$1 AND s.is_active FOR UPDATE OF s',[challenge.id]);
    if (!u || (!u.mfa_secret && !challenge.secret)) fail(401,'Start sign-in again.');
    const stored=u.mfa_secret||challenge.secret;
    const otp=new OTP.TOTP({secret:reveal(stored)});
    const now=Date.now();
    const delta=otp.validate({token:String(req.body.code||''),window:1,timestamp:now});
    const step=Math.floor(now/30000)+delta;
    if (delta===null || (u.last_totp_step!=null && step<=Number(u.last_totp_step))) fail(401,'Enter a fresh six-digit code from your authenticator.');
    await c.query('UPDATE staff SET mfa_secret=$1,mfa_enabled=true,last_totp_step=$2 WHERE staff_id=$3',[stored,step,u.staff_id]);
    await audit(c,u.staff_id,'login','staff',u.staff_id);
    return u.role_name;
  });
  await finishLogin(req,res,challenge.id,role,challenge.destination,'totp');
}));
router.post('/logout',(req,res,next)=>req.session.destroy(err=>err?next(err):res.clearCookie('srca.sid').redirect(303,'/')));
async function loadUser(req,res,next) {
  try {
    if (req.session.staffId && (!mfaRequired() || ['totp','email'].includes(req.session.signInMethod))) {
      const result=await db.query('SELECT staff_id AS id,first_name AS name,role_name AS role FROM staff JOIN staff_role USING(role_id) WHERE staff_id=$1 AND is_active',[req.session.staffId]);
      req.user=result.rows[0];
    }
    res.locals.user=req.user || null;
    if(req.user || /^\/(?:login|field|admin|api|milestone)/.test(req.path)) res.set('Cache-Control','private, no-store');
    next();
  } catch(error){next(error);}
}
module.exports={router,loadUser};
