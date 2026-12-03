require('dotenv').config();
const path=require('node:path');
const express=require('express');
const helmet=require('helmet');
const compression=require('compression');
const session=require('express-session');
const PgSession=require('connect-pg-simple')(session);
const db=require('./db/db');
const auth=require('./lib/auth');
const production=process.env.NODE_ENV==='production';
if (!process.env.SESSION_SECRET || (production && process.env.SESSION_SECRET.length<32)) throw Error('Set SESSION_SECRET to a strong secret before starting.');
const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);
app.set('view engine','ejs');
app.set('views',path.join(__dirname,'views'));
app.use(helmet({referrerPolicy:{policy:'same-origin'},contentSecurityPolicy:{directives:{'img-src':["'self'",'data:','blob:'],'frame-src':["'self'",'https://www.youtube-nocookie.com','https://player.vimeo.com'],'style-src':["'self'","'unsafe-inline'"],'upgrade-insecure-requests':production?[]:null}},strictTransportSecurity:production?undefined:false}));
app.use(compression());
app.get('/health',(_req,res)=>res.json({status:'ok'}));
// Modern browsers send Origin on form and fetch mutations. Reject cross-site requests
// before session loading; offline sync uses same-origin credentials.
app.use((req,res,next)=>{
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  if(req.headers['sec-fetch-site']==='cross-site') return res.status(403).send('Cross-site submission blocked.');
  if(req.headers['sec-fetch-site']==='same-origin' && (!req.headers.origin || req.headers.origin==='null')) return next();
  try {
    if (req.headers.origin && new URL(req.headers.origin).host===req.get('host')) return next();
  } catch {}
  return res.status(403).send('Submit this form from the SRCA website.');
});
app.use(require('./lib/site-access')({hash:process.env.SITE_PASSWORD_HASH,secret:process.env.SESSION_SECRET,production,presentation:process.env.PUBLIC_PRESENTATION_ENABLED==='true'}));
app.use('/assets',express.static(path.join(__dirname,'prototype/assets'),{maxAge:'4h',index:false}));
app.use('/field/sw.js',(_req,res,next)=>{res.set({'Service-Worker-Allowed':'/field','Cache-Control':'private, no-cache'});next();});
app.use(express.static(path.join(__dirname,'public'),{index:false,redirect:false}));
app.use('/admin/content',express.urlencoded({extended:false,limit:'384kb'}));
app.use(express.urlencoded({extended:false,limit:'40kb'}));
app.use(express.json({limit:'2mb'}));
app.use(session({name:'srca.sid',store:new PgSession({pool:db,tableName:'session',createTableIfMissing:false}),
  secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,
  cookie:{httpOnly:true,secure:production,sameSite:'lax',maxAge:8*3600e3}}));
app.use(auth.loadUser);
app.use(auth.router);
app.use(require('./lib/directory').router);
app.use(require('./lib/relationships').router);
app.use(require('./lib/profile-editor'));
app.use(require('./routes/donor-guide'));
app.use(require('./routes/public'));
app.use(require('./routes/field'));
app.use(require('./routes/admin'));
app.use((req,res)=>res.status(404).render('message',{title:'Page not found',message:'That page is unavailable. Return home to find the program or contact you need.'}));
app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  const status=Number(err.status)||500;
  if(status>=500) console.error('Request failed',req.method,req.route?.path||'(route)',err.code||err.name);
  const message=status<500?err.message:'We could not complete this request. Please try again.';
  res.set('Cache-Control','no-store');
  if(req.is('application/json')||req.originalUrl.startsWith('/api/')) return res.status(status).json({error:message});
  res.status(status).render('message',{title:status<500?'Check your request':'Service unavailable',message});
});
if(require.main===module) {
  app.listen(process.env.PORT||3000,production?'0.0.0.0':'127.0.0.1',()=>console.log('SRCA server ready'));
  require('./lib/mail').start();
  require('./lib/media').startCleanup();
}
module.exports=app;
