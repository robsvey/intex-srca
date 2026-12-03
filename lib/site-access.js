const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const {rateLimit} = require('express-rate-limit');

const lifetime = 12 * 60 * 60 * 1000;
const accessPath = '/site-access';

function destination(value) {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') ||
      value.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(value)) return '/';
  const url = new URL(value, 'https://site.invalid');
  if (!/^\/(?:[a-z0-9_-][a-z0-9_./-]*)?$/i.test(url.pathname) || url.pathname === accessPath) return '/';
  return url.pathname + url.search;
}

function siteAccess({hash, secret, production, presentation=false}) {
  const router = express.Router();
  if (presentation) {
    router.get(['/field','/field/offline'],(_req,res,next)=>{res.set('X-SRCA-Offline-Mode','device');next();});
    return router;
  }
  if (!production && !hash) return router;
  const configured = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash || '');
  const cookieName = production ? '__Host-srca.access' : 'srca.access';
  // Rotation of either secret invalidates every outstanding site-access cookie.
  const key = crypto.createHmac('sha256', secret).update('srca:site-access:v1:' + (hash || '')).digest();
  const sign = data => crypto.createHmac('sha256', key).update(data).digest('base64url');
  function grantedUntil(cookieHeader) {
    const cookie = (cookieHeader || '').split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='));
    if (!cookie) return 0;
    const token = cookie.slice(cookieName.length+1);
    const parts = /^(\d{13})\.([a-zA-Z0-9_-]{22})\.([a-zA-Z0-9_-]{43})$/.exec(token);
    if (!parts || Number(parts[1]) <= Date.now()) return 0;
    const expected = sign(parts[1]+'.'+parts[2]);
    return crypto.timingSafeEqual(Buffer.from(parts[3]),Buffer.from(expected)) ? Number(parts[1]) : 0;
  }
  function prompt(req,res,status,error='') {
    res.set('X-SRCA-Site-Access','locked');
    const formSubmission = req.method==='POST' && req.path===accessPath;
    const documentRequest = ['GET','HEAD'].includes(req.method) && !req.path.startsWith('/api/') && req.accepts(['html','json'])==='html';
    if (formSubmission || documentRequest) {
      const next = destination(req.method==='POST' ? req.body?.next : req.originalUrl);
      return res.status(status).render('site-access',{next,error});
    }
    return res.status(status).json({error:error || 'Enter the site password to continue.'});
  }
  router.use((req,res,next)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive'});
    res.vary('Cookie');
    if (!configured) return res.status(503).type('text').send('Site access is temporarily unavailable.');
    next();
  });
  const limit = rateLimit({
    windowMs:10*60*1000,limit:15,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false,
    handler:(req,res)=>prompt(req,res,429,'Too many attempts. Try again in 10 minutes.')
  });
  router.post(accessPath,limit,express.urlencoded({extended:false,limit:'10kb'}),async(req,res,next)=>{
    try {
      const password=req.body?.password;
      if (typeof password!=='string' || !password || Buffer.byteLength(password)>72 || !await bcrypt.compare(password,hash)) {
        return prompt(req,res,401,'That password didn’t match. Try again.');
      }
      const until=Date.now()+lifetime;
      const data=until+'.'+crypto.randomBytes(16).toString('base64url');
      res.cookie(cookieName,data+'.'+sign(data),{httpOnly:true,secure:production,sameSite:'lax',path:'/',maxAge:lifetime});
      return res.redirect(303,destination(req.body.next));
    } catch(err) {next(err);}
  });
  router.use((req,res,next)=>{
    const until=grantedUntil(req.headers.cookie);
    // Installed notebooks can receive a cleanup worker before their next unlock.
    if (!until && req.method==='GET' && req.path==='/field/sw.js' && req.get('Service-Worker')==='script') {
      res.set('Service-Worker-Allowed','/field');
      return res.type('js').sendFile(require.resolve('../lib/retire-field-worker.js'));
    }
    if (!until) return prompt(req,res,401);
    if (req.path===accessPath) return res.redirect(303,'/');
    if (req.path==='/field' || req.path==='/field/offline') res.set('X-SRCA-Access-Until',String(until));
    next();
  });
  // Keep malformed password submissions on the lock screen, outside the app error view.
  router.use((err,req,res,next)=>{
    if (req.path!==accessPath) return next(err);
    const status=err.status>=400 && err.status<500 ? err.status : 503;
    return prompt(req,res,status,status===503?'Try again in a moment.':'Check the password and try again.');
  });
  return router;
}

module.exports=siteAccess;
