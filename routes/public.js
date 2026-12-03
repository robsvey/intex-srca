const express=require('express');
const crypto=require('node:crypto');
const {rateLimit}=require('express-rate-limit');
const {db,wrap,fail,text,id,email,uuid,transaction,tokenHash}=require('../lib/common');
const {programs,pages,roleTypes}=require('../lib/site');
const {published,metrics,lookups,pageCopy}=require('../lib/records');
const editorial=require('../lib/editorial');
const router=express.Router();
const limit=rateLimit({windowMs:15*60e3,limit:18,standardHeaders:'draft-7',legacyHeaders:false});
const paths={home:'/',work:'/work',water:'/work/water',education:'/work/education',jobs:'/work/jobs',about:'/about',impact:'/impact',accountability:'/accountability',businesses:'/businesses',partner:'/get-involved',contact:'/contact',university:'/university',privacy:'/privacy',brand:'/brand'};
for(const [slug,path] of Object.entries(paths)){
  router.get(path,wrap(async(req,res)=>{
    const [copy,all]=await Promise.all([pageCopy(slug),['home','impact','accountability','education','water','jobs','businesses'].includes(slug)?published():[]]);
    const province=slug==='impact'&&typeof req.query.province==='string'?req.query.province:'';
    const records=province?all.filter(r=>r.province===province):all;
    const options=(slug==='contact')?await lookups():null;
    const calls=['contact','university'].includes(slug)?(await db.query('SELECT id,title,body FROM university_call WHERE open ORDER BY id DESC')).rows:[];
    const businesses=slug==='businesses'?(await db.query('SELECT business_id,business_name,description,province,start_date FROM business WHERE published ORDER BY business_name')).rows:[];
    const stories=['home','impact','education','water','jobs'].includes(slug)?(await db.query(`SELECT s.story_id,s.title,s.body,p.pillar_name FROM story s JOIN field_entry f USING(field_entry_id) JOIN pillar p ON p.pillar_id=f.pillar_id
      WHERE s.status='published' AND s.withdrawn_at IS NULL AND f.review_status='approved' AND f.public_verified
      AND EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id)
      AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id AND sc.consent_withdrawn_at IS NOT NULL) ORDER BY s.published_at DESC LIMIT 20`)).rows:[];
    const partners=slug==='about'?(await db.query('SELECT partner_name FROM partner WHERE show_publicly ORDER BY partner_name')).rows:[];
    res.render('site/page',{...editorial,publicPage:true,slug,paths,title:copy?.title||pages[slug][0],lead:copy?.body||pages[slug][1],programs,records,mapProvinces:[...new Set(all.map(r=>r.province))],metrics:metrics(all),metricDates:['school_payment','installation','business_metrics'].map(kind=>all.find(r=>r.kind===kind)?.day),province,options,calls,businesses,partners,
      stories,roleTypes,preselected:roleTypes.includes(req.query.type)?req.query.type:'Donor',call:String(req.query.call||''),requestId:crypto.randomUUID(),source:paths[req.query.from]||'/contact'});
  }));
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
