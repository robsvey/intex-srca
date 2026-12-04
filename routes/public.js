// Routes for the public donor website: every page anyone can visit, plus the contact/inquiry form.
const express=require('express');
const crypto=require('node:crypto');
const {rateLimit}=require('express-rate-limit');
const {db,wrap,fail,text,id,email,uuid,transaction,tokenHash}=require('../lib/common');
const {roleTypes,donorSupport}=require('../lib/site');
const {published,pageCopy}=require('../lib/records');
const editorial=require('../lib/editorial');
const router=express.Router();
// Rate limit for public forms: 18 posts per 15 minutes per IP, so bots can't flood our CRM.
const limit=rateLimit({windowMs:15*60e3,limit:18,standardHeaders:'draft-7',legacyHeaders:false});
const {chooseOwner,unsubscribeLink}=require('../lib/relationships');
const {paths}=require('../lib/page-content');
const renderPage=require('../lib/render-page');
// This loop makes a GET route for every public page listed in lib/page-content.js.
// The landing page is the "home" entry, which is "/". Each page loads its saved text from the database
// (pageCopy) and then renderPage builds the page with the latest field results.
for(const [slug,path] of Object.entries(paths)){
  router.get(path,wrap(async(req,res)=>renderPage(req,res,slug,pageCopy(slug))));
}
// Profile page for one business. READ: select the business by id, but only if staff marked it published.
router.get('/businesses/:id',wrap(async(req,res)=>{
  const {rows:[business]}=await db.query('SELECT business_id,business_name,description,province,start_date,sustain_target_revenue FROM business WHERE business_id=$1 AND published',[id(req.params.id)]);
  if(!business)fail(404,'This profile is unavailable.');
  const reports=(await published()).filter(r=>r.business_id===business.business_id&&r.kind==='business_metrics');
  res.render('site/business',{publicPage:true,title:business.business_name,business,reports});
}));
// Old links we keep working by redirecting to the new pages.
router.get('/map',(req,res)=>res.redirect('/impact'));
router.get('/partner',(req,res)=>res.redirect('/get-involved'));
router.get('/inquiry',(req,res)=>res.redirect('/contact'));
// POST /inquiries is the CREATE part of our CRM. The contact form on the website posts here.
router.post('/inquiries',limit,wrap(async(req,res)=>{
  const b=req.body;
  // "website" is a hidden field people can't see. Only bots fill it in, so we pretend it worked and ignore it.
  if(b.website) return res.redirect(303,'/thanks');
  const types=(v)=>[...new Set((Array.isArray(v)?v:(v?[v]:[])).map(id))];
  const typesOfSupport=types(b.support),pillars=types(b.pillar);
  // Server-side validation. We check everything again here even though the form checks it, because anyone can skip the browser.
  if(!roleTypes.includes(b.type)||b.consent!=='yes'||!typesOfSupport.length||!pillars.length) fail(400,'Choose an inquiry type, support type and pillar, and confirm permission to contact you.');
  const address=email(b.email), first=text(b.first,50), last=text(b.last,50), country=text(b.country,60), message=text(b.message,4500), key=uuid(b.requestId);
  if(b.locationVersion==='1'){
    const geo=require('../lib/locations.json'),name=geo.countries.find(c=>c.toLowerCase()===country.toLowerCase());
    if(!name)fail(400,'Choose a country from the list.');
    if(geo.regions[name]&&![...geo.regions[name],'Does not apply'].some(r=>r.toLowerCase()===String(b.state||'').trim().toLowerCase()))fail(400,'Choose a state or province.');
  }
  const ngo=b.type==='Other' && b.organizationKind==='NGO';
  const job=text(b.role,100,ngo||['Business','University','Institutional funder'].includes(b.type));
  const org=text(b.organization||(b.type==='University'?b.university:null),150,ngo||['Business','University','Institutional funder'].includes(b.type));
  const university=text(b.university,150,b.type==='University'), program=text(b.program,150,b.type==='University');
  const giving=text(b.giving,30,['Donor','Institutional funder'].includes(b.type));
  const source=Object.values(paths).includes(b.source)?b.source:'/contact';
  // Everything below runs in one transaction: save or update the contact, create the inquiry,
  // link its pillars and support types, and queue the emails. If any step fails nothing is saved.
  const saved=await transaction(async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
    // requestId is a random id put in the form. If someone double-clicks submit we only save the inquiry once.
    if((await c.query('SELECT 1 FROM inquiry WHERE client_uuid=$1',[key])).rowCount)return;
    if(!['University','Business','Volunteer / mentor'].includes(b.type) && (await c.query("SELECT 1 FROM support_type WHERE support_type_id=ANY($1::int[]) AND support_type_name='Mentoring'",[typesOfSupport])).rowCount)fail(400,'Choose a contribution for this inquiry type.');
    if(b.type==='Donor'){
      const eligible=await c.query('SELECT support_type_id FROM support_type WHERE support_type_id=ANY($1::int[]) AND support_type_name=ANY($2::text[])',[typesOfSupport,donorSupport]);
      if(eligible.rowCount!==typesOfSupport.length)fail(400,'Choose funding or an in-kind donation for a donor inquiry.');
    }
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,1))',[address]);
    const preceding=(await c.query('SELECT first_name,last_name,phone,org_name,org_role,country,state FROM contact WHERE lower(email)=$1',[address])).rows[0];
    const incoming={first_name:first,last_name:last,phone:text(b.phone,30,false),org_name:org,org_role:job,country,state:text(b.state,60,false)};
    const differences=preceding?Object.fromEntries(Object.entries(incoming).filter(([k,v])=>v&&v!==preceding[k])):{};
    // Save the contact. If the email is already in our contacts we reuse that contact instead of making a duplicate.
    const {rows:[contact]}=await c.query(`INSERT INTO contact(email,first_name,last_name,phone,org_name,org_role,country,state,newsletter_opt_in)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (lower(email)) DO UPDATE SET newsletter_opt_in=contact.newsletter_opt_in OR excluded.newsletter_opt_in RETURNING contact_id,email,newsletter_opt_in`,
      [address,first,last,text(b.phone,30,false),org,text(b.role,100,false),country,text(b.state,60,false),b.newsletter==='yes']);
    if(b.newsletter==='yes')await c.query('INSERT INTO contact_preference_event(contact_id,subscribed,source) VALUES($1,true,$2)',[contact.contact_id,source]);
    // chooseOwner picks which staff member should handle this inquiry (see lib/relationships.js).
    const owner=await chooseOwner(c,contact.contact_id,pillars);
    // INSERT the inquiry and get its new id back with RETURNING.
    const {rows:[inquiry]}=await c.query(`INSERT INTO inquiry(contact_id,owner_staff_id,inquiry_type,giving_range,university,program,message,consent_to_contact,source_page,client_uuid)
      VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING inquiry_id`,[contact.contact_id,owner?.staff_id,b.type,giving,university,program,message,source,key]);
    const n=inquiry.inquiry_id;
    await c.query('UPDATE inquiry SET organization_kind=$2,submitted_profile=$3,routing_reason=$4 WHERE inquiry_id=$1',[n,ngo?'NGO':null,differences,owner?.reason]);
    // Save the pillars and support types they checked into the two bridge tables (many-to-many).
    for(const [values,table,lookup,col] of [[pillars,'inquiry_pillar','pillar','pillar_id'],[typesOfSupport,'inquiry_support','support_type','support_type_id']]){
      const inserted=await c.query('INSERT INTO '+table+' (inquiry_id,'+col+') SELECT $1,'+col+' FROM '+lookup+' WHERE '+col+'=ANY($2::int[])',[n,values]);
      if(inserted.rowCount!==values.length)fail(400,'The selected options have changed. Reload the inquiry form.');
    }
    if(b.call){
      const added=await c.query('INSERT INTO university_application(call_id,inquiry_id) SELECT id,$2 FROM university_call WHERE id=$1 AND open',[id(b.call),n]);
      if(!added.rowCount||b.type!=='University')fail(400,'Choose an open university project.');
    }
    // Queue a "we got your message" email to the person, and a "new inquiry assigned to you" email to the staff owner.
    await c.query('INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) VALUES ($1,$2,$3,$4,$5)',[n,address,'Your message reached Solomon Rise & Care','Thank you for contacting Solomon Rise & Care. Our team has received your inquiry.'+(contact.newsletter_opt_in?'\n\nManage program updates: '+unsubscribeLink(contact):''),'ack']);
    if(owner) await c.query('INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) VALUES ($1,$2,$3,$4,$5)',[n,owner.email,'A new SRCA inquiry is assigned to you','Sign in to the staff workspace to review inquiry '+n+'.','notify']);
    return n;
  });
  // After saving, ask the AI to triage the inquiry in the background. If it fails the inquiry is still saved.
  if(saved) require('../lib/assistant').triage(saved).catch(()=>{});
  // 303 redirect after a POST so refreshing the thank-you page doesn't submit the form again.
  res.redirect(303,['Donor','Institutional funder'].includes(b.type)?'/thanks?giving=1':'/thanks');
}));
router.get('/thanks',(req,res)=>{
  const giving=req.query.giving==='1';
  res.render('site/thanks',{publicPage:true,giving,photos:editorial.photos,title:res.locals.siteField(giving?'thanks.gift-title':'thanks.general-title')});
});
// University teams get a private link (token) to send progress reports. We only store a hash of the token.
router.get('/milestone/:token',wrap(async(req,res)=>{
  const {rows:[team]}=await db.query("SELECT a.id,c.title FROM university_application a JOIN university_call c ON c.id=a.call_id WHERE token_hash=$1 AND decision='Approved' AND token_expires>now()",[tokenHash(req.params.token)]);
  if(!team)fail(404,'This team link is unavailable.');
  const {rows:plans}=await db.query("SELECT p.id,p.title,p.due_date::text AS day,r.status FROM milestone_plan p LEFT JOIN milestone_report r ON r.plan_id=p.id WHERE p.application_id=$1 ORDER BY p.due_date,p.id",[team.id]);
  const {rows:revisions}=await db.query(`SELECT id,title,body,review_note,review_requested_at::text AS review_version
    FROM milestone_report WHERE application_id=$1 AND status='Changes requested' AND release_approved_by IS NULL
    ORDER BY review_requested_at DESC NULLS LAST,id`,[team.id]);
  res.set({'Referrer-Policy':'no-referrer','Cache-Control':'private, no-store'}).render('site/milestone',{title:team.title,plans,revisions});
}));
// University team submits a milestone report. They can only resubmit if staff asked for changes.
router.post('/milestone/:token',limit,wrap(async(req,res)=>{
  if(req.body.ack!=='yes')fail(400,'Confirm the purpose of this report before sending.');
  const plan=req.body.plan?id(req.body.plan):null,body=text(req.body.body,8000);
  await transaction(async c=>{
    const {rows:[team]}=await c.query("SELECT id FROM university_application WHERE token_hash=$1 AND decision='Approved' AND token_expires>now() FOR UPDATE",[tokenHash(req.params.token)]);
    if(!team)fail(404,'This team link is unavailable.');
    if(req.body.report){
      const result=await c.query(`UPDATE milestone_report SET body=$1,purpose_acknowledged_at=now(),status='Submitted'
        WHERE id=$2 AND application_id=$3 AND status='Changes requested' AND release_approved_by IS NULL
          AND coalesce(review_requested_at::text,'')=$4`,
        [body,id(req.body.report),team.id,req.body.reviewVersion||'']);
      if(!result.rowCount)fail(409,'The office has updated this milestone. Reopen your team link to see the latest request.');
      return;
    }
    const {rows:plans}=await c.query("SELECT id,title FROM milestone_plan WHERE application_id=$1",[team.id]);
    const selected=plans.find(p=>p.id===plan);
    if((plans.length||plan)&&!selected)fail(400,'Choose a scheduled milestone.');
    const result=await c.query(`INSERT INTO milestone_report(application_id,plan_id,title,body,purpose_acknowledged_at) VALUES($1,$2,$3,$4,now())
      ON CONFLICT(plan_id) DO UPDATE SET body=excluded.body,purpose_acknowledged_at=now(),status='Submitted'
      WHERE milestone_report.status='Changes requested' AND milestone_report.release_approved_by IS NULL`,[team.id,plan,selected?.title||text(req.body.title,160),body]);
    if(!result.rowCount)fail(409,'The office already has this milestone report.');
  });
  res.render('message',{title:'Progress report received',message:'The university partnerships team can now review your milestone.'});
}));
module.exports=router;
