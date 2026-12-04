// CRM extras: picking which staff member owns a new inquiry, reviewing the AI triage, changing a contact's email,
// and the unsubscribe link for our newsletter.
const crypto=require('node:crypto');
const express=require('express');
const {db,wrap,fail,email,id,tokenHash,transaction,allowed,audit}=require('./common');
const router=express.Router();
const origin=()=>process.env.PUBLIC_ORIGIN||'https://risesolomons.org';
// The unsubscribe link has a signature in it so nobody can unsubscribe someone else by changing the id in the URL.
const unsubscribeKey=(c)=>crypto.createHmac('sha256',process.env.SESSION_SECRET).update('unsubscribe:'+c.contact_id+':'+c.email).digest('hex');
function unsubscribeLink(c){return origin()+'/preferences/'+c.contact_id+'/'+unsubscribeKey(c);}
// An inquiry owner must be able to sign in and work the office inbox.
const eligibleOwnerSQL = "s.is_active AND NOT s.invitation_pending AND s.password_hash LIKE '$2%' AND r.role_name IN ('admin','editor')";
const eligibleOwnersSQL = `FROM staff s JOIN staff_role r USING(role_id) WHERE ${eligibleOwnerSQL}`;
async function eligibleOwners(client){
  const {rows}=await client.query(`SELECT s.staff_id,s.first_name,s.last_name ${eligibleOwnersSQL}
    ORDER BY s.first_name,s.last_name,s.staff_id`);
  return rows;
}
async function validateOwner(client,owner){
  if(owner && !(await client.query(`SELECT 1 ${eligibleOwnersSQL} AND s.staff_id=$1 FOR SHARE OF s`,[owner])).rowCount){
    fail(400,'Choose an active office editor or administrator as the inquiry owner.');
  }
}
// chooseOwner() assigns a new inquiry. Priority: the staff member who worked with this person before,
// then someone who works in the same program, then whoever has the fewest open inquiries.
async function chooseOwner(c,contactId,pillars){
  // A repeat relationship takes priority over similar program work and current open workload.
  const {rows:[owner]}=await c.query(`SELECT s.staff_id,s.email,
    (SELECT max(i.submitted_at) FROM inquiry i WHERE i.contact_id=$1 AND i.owner_staff_id=s.staff_id) last_contact,
    EXISTS(SELECT 1 FROM inquiry i JOIN inquiry_pillar p USING(inquiry_id) WHERE i.owner_staff_id=s.staff_id AND p.pillar_id=ANY($2::int[])) program_match,
    (SELECT count(*) FROM inquiry i WHERE i.owner_staff_id=s.staff_id AND i.pipeline_stage<>'Closed') workload
    ${eligibleOwnersSQL}
    ORDER BY last_contact DESC NULLS LAST,program_match DESC,workload,s.staff_id LIMIT 1 FOR SHARE OF s`,[contactId,pillars]);
  if(owner)owner.reason=owner.last_contact?'Previously worked with this contact':owner.program_match?'Program experience and available workload':'Fewest open inquiries';
  return owner;
}
// Staff accept or change the AI's suggestion (type, program, priority, spam, owner). UPDATE the inquiry with their choices.
router.post('/admin/crm/:id/review-triage',allowed('admin','editor'),wrap(async(req,res)=>{
  if(req.body.owner==='unavailable')fail(400,'Choose a new owner or select Unassigned.');
  const n=id(req.params.id),b=req.body,owner=b.owner?id(b.owner):null,pillar=b.pillar?id(b.pillar):null;
  if(!require('./site').roleTypes.includes(b.type)||!['routine','follow-up','strategic'].includes(b.priority))fail(400,'Choose a type and priority.');
  await transaction(async c=>{
    const {rows:[item]}=await c.query('SELECT inquiry_id,owner_staff_id,ai_state FROM inquiry WHERE inquiry_id=$1 FOR UPDATE',[n]);
    if(!item)fail(404,'Inquiry unavailable.');
    await validateOwner(c,owner);
    if(pillar&&!(await c.query('SELECT 1 FROM pillar WHERE pillar_id=$1',[pillar])).rowCount)fail(400,'Choose a program.');
    const {rows:[suggestion]}=await c.query('SELECT suggested_type AS type,suggested_pillar_id AS pillar,suggested_value AS priority,suggested_spam AS spam,suggested_owner_id AS owner FROM ai_triage WHERE inquiry_id=$1',[n]);
    const proposed=item.ai_state==='manual'?null:suggestion,reviewed={type:b.type,pillar,priority:b.priority,spam:b.spam==='yes',owner};
    // We save what the AI suggested next to what staff chose, so we can see how often the AI is right.
    await c.query('INSERT INTO triage_review(inquiry_id,staff_id,proposed,reviewed) VALUES($1,$2,$3,$4)',[n,req.user.id,{source:item.ai_state,values:proposed||null},reviewed]);
    await c.query('UPDATE inquiry SET inquiry_type=$2,reviewed_pillar_id=$3,priority=$4,is_spam=$5,owner_staff_id=$6 WHERE inquiry_id=$1',[n,b.type,pillar,b.priority,reviewed.spam,owner]);
    if(proposed)await c.query('UPDATE ai_triage SET overridden=$2 WHERE inquiry_id=$1',[n,Object.keys(reviewed).some(k=>reviewed[k]!==proposed[k])]);
    await audit(c,req.user.id,'review triage','inquiry',n);
  });
  res.redirect(303,'/admin/crm/'+n);
}));
// Changing a contact's email: we send a confirmation link to the new address first, and only update it after they click it.
router.post('/admin/crm/:id/change-email',allowed('admin','editor'),wrap(async(req,res)=>{
  const n=id(req.params.id),address=email(req.body.email),token=crypto.randomBytes(32).toString('hex');
  await transaction(async c=>{
    const {rows:[contact]}=await c.query('SELECT c.* FROM contact c JOIN inquiry i USING(contact_id) WHERE i.inquiry_id=$1 FOR UPDATE OF c',[n]);
    if(!contact)fail(404,'Contact unavailable.');
    if((await c.query('SELECT 1 FROM contact WHERE lower(email)=lower($1)',[address])).rowCount)fail(409,'This address already belongs to a contact.');
    await c.query(`INSERT INTO contact_email_change(contact_id,old_email,new_email,token_hash,expires_at,requested_by)
      VALUES($1,$2,$3,$4,now()+interval '1 day',$5) ON CONFLICT(contact_id) DO UPDATE SET
      old_email=excluded.old_email,new_email=excluded.new_email,token_hash=excluded.token_hash,expires_at=excluded.expires_at,requested_by=excluded.requested_by`,
      [contact.contact_id,contact.email,address,tokenHash(token),req.user.id]);
    await c.query("INSERT INTO mail_outbox(recipient,subject,body,kind) VALUES ($1,'Confirm your SRCA contact email',$2,'verification')",[address,'Confirm this email address for your SRCA contact record: '+origin()+'/confirm-contact/'+token]);
    await audit(c,req.user.id,'request email change','contact',contact.contact_id);
  });
  res.redirect(303,'/admin/crm/'+n);
}));
// The page the contact lands on from that confirmation link. Clicking the button updates their email.
router.route('/confirm-contact/:token')
.get((req,res)=>res.set('Referrer-Policy','no-referrer').render('site/confirm-action',{title:res.locals.siteField('contactPreferences.confirmation-title'),action:res.locals.siteField('contactPreferences.confirmation-action')}))
.post(wrap(async(req,res)=>{
  try{await transaction(async c=>{
    const {rows:[change]}=await c.query('DELETE FROM contact_email_change WHERE token_hash=$1 AND expires_at>now() RETURNING *',[tokenHash(req.params.token)]);
    if(!change)fail(410,'This email change is no longer available.');
    const updated=await c.query('UPDATE contact SET email=$1 WHERE contact_id=$2 AND email=$3',[change.new_email,change.contact_id,change.old_email]);
    if(!updated.rowCount)fail(409,'The contact address has changed.');
    await audit(c,change.requested_by,'confirm email','contact',change.contact_id);
  });}catch(err){if(err.code==='23505')fail(409,'This address is already in use.');throw err;}
  res.render('message',{title:'Email confirmed',message:'The office can now use your confirmed email address.'});
}));
// Unsubscribe from program updates. Sets newsletter_opt_in to false and records when they unsubscribed.
router.route('/preferences/:id/:token')
.get((req,res)=>res.set('Referrer-Policy','no-referrer').render('site/confirm-action',{title:res.locals.siteField('contactPreferences.preferences-title'),action:res.locals.siteField('contactPreferences.preferences-action')}))
.post(wrap(async(req,res)=>{
  await transaction(async c=>{
    const {rows:[contact]}=await c.query('SELECT contact_id,email,newsletter_opt_in FROM contact WHERE contact_id=$1 FOR UPDATE',[id(req.params.id)]);
    const supplied=String(req.params.token);
    if(!contact||!/^[a-f0-9]{64}$/.test(supplied)||!crypto.timingSafeEqual(Buffer.from(unsubscribeKey(contact)),Buffer.from(supplied)))fail(404,'This preference link is unavailable.');
    if(contact.newsletter_opt_in){
      await c.query('UPDATE contact SET newsletter_opt_in=false WHERE contact_id=$1',[contact.contact_id]);
      await c.query("INSERT INTO contact_preference_event(contact_id,subscribed,source) VALUES($1,false,'Unsubscribe link')",[contact.contact_id]);
    }
  });
  res.render('message',{title:'Unsubscribed',message:'You will no longer receive program updates.'});
}));
module.exports={router,chooseOwner,eligibleOwnerSQL,eligibleOwners,validateOwner,unsubscribeLink};
