// Main server file. Running "npm start" runs this file.
// dotenv loads settings (database login, secrets) from the .env file into process.env so they are never typed into the code.
require('dotenv').config();
// The packages our server uses. Express is the web framework that handles routes (GET/POST).
const path=require('node:path');
const express=require('express');
// helmet adds security headers. compression shrinks pages so they load faster on slow internet in the Solomon Islands.
const helmet=require('helmet');
const compression=require('compression');
// express-session keeps track of who is logged in. connect-pg-simple saves those sessions in our Postgres "session" table
// instead of in server memory, so people stay logged in even if AWS restarts the server.
const session=require('express-session');
const PgSession=require('connect-pg-simple')(session);
// db is our Postgres connection pool (db/db.js). auth has the staff login routes (lib/auth.js).
const db=require('./db/db');
const auth=require('./lib/auth');
// NODE_ENV is "production" on AWS. We use it to turn on stricter settings (like HTTPS-only cookies) only on the live site.
const production=process.env.NODE_ENV==='production';
// The session secret is used to sign the session cookie so nobody can make a fake one. The app won't start without it.
if (!process.env.SESSION_SECRET || (production && process.env.SESSION_SECRET.length<32)) throw Error('Set SESSION_SECRET to a strong secret before starting.');
const app=express();
app.locals.siteField=require('./lib/site-fields').reader();
app.locals.photoUrl=require('./lib/site-photos').photoUrl;
// Hides the "X-Powered-By: Express" header so we don't advertise what we're running.
app.disable('x-powered-by');
// On AWS every request goes through the Elastic Beanstalk load balancer first. This tells Express to trust it,
// otherwise secure cookies and the visitor's IP address (used for rate limiting) wouldn't work.
app.set('trust proxy',1);
// We use EJS to build our HTML pages on the server. The templates live in the views folder.
app.set('view engine','ejs');
app.set('views',path.join(__dirname,'views'));
// Helmet security headers. The Content Security Policy says where images, embedded videos (YouTube/Vimeo) and styles
// are allowed to load from, which helps block injected scripts. HTTPS-only rules are only turned on in production.
app.use(helmet({referrerPolicy:{policy:'same-origin'},contentSecurityPolicy:{directives:{'img-src':["'self'",'data:','blob:'],'frame-src':["'self'",'https://www.youtube-nocookie.com','https://player.vimeo.com'],'style-src':["'self'","'unsafe-inline'"],'upgrade-insecure-requests':production?[]:null}},strictTransportSecurity:production?undefined:false}));
app.use(compression());
// Simple health check URL. AWS calls this to make sure the app is up.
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
// Site password gate (lib/site-access.js). The whole site is behind one shared password right now,
// so this runs before any page or file is sent.
app.use(require('./lib/site-access')({hash:process.env.SITE_PASSWORD_HASH,secret:process.env.SESSION_SECRET,production,presentation:process.env.PUBLIC_PRESENTATION_ENABLED==='true'}));
// Static files. Photos and brand images come from prototype/assets, and our CSS and browser JavaScript come from public.
app.use('/assets',express.static(path.join(__dirname,'prototype/assets'),{maxAge:'4h',index:false}));
// Headers the field app's service worker file needs (field app, not part of the website).
app.use('/field/sw.js',(_req,res,next)=>{res.set({'Service-Worker-Allowed':'/field','Cache-Control':'private, no-cache'});next();});
app.use(express.static(path.join(__dirname,'public'),{index:false,redirect:false}));
// Retired guide clients must reload. Respond before body parsing and session handling.
app.post('/api/ask-srca',(_req,res)=>res.status(410).set('Cache-Control','no-store').json({error:'Reload the page to use the updated guide.'}));
// These read form posts and JSON bodies into req.body so our routes can use them for creates and updates.
// The page editor gets a bigger size limit because whole pages of text get submitted at once.
app.use('/admin/content',express.urlencoded({extended:false,limit:'384kb'}));
app.use(express.urlencoded({extended:false,limit:'40kb'}));
app.use(express.json({limit:'2mb'}));
// Sessions. When someone logs in we save their staff id in the session, and the session is stored in Postgres.
// The browser only gets a cookie named srca.sid that holds a random session id, not the user's name or password.
app.use(session({name:'srca.sid',store:new PgSession({pool:db,tableName:'session',createTableIfMissing:false}),
  secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,
  // Cookie settings: httpOnly = browser JavaScript can't read it, secure = only sent over HTTPS on the live site,
  // sameSite lax = other websites can't use it to post forms as you, maxAge = it expires after 8 hours.
  cookie:{httpOnly:true,secure:production,sameSite:'lax',maxAge:8*3600e3}}));
// loadUser runs on every request. It checks the session and sets req.user if a staff member is logged in.
app.use(auth.loadUser);
// Our routers, in order: login, CRM contacts and organizations, profile editor, Ask SR&C guide,
// public donor site, field app, and the staff admin workspace.
app.use(['/thanks','/businesses/:id','/confirm-contact/:token','/preferences/:id/:token','/milestone/:token'],
  require('./lib/common').wrap(async(req,res,next)=>{
    const slug=req.baseUrl.startsWith('/businesses/')?'businesses':req.baseUrl.startsWith('/milestone/')?null:'contact';
    res.locals.siteField=await require('./lib/site-fields').publishedReader(slug);
    next();
  }));
app.use(auth.router);
app.use(require('./lib/directory').router);
app.use(require('./lib/relationships').router);
app.use(require('./lib/profile-editor'));
app.use(require('./routes/donor-guide'));
app.use(require('./routes/public'));
app.use(require('./routes/field'));
app.use(require('./routes/admin'));
// If no route matched, show our "page not found" page.
app.use((req,res)=>res.status(404).render('message',{title:'Page not found',message:'That page is unavailable. Return home to find the program or contact you need.'}));
// Error handler. Any route that throws an error ends up here. Users get a friendly message
// and the details are only logged on the server, so nobody sees database errors.
app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  const status=Number(err.status)||500;
  if(status>=500) console.error('Request failed',req.method,req.route?.path||'(route)',err.code||err.name);
  const message=status<500?err.message:'We could not complete this request. Please try again.';
  res.set('Cache-Control','no-store');
  if(req.is('application/json')||req.originalUrl.startsWith('/api/')) return res.status(status).json({error:message});
  res.status(status).render('message',{title:status<500?'Check your request':'Service unavailable',message});
});
// Only start the server when this file is run directly (npm start). The tests load the app without starting it.
if(require.main===module) {
  // On AWS we listen on every network interface. Locally we only listen on our own computer. Port 3000 by default.
  app.listen(process.env.PORT||3000,production?'0.0.0.0':'127.0.0.1',()=>console.log('SRCA server ready'));
  // Also start the background jobs: sending queued emails and cleaning up old photo uploads.
  require('./lib/mail').start();
  require('./lib/media').startCleanup();
}
module.exports=app;
