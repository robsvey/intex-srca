const express=require('express');
const crypto=require('node:crypto');
const {rateLimit}=require('express-rate-limit');
const {db,wrap,fail,text,id,email,uuid,transaction,tokenHash}=require('../lib/common');
const {roleTypes,donorSupport}=require('../lib/site');
const {published,pageCopy}=require('../lib/records');
const editorial=require('../lib/editorial');
const router=express.Router();
const limit=rateLimit({windowMs:15*60e3,limit:18,standardHeaders:'draft-7',legacyHeaders:false});
const {paths}=require('../lib/page-content');
const renderPage=require('../lib/render-page');
router.get('/work',(req,res)=>res.redirect(301,'/about#programs'));
for(const [slug,path] of Object.entries(paths)){
  router.get(path,wrap(async(req,res)=>renderPage(req,res,slug,pageCopy(slug))));
}
router.get('/businesses/:id',wrap(async(req,res)=>{
  const {rows:[business]}=await db.query('SELECT business_id,business_name,description,province,start_date,sustain_target_revenue FROM business WHERE business_id=$1 AND published',[id(req.params.id)]);
  if(!business)fail(404,'This profile is unavailable.');
  const reports=(await published()).filter(r=>r.business_id===business.business_id&&r.kind==='business_metrics');
  res.render('site/business',{publicPage:true,title:business.business_name,business,reports});
}));
router.get('/map',(req,res)=>res.redirect('/impact'));
router.get('/partner',(req,res)=>res.redirect('/get-involved'));
router.get('/inquiry',(req,res)=>res.redirect('/contact'));
router.post('/inquiries',limit,wrap(async(req,res)=>{
  const b=req.body;
  if(b.website) return res.redirect(303,'/thanks');
  const types=(v)=>[...new Set((Array.isArray(v)?v:(v?[v]:[])).map(id))];
  const typesOfSupport=types(b.support),pillars=types(b.pillar);
  if(!roleTypes.includes(b.type)||b.consent!=='yes'||!typesOfSupport.length||!pillars.length) fail(400,'Choose an inquiry type, support type and pillar, and confirm permission to contact you.');
  const address=email(b.email), first=text(b.first,50), last=text(b.last,50), country=text(b.country,60), message=text(b.message,4500), key=uuid(b.requestId);
  const org=text(b.organization||(b.type==='University'?b.university:null),150,['Business','University','Institutional funder'].includes(b.type));
  const university=text(b.university,150,b.type==='University'), program=text(b.program,150,b.type==='University');
  const giving=text(b.giving,30,['Donor','Institutional funder'].includes(b.type));
  const source=Object.values(paths).includes(b.source)?b.source:'/contact';
  const saved=await transaction(async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
    if((await c.query('SELECT 1 FROM inquiry WHERE client_uuid=$1',[key])).rowCount)return;
    if(b.type==='Donor'){
      const eligible=await c.query('SELECT support_type_id FROM support_type WHERE support_type_id=ANY($1::int[]) AND support_type_name=ANY($2::text[])',[typesOfSupport,donorSupport]);
      if(eligible.rowCount!==typesOfSupport.length)fail(400,'Choose funding or an in-kind donation for a donor inquiry.');
    }
    const {rows:[contact]}=await c.query(`INSERT INTO contact(email,first_name,last_name,phone,org_name,org_role,country,state,newsletter_opt_in)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (lower(email)) DO UPDATE SET email=contact.email RETURNING contact_id`,
      [address,first,last,text(b.phone,30,false),org,text(b.role,100,false),country,text(b.state,60,false),b.newsletter==='yes']);
    const {rows:[owner]}=await c.query("SELECT staff_id,email FROM staff JOIN staff_role USING(role_id) WHERE is_active AND password_hash LIKE '$2%' AND role_name IN ('admin','editor') ORDER BY staff_id LIMIT 1");
    const {rows:[inquiry]}=await c.query(`INSERT INTO inquiry(contact_id,owner_staff_id,inquiry_type,giving_range,university,program,message,consent_to_contact,source_page,client_uuid)
      VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING inquiry_id`,[contact.contact_id,owner?.staff_id,b.type,giving,university,program,message,source,key]);
    const n=inquiry.inquiry_id;
    for(const [values,table,lookup,col] of [[pillars,'inquiry_pillar','pillar','pillar_id'],[typesOfSupport,'inquiry_support','support_type','support_type_id']]){
      const inserted=await c.query('INSERT INTO '+table+' (inquiry_id,'+col+') SELECT $1,'+col+' FROM '+lookup+' WHERE '+col+'=ANY($2::int[])',[n,values]);
      if(inserted.rowCount!==values.length)fail(400,'The selected options have changed. Reload the inquiry form.');
    }
    if(b.call){
      const added=await c.query('INSERT INTO university_application(call_id,inquiry_id) SELECT id,$2 FROM university_call WHERE id=$1 AND open',[id(b.call),n]);
      if(!added.rowCount||b.type!=='University')fail(400,'Choose an open university project.');
    }
    await c.query('INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) VALUES ($1,$2,$3,$4,$5)',[n,address,'Your message reached Solomon Rise & Care','Thank you for contacting Solomon Rise & Care. Our team has received your inquiry.','ack']);
    if(owner) await c.query('INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) VALUES ($1,$2,$3,$4,$5)',[n,owner.email,'A new SRCA inquiry is assigned to you','Sign in to the staff workspace to review inquiry '+n+'.','notify']);
    return n;
  });
  if(saved) require('../lib/assistant').triage(saved).catch(()=>{});
  res.redirect(303,['Donor','Institutional funder'].includes(b.type)?'/thanks?giving=1':'/thanks');
}));
router.get('/thanks',(req,res)=>{
  const giving=req.query.giving==='1';
  res.render('site/thanks',{publicPage:true,giving,photos:editorial.photos,title:giving?'We received your gift inquiry':'We received your message'});
});
router.get('/milestone/:token',wrap(async(req,res)=>{
  const {rows:[team]}=await db.query("SELECT c.title FROM university_application a JOIN university_call c ON c.id=a.call_id WHERE token_hash=$1 AND decision='Approved' AND token_expires>now()",[tokenHash(req.params.token)]);
  if(!team)fail(404,'This team link is unavailable.');
  res.set('Referrer-Policy','no-referrer').render('site/milestone',{title:team.title});
}));
router.post('/milestone/:token',limit,wrap(async(req,res)=>{
  const r=await db.query("INSERT INTO milestone_report(application_id,title,body) SELECT id,$2,$3 FROM university_application WHERE token_hash=$1 AND decision='Approved' AND token_expires>now()",[tokenHash(req.params.token),text(req.body.title,160),text(req.body.body,8000)]);
  if(!r.rowCount)fail(404,'This team link is unavailable.');
  res.render('message',{title:'Progress report received',message:'The university partnerships team can now review your milestone.'});
}));
module.exports=router;
