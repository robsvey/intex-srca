// Routes for the staff workspace at /admin (only for logged-in staff). This is where most of our CRUD happens:
// the inquiry CRM, reviewing field reports, editing website pages, consent records, university projects and staff accounts.
const crypto=require('node:crypto');
const {provinces}=require('../lib/field-capture');
const {loadConflicts}=require('../lib/field-conflicts');
const express=require('express');
const {db,wrap,fail,text,id,email,transaction,audit,allowed,tokenHash}=require('../lib/common');
const {stages,roleTypes,pages}=require('../lib/site');
const {verifiedPhotoSQL,publicRecordSQL,donorCardSQL,programProvinceSQL,published,metrics}=require('../lib/records');
const router=express.Router();
// Role checks (see allowed() in lib/common.js):
// read = admins, editors and viewers can look, write = only admins and editors can change things, admin = admins only.
const read=allowed('admin','editor','viewer'),write=allowed('admin','editor'),admin=allowed('admin');
const office=require('../lib/office');
const {eligibleOwnerSQL,eligibleOwners,validateOwner}=require('../lib/relationships');
// Runs before every /admin page. It figures out which sidebar tab to highlight and shows any "Saved" message.
router.use('/admin',(req,res,next)=>{
  res.locals.office=office;
  const [,area,detail]=req.path.split('/');
  const related={conflicts:'field',business:'content',targets:'content',stories:'consent',media:'consent',milestones:'university',export:detail};
  const candidate=Object.hasOwn(related,area)?related[area]:area;
  const key=Object.hasOwn(office.areas,candidate)?candidate:'overview';
  res.locals.errorArea={key,path:key==='overview'?'/admin':'/admin/'+key};
  const path=req.baseUrl+req.path.replace(/\/$/,'');
  if(req.method==='GET' && req.session.officeNotice?.path===path){
    res.locals.notice=req.session.officeNotice.message;
    delete req.session.officeNotice;
    return req.session.save(next);
  }
  next();
});
// saved() stores a short success message in the session, then redirects. The next page shows it once and deletes it.
// Redirecting after a POST means refreshing the page won't submit the form again.
function saved(req,res,path,message){
  req.session.officeNotice={path:path.split(/[?#]/)[0],message};
  // A browser may follow a 303 as soon as the headers arrive, before the response body ends.
  req.session.save(error=>{
    if(error)console.error('Unable to save the workspace confirmation',error.code||error.name);
    res.redirect(303,path);
  });
}
// view() renders the main workspace layout (views/workspace/admin.ejs) with the right section.
function view(res,section,values={}){return res.render('workspace/admin',{section,title:office.areas[section],stages,roleTypes,pages,...values});}
// READ the latest rows from audit_log for the activity feed, with the staff member's first name from a JOIN.
async function recentActivity(limit,includeSignIns=true){
  const {rows}=await db.query(`WITH recent AS (
    SELECT * FROM audit_log WHERE $2 OR action NOT IN ('login','password login','email code login','field sign in')
    ORDER BY audit_id DESC LIMIT $1
  )
  SELECT a.action,a.table_name,a.record_id,a.created_at,s.first_name,s.last_name,pg.slug,
    ph.field_entry_id AS photo_report,x.field_entry_id AS conflict_report,x.alternative_id,
    (SELECT i.inquiry_id FROM inquiry i WHERE a.table_name='contact' AND i.contact_id=a.record_id
       ORDER BY i.submitted_at DESC,i.inquiry_id DESC LIMIT 1) AS contact_inquiry,
    teammate.staff_id AS team_record
  FROM recent a JOIN staff s USING(staff_id)
  LEFT JOIN page_version v ON a.table_name='page_version' AND v.page_version_id=a.record_id
  LEFT JOIN page pg ON pg.page_id=v.page_id
  LEFT JOIN photo ph ON a.table_name='photo' AND ph.photo_id=a.record_id
  LEFT JOIN entry_conflict x ON a.table_name='entry_conflict' AND x.conflict_id=a.record_id
  LEFT JOIN staff teammate ON a.table_name='staff' AND teammate.staff_id=a.record_id AND teammate.is_active
    AND (teammate.invitation_pending OR teammate.field_passcode_hash IS NOT NULL OR teammate.password_hash LIKE '$2%')
  ORDER BY a.audit_id DESC`,[limit,includeSignIns]);
  return rows;
}
// GET /admin is the dashboard staff see right after they log in.
// These are our logged-in metrics: new inquiries, field reports waiting for review, and reports published to the public.
router.get('/admin',read,wrap(async(req,res)=>{
  const {rows:[counts]}=await db.query(`SELECT (SELECT count(*) FROM inquiry WHERE pipeline_stage='New') inquiries,
    (SELECT count(*) FROM field_entry WHERE review_status='pending' AND NOT superseded AND cardinality(missing_details)=0) pending,
    (SELECT count(*) FROM field_entry WHERE NOT superseded AND cardinality(missing_details)>0) missing,
    (SELECT count(*) FROM field_entry WHERE review_status='approved' AND public_verified) published`);
  // Also show the 5 oldest items still waiting (inquiries and field reports) and the 5 latest staff actions.
  const [{rows:waiting},log]=await Promise.all([
    db.query(`SELECT * FROM (
      (SELECT 'crm' kind,i.inquiry_id id,concat_ws(' ',c.first_name,c.last_name) label,i.inquiry_type detail,i.submitted_at waiting_since
       FROM inquiry i JOIN contact c USING(contact_id) WHERE i.pipeline_stage='New' ORDER BY i.submitted_at,i.inquiry_id LIMIT 5)
      UNION ALL
      (SELECT 'field',f.field_entry_id,coalesce(p.project_name,b.business_name,'Field visit'),replace(f.entry_type,'_',' '),f.synced_at
       FROM field_entry f LEFT JOIN project p USING(project_id) LEFT JOIN business b USING(business_id)
       WHERE f.review_status='pending' AND NOT f.superseded AND cardinality(f.missing_details)=0 ORDER BY f.synced_at,f.field_entry_id LIMIT 5)
    ) work ORDER BY waiting_since,kind,id LIMIT 5`),
    recentActivity(5,false)
  ]);
  view(res,'overview',{counts,waiting,log});
}));
// GET /admin/crm is the READ (list) page of our CRM. It shows inquiries with search, filters and paging.
router.get('/admin/crm',read,wrap(async(req,res)=>{
  const value=k=>typeof req.query[k]==='string'?req.query[k].slice(0,80):'';
  const filter=Object.fromEntries(['q','stage','type','owner','pillar'].map(key=>[key,value(key).trim()]));
  filter.queue=['mine','unassigned','due'].includes(req.query.queue)?req.query.queue:'';
  if(['mine','unassigned'].includes(filter.queue))filter.owner='';
  const page=office.pageNumber(req.query.page);
  // One query with optional filters. Each "($1='' OR ...)" means "only filter if the user picked something".
  // "stale" flags inquiries nobody has answered after 5 business days.
  const result=await db.query(`SELECT * FROM (
    SELECT i.inquiry_id,i.inquiry_type,i.pipeline_stage,i.owner_staff_id,i.submitted_at,c.first_name,c.last_name,c.email,c.org_name,
      concat_ws(' ',s.first_name,s.last_name) owner,s.staff_id IS NOT NULL AND NOT (${eligibleOwnerSQL}) AS needs_reassignment,
      (i.pipeline_stage<>'Closed' AND i.first_response_at IS NULL AND
       srca_business_days(i.submitted_at,now())>=5) stale
    FROM inquiry i JOIN contact c USING(contact_id) LEFT JOIN staff s ON s.staff_id=i.owner_staff_id LEFT JOIN staff_role r ON r.role_id=s.role_id
    WHERE ($1='' OR pipeline_stage=$1) AND ($2='' OR inquiry_type=$2) AND ($3='' OR owner_staff_id::text=$3)
      AND ($4='' OR EXISTS(SELECT 1 FROM inquiry_pillar ip WHERE ip.inquiry_id=i.inquiry_id AND ip.pillar_id::text=$4))
      AND ($5='' OR strpos(lower(concat_ws(' ',c.first_name,c.last_name,c.email,c.org_name)),lower($5))>0)
    ) contacts WHERE ($6='' OR ($6='mine' AND owner_staff_id=$7) OR ($6='unassigned' AND owner_staff_id IS NULL) OR ($6='due' AND stale))
    ORDER BY submitted_at DESC,inquiry_id DESC LIMIT $8 OFFSET $9`,
    // We ask for 26 rows when we only show 25. If we get 26 back we know there's a next page.
    [filter.stage,filter.type,filter.owner,filter.pillar,filter.q,filter.queue,req.user.id,office.pageSize+1,(page-1)*office.pageSize]);
  const rows=result.rows.slice(0,office.pageSize);
  const {rows:staff}=await db.query(`SELECT s.staff_id,s.first_name,s.last_name,NOT (${eligibleOwnerSQL}) AS needs_reassignment
    FROM staff s JOIN staff_role r USING(role_id)
    WHERE (${eligibleOwnerSQL}) OR EXISTS(SELECT 1 FROM inquiry i WHERE i.owner_staff_id=s.staff_id)
    ORDER BY s.first_name,s.last_name`);
  const {rows:pillars}=await db.query('SELECT * FROM pillar ORDER BY pillar_id');
  view(res,'crm',{rows,staff,pillars,filter,page,more:result.rows.length>office.pageSize});
}));
// GET /admin/crm/:id is the READ (detail) page for one inquiry. We JOIN contact to get the person's info,
// then load their notes, extra contacts, staff list, and the AI triage suggestion.
router.get('/admin/crm/:id(\\d+)',read,wrap(async(req,res)=>{
  // xmin is a hidden Postgres version number. We use it to catch two staff editing the same contact at the same time.
  const {rows:[item]}=await db.query('SELECT i.*,c.first_name,c.last_name,c.email,c.phone,c.org_name,c.org_role,c.country,c.state,c.xmin::text AS contact_version,concat_ws(\' \',s.first_name,s.last_name) AS owner_name FROM inquiry i JOIN contact c USING(contact_id) LEFT JOIN staff s ON s.staff_id=i.owner_staff_id WHERE inquiry_id=$1',[id(req.params.id)]);
  if(!item)fail(404,'Inquiry unavailable.');
  const {rows:[interests]}=await db.query(`SELECT
    ARRAY(SELECT p.pillar_name FROM inquiry_pillar ip JOIN pillar p USING(pillar_id) WHERE ip.inquiry_id=$1 ORDER BY p.pillar_id) programs,
    ARRAY(SELECT s.support_type_name FROM inquiry_support i JOIN support_type s USING(support_type_id) WHERE i.inquiry_id=$1 ORDER BY s.support_type_id) contributions`,[item.inquiry_id]);
  const {rows:notes}=await db.query('SELECT note_text,created_at FROM contact_note WHERE contact_id=$1 ORDER BY created_at DESC',[item.contact_id]);
  const {rows:people}=await db.query('SELECT first_name,last_name,email,role_title FROM additional_contact WHERE contact_id=$1 ORDER BY additional_contact_id',[item.contact_id]);
  const staff=await eligibleOwners(db);
  const {rows:[reply]}=await db.query("SELECT body,sent_at,recipient FROM mail_outbox WHERE inquiry_id=$1 AND kind='reply'",[item.inquiry_id]);
  const {rows:[suggestion]}=await db.query('SELECT a.*,p.pillar_name,s.first_name owner FROM ai_triage a LEFT JOIN pillar p ON p.pillar_id=a.suggested_pillar_id LEFT JOIN staff s ON s.staff_id=a.suggested_owner_id WHERE a.inquiry_id=$1',[item.inquiry_id]);
  const {rows:pillars}=await db.query('SELECT pillar_id,pillar_name FROM pillar ORDER BY pillar_id');
  const {rows:[lastReview]}=await db.query('SELECT reviewed,created_at FROM triage_review WHERE inquiry_id=$1 ORDER BY id DESC LIMIT 1',[item.inquiry_id]);
  res.render('workspace/inquiry',{suggestion,pillars,lastReview,interests,reply,delivery:require('../lib/mail').enabled(),title:'Inquiry '+item.inquiry_id,item,staff,notes,people,stages,roleTypes,ai:!!process.env.BEDROCK_MODEL_ID});
}));
// POST /admin/crm/:id is the UPDATE route for one inquiry. The form's "action" field says which button was clicked.
router.post('/admin/crm/:id(\\d+)',write,wrap(async(req,res)=>{
  const n=id(req.params.id),b=req.body;
  let replyNotice;
  await transaction(async c=>{
    const {rows:[q]}=await c.query('SELECT * FROM inquiry WHERE inquiry_id=$1 FOR UPDATE',[n]);
    if(!q)fail(404,'Inquiry unavailable.');
    // Edit the contact's name, phone, organization, etc. The xmin check means it only saves if nobody else changed it first.
    if(b.action==='profile'){
      const profile=await c.query(`UPDATE contact SET first_name=$1,last_name=$2,phone=$3,org_name=$4,
        org_role=$5,country=$6,state=$7 WHERE contact_id=$8 AND xmin::text=$9`,
        [text(b.first,50),text(b.last,50),text(b.phone,30,false),text(b.organization,150,false),
         text(b.role,100,false),text(b.country,60),text(b.state,60,false),q.contact_id,text(b.contactVersion,20)]);
      if(!profile.rowCount)fail(409,'This contact has changed. Reopen the inquiry before saving your changes.');
      await audit(c,req.user.id,'update','contact',q.contact_id);
      return;
    }
    // Move the inquiry to a new pipeline stage, change its type, or assign a different owner.
    if(b.action==='update'){
      if(!stages.includes(b.stage)||!roleTypes.includes(b.type))fail(400,'Choose a listed stage and inquiry type.');
      if(b.owner==='unavailable')fail(400,'Choose a new owner or select Unassigned.');
      const owner=b.owner?id(b.owner):null;
      await validateOwner(c,owner);
      const status=({New:'new',Contacted:'responded','In conversation':'in_progress','Partner/Donor':'responded',Closed:'closed'})[b.stage];
      await c.query("UPDATE inquiry SET pipeline_stage=$2,status=$3,owner_staff_id=$4,inquiry_type=$5 WHERE inquiry_id=$1",[n,b.stage,status,owner,b.type]);
      await c.query('UPDATE ai_triage SET overridden=true WHERE inquiry_id=$1 AND suggested_type<>$2',[n,b.type]);
    // Mark that we responded (used for the "no reply after 5 days" warning).
    }else if(b.action==='responded'){
      await c.query('UPDATE inquiry SET first_response_at=coalesce(first_response_at,now()) WHERE inquiry_id=$1',[n]);
    // CREATE a staff note on this contact.
    }else if(b.action==='note'){
      await c.query('INSERT INTO contact_note(contact_id,staff_id,note_text) VALUES($1,$2,$3)',[q.contact_id,req.user.id,text(b.note,3000)]);
    // CREATE an extra person at the same organization.
    }else if(b.action==='person'){
      await c.query('INSERT INTO additional_contact(contact_id,first_name,last_name,email,role_title) VALUES($1,$2,$3,$4,$5)',[q.contact_id,text(b.first,50),text(b.last,50),email(b.email),text(b.role,100,false)]);
    // Save a reply draft, or send it. Sending puts the email in mail_outbox and lib/mail.js sends it through AWS SES.
    }else if(b.action==='draft'||b.action==='send'){
      const draft=text(b.draft,5000);
      let approvedBy=null;
      if(b.action==='send'){
        const {rows:[existing]}=await c.query("SELECT sent_at,body FROM mail_outbox WHERE inquiry_id=$1 AND kind='reply'",[n]);
        if(existing){
          const status=existing.sent_at?'The initial reply has already been sent.':'The initial reply is already queued.';
          // Replies in the outbox include the approving staff member’s sign-off. A replay
          // of the original approval must never overwrite a newer, unsent draft.
          const signoff=existing.body.lastIndexOf('\n\n');
          const queuedDraft=signoff<0?existing.body:existing.body.slice(0,signoff);
          if(draft===queuedDraft){
            replyNotice=status;
            return;
          }
          replyNotice=status+' Your edits were saved as a draft.';
        }else{
          if(!require('../lib/mail').enabled())fail(409,'Email delivery is paused. Save your draft and try again when delivery resumes.');
          if(!q.consent_to_contact)fail(409,'This contact has not consented to a reply.');
          await c.query("INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) SELECT $1,email,$2,$3,'reply' FROM contact WHERE contact_id=$4",[n,'Your inquiry to Solomon Rise & Care',draft+'\n\n'+req.user.name+' · Solomon Rise & Care',q.contact_id]);
          approvedBy=req.user.id;
          replyNotice='Reply queued for delivery.';
        }
      }
      await c.query('UPDATE inquiry SET draft_reply=$2,draft_approved_by=$3 WHERE inquiry_id=$1',[n,draft,approvedBy]);
    }else fail(400,'Unknown action.');
    // Every change is written to the audit log.
    await audit(c,req.user.id,'update','inquiry',n);
  });saved(req,res,'/admin/crm/'+n,replyNotice||({responded:'Response recorded.',profile:'Contact information saved.',update:'Contact details saved.',note:'Staff note added.',person:'Contact added.',draft:'Reply draft saved.'})[b.action]);
}));
// Re-run the AI triage for one inquiry.
router.post('/admin/crm/:id/triage',write,wrap(async(req,res)=>{await require('../lib/assistant').triage(id(req.params.id));saved(req,res,'/admin/crm/'+id(req.params.id),'Triage refreshed.');}));
// Ask the AI (AWS Bedrock) to write a reply draft. Staff read and edit it before sending, it never sends on its own.
router.post('/admin/crm/:id/ai',write,wrap(async(req,res)=>{
  const n=id(req.params.id);let draft;
  try{draft=await require('../lib/assistant').suggest(n);}catch{}
  if(!draft)fail(503,'AI is unavailable. The inquiry is saved and staff can write a reply manually.');
  await transaction(async c=>{await c.query('UPDATE inquiry SET draft_reply=$2,draft_approved_by=NULL WHERE inquiry_id=$1',[n,draft]);await audit(c,req.user.id,'draft','inquiry',n);});
  saved(req,res,'/admin/crm/'+n,'Reply suggestion saved.');
}));
// GET /admin/field is the review queue for reports sent in from the field app. Staff approve or reject each one
// before anything shows on the public site.
function fieldListFilters(query){
  const queue=['pending','approved','rejected','public','missing','filed','archive'].includes(query.queue)?query.queue:'';
  const project=query.project?id(query.project):null;
  const q=text(query.q,100,false)||'';
  const page=office.pageNumber(query.page);
  const from=query.from==='all' && !queue && !project && !q && page===1?'all':'';
  return {queue,project,q,page,from};
}
async function renderFieldReview(req,res,invalidReview=null){
  const entry=invalidReview?id(req.params.id):req.query.entry?id(req.query.entry):null;
  const filters=fieldListFilters(invalidReview?req.body:req.query);
  const {queue,project,q,page}=filters;
  const result=await db.query(`SELECT f.*,row_to_json(card) donor, ${programProvinceSQL} program_province, nullif(p.province,'') project_province,
    coalesce(f.school_name,p.project_name,b.business_name,f.business_hint,replace(f.entry_type,'_',' ')) target,s.first_name officer,
    (f.review_status='pending' AND f.synced_at<now()-interval '7 days') stale,
    (${publicRecordSQL}) report_public,
    ARRAY(SELECT json_build_object('id',ph.photo_id,'kind',ph.original_kind,'caption',ph.caption,
                    'withdrawn',ph.withdrawn_at,'source',ph.field_entry_id)
          FROM (SELECT photo_id FROM photo WHERE field_entry_id=f.field_entry_id
                UNION SELECT ref.photo_id FROM receipt_evidence_reference ref
                      JOIN photo original USING(photo_id)
                      WHERE ref.field_entry_id=f.field_entry_id AND original.original_kind='paper') evidence
          JOIN photo ph USING(photo_id) ORDER BY ph.photo_id) photos
    FROM field_entry f LEFT JOIN project p USING(project_id) LEFT JOIN business b USING(business_id) JOIN staff s ON s.staff_id=f.recorded_by
    CROSS JOIN LATERAL (SELECT ${donorCardSQL}) card
    WHERE $2::int=f.field_entry_id OR ($2 IS NULL AND ($5::int IS NULL OR f.project_id=$5) AND (NOT f.superseded OR $1='archive')
      AND ($6::text='' OR strpos(lower(f.school_name),lower($6))>0 OR strpos(lower(p.project_name),lower($6))>0
        OR strpos(lower(f.village),lower($6))>0 OR to_char(f.entry_date,'YYYY-MM-DD')=$6
        OR lower(to_char(f.entry_date,'FMDD Mon YYYY'))=lower($6) OR f.field_entry_id::text=regexp_replace($6,'^#',''))
      AND ($1='' OR ($1='archive' AND f.superseded) OR ($1='missing' AND cardinality(f.missing_details)>0) OR ($1='filed' AND f.filed) OR ($1='rejected' AND f.review_status='rejected') OR (f.review_status=$1 AND NOT f.filed AND cardinality(f.missing_details)=0) OR ($1='public' AND f.review_status='approved' AND f.public_verified)))
    ORDER BY (f.review_status='pending') DESC, f.synced_at DESC,f.field_entry_id DESC LIMIT $3 OFFSET $4`,[queue,entry,office.pageSize+1,entry?0:(page-1)*office.pageSize,project,q]);
  const conflicts=entry?[]:await loadConflicts(db);
  // Find projects that look like duplicates (same name or same village) so staff can merge them.
  const {rows:similar}=await db.query(`SELECT a.project_id a_id,b.project_id b_id,a.project_name a_name,b.project_name b_name,a.village a_place,b.village b_place
    FROM project a JOIN project b ON a.project_id<b.project_id AND a.pillar_id=b.pillar_id
    AND (lower(trim(a.project_name))=lower(trim(b.project_name)) OR (length(a.village)>0 AND lower(a.village)=lower(b.village)))
    WHERE (a.field_uuid IS NOT NULL OR b.field_uuid IS NOT NULL) AND a.merged_into IS NULL AND b.merged_into IS NULL
    AND NOT EXISTS(SELECT 1 FROM field_project_distinct d WHERE d.first_id=a.project_id AND d.second_id=b.project_id) ORDER BY a.project_id LIMIT 25`);
  const {rows:businessList}=await db.query('SELECT business_id,business_name,province FROM business ORDER BY business_name');
  view(res,'field',{filters,q,invalidReview,similar,provinces,businessList,project,rows:result.rows.slice(0,office.pageSize),conflicts,queue,entry,page,more:result.rows.length>office.pageSize});
}
router.get('/admin/field',read,wrap((req,res)=>renderFieldReview(req,res)));
// Merge two duplicate projects, or mark them as different.
router.post('/admin/field-projects/reconcile',write,wrap(async(req,res)=>{
  const first=id(req.body.first),second=id(req.body.second);
  if(first>=second)fail(400,'Choose two different projects.');
  await transaction(async c=>{
    const {rows}=await c.query('SELECT * FROM project WHERE project_id IN($1,$2) ORDER BY project_id FOR UPDATE',[first,second]);
    if(rows.length!==2||rows.some(p=>p.merged_into)||rows[0].pillar_id!==rows[1].pillar_id)fail(409,'These projects changed. Refresh the list.');
    if(req.body.choice==='distinct'){
      await c.query('INSERT INTO field_project_distinct VALUES ($1,$2) ON CONFLICT DO NOTHING',[first,second]);
    }else if(req.body.choice==='merge'){
      await c.query('UPDATE field_entry SET project_id=$1 WHERE project_id=$2',[first,second]);
      await c.query('UPDATE project SET merged_into=$1 WHERE project_id=$2 OR merged_into=$2',[first,second]);
    }else fail(400,'Choose how to handle these projects.');
    await audit(c,req.user.id,req.body.choice,'project',second);
  });
  saved(req,res,'/admin/field','Project directory updated.');
}));
// POST /admin/field/:id saves the review decision (approved, rejected, pending) for one field report.
// The version number makes sure nobody else reviewed it at the same time.
function reviewError(field,message,status=400){
  throw Object.assign(new Error(message),{status,reviewField:field});
}
async function saveFieldReview(n,b,reviewer){
  if(!['approved','rejected','pending'].includes(b.status))fail(400,'Choose a review decision.');
  await transaction(async c=>{
    const {rows:[record]}=await c.query('SELECT * FROM field_entry WHERE field_entry_id=$1 FOR UPDATE',[n]);
    if(!record)fail(404,'This report is unavailable.');
    if(record.superseded)reviewError('version','Staff have archived this copy. Your entries are shown below for reference. Open the field review queue to find the active report.',409);
    if(record.version!==id(b.version))reviewError('version','Someone updated this report while you were reviewing it. Open the current version to compare it with your entries below.',409);
    if(String(b.note||'').trim().length>1500)reviewError('note','Keep the officer note within 1,500 characters.');
    if(String(b.summary||'').trim().length>750)reviewError('summary','Keep the public summary within 750 characters.');
    if(record.capture_version===2){
      if(b.status==='rejected'&&!text(b.note,1500,false))reviewError('note','Tell the officer what to correct.');
      if(record.business_hint && b.business){
        const business=id(b.business);
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['business-month:'+business+':'+record.entry_date.toISOString().slice(0,7)]);
        const {rowCount}=await c.query("SELECT 1 FROM field_entry WHERE business_id=$1 AND entry_type='business_metrics' AND NOT superseded AND date_trunc('month',entry_date)=date_trunc('month',$2::date) AND field_entry_id<>$3",[business,record.entry_date,n]);
        if(rowCount)reviewError('business','This business already has a report for this month. Return this report to the officer to select the matching business.',409);
        record.missing_details=record.missing_details.filter(v=>v!=='Business match');
        await c.query('UPDATE field_entry SET business_id=$2,missing_details=$3 WHERE field_entry_id=$1',[n,business,record.missing_details]);
      }
      if(b.status==='approved'&&record.missing_details.length)reviewError('note','Before approval, resolve these missing details or tell the officer what to correct: '+record.missing_details.join(', ')+'.');
      // For school fee receipts, staff enter the verified amount and reference number. We check the same receipt
      // wasn't already counted, so donors don't see the same payment twice.
      if(record.entry_type==='school_payment'&&b.status==='approved'){
        const evidence=await c.query(`SELECT p.photo_id FROM field_entry_evidence e JOIN photo p USING(photo_id)
          WHERE e.field_entry_id=$1 AND p.original_kind='paper' AND p.withdrawn_at IS NULL LIMIT 1 FOR SHARE OF p`,[n]);
        if(!evidence.rowCount)reviewError('note','The receipt photo is unavailable. Return this report and ask the officer for a new photo.');
        const category=b.feeClass;
        if(!['School fee','Uniform','Books','Supplies','Other'].includes(category))reviewError('feeClass','Choose the purchase type shown on the receipt.');
        const amount=String(b.amount||'');
        if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)reviewError('amount','Enter a positive receipt amount in SBD with up to two decimal places.');
        const reference=String(b.reference||'').trim();
        if(!reference||reference.length>120)reviewError('reference','Enter the school payment reference (up to 120 characters).');
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[record.school_id+':'+reference.toLowerCase()]);
        const {rowCount}=await c.query("SELECT 1 FROM field_entry WHERE school_id=$1 AND lower(payment_reference)=lower($2) AND review_status='approved' AND fee_class='School fee' AND NOT superseded AND field_entry_id<>$3",[record.school_id,reference,n]);
        if(category==='School fee'&&rowCount)reviewError('reference','This school payment was already verified. Check its reference against the receipt.',409);
        await c.query('UPDATE field_entry SET fee_class=$2,payment_sbd=$3,payment_reference=$4 WHERE field_entry_id=$1',[n,category,amount,reference]);
      }
      // Save a copy of the old record in field_revision before changing it, so changes can be traced.
      await c.query('INSERT INTO field_revision(entry_id,previous_record) VALUES($1,$2)',[n,record]);
      if(b.province&&!provinces.includes(b.province))reviewError('province','Choose a province from the list.');
      await c.query('UPDATE field_entry SET filed=false,public_province=$2 WHERE field_entry_id=$1',[n,b.province||null]);
    }
    // UPDATE the review status. public_verified=true is what allows a report to show on the public site.
    const result=await c.query('UPDATE field_entry SET review_status=$2,public_verified=$3,public_summary=$4,review_note=$5,reviewed_by=$6,reviewed_at=now(),version=version+1 WHERE field_entry_id=$1 AND version=$7',[n,b.status,b.status==='approved'&&b.publish==='yes',text(b.summary,750,false),text(b.note,1500,false),reviewer,id(b.version)]);
    if(!result.rowCount)fail(409,'The record changed. Reload it and review the newest version.');
    const decision=b.status==='rejected'?'returned':b.status==='approved'?(b.publish==='yes'?'approved public':'approved private'):'set pending';
    await audit(c,reviewer,decision,'field_entry',n);
  });
}
router.post('/admin/field/:id',write,wrap(async(req,res)=>{
  const entry=id(req.params.id);
  const filters=fieldListFilters(req.body);
  try {
    await saveFieldReview(entry,req.body,req.user.id);
  } catch(err) {
    if(!err.reviewField)throw err;
    res.status(err.status);
    return renderFieldReview(req,res,{field:err.reviewField,message:err.message,draft:req.body});
  }
  const published=req.body.status==='approved' && req.body.publish==='yes';
  saved(req,res,office.listUrl('/admin/field',{entry,...filters}),published?'Public reporting decision saved.':'Review decision saved.');
}));
// When the same report was edited in two places, staff choose which version to keep.
router.post('/admin/conflicts/:id',write,wrap(async(req,res)=>{
  const n=id(req.params.id);
  await transaction(async c=>{
    const {rows:[x]}=await c.query('SELECT * FROM entry_conflict WHERE conflict_id=$1 AND NOT resolved FOR UPDATE',[n]);
    if(!x)fail(409,'The conflict is already resolved.');
    if(x.alternative_id){
      if(!['field','current'].includes(req.body.choice))fail(400,'Choose a report.');
      const {rows:[old]}=await c.query('SELECT * FROM field_entry WHERE field_entry_id=$1 FOR UPDATE',[x.field_entry_id]);
      if(!old||old.superseded)fail(409,'The office copy changed. Refresh the review.');
      if(old.entry_type==='school_payment'){
        const [comparison]=await loadConflicts(c,n);
        if(comparison.receipt){
          if(req.body.reviewToken!==comparison.reviewToken)fail(409,'This receipt changed. Reopen the conflict to compare the latest copies.');
          if(req.body.choice==='field'&&!comparison.sameEvidence&&req.body.evidence!=='field'){
            fail(400,'Compare the receipt photos and confirm which evidence to use.');
          }
        }
      }
      if(req.body.choice==='field'){
        await c.query('UPDATE field_entry SET superseded=true,public_verified=false WHERE field_entry_id=$1',[x.field_entry_id]);
        await c.query("UPDATE field_entry SET superseded=false,review_status='pending',public_verified=false WHERE field_entry_id=$1",[x.alternative_id]);
        await c.query('UPDATE entry_conflict SET field_entry_id=$1 WHERE field_entry_id=$2 AND conflict_id<>$3 AND NOT resolved',[x.alternative_id,x.field_entry_id,n]);
      }
    }else if(req.body.choice==='field'){
      const p=x.submitted_data;
      await c.query("UPDATE field_entry SET note=$2,people_served=$3,employees=$4,hours_worked=$5,monthly_revenue=$6,operating_cost=$7,version=version+1,review_status='pending',public_verified=false WHERE field_entry_id=$1",[x.field_entry_id,p.note,p.people,p.employees,p.hours,p.revenue,p.cost]);
    }else if(req.body.choice!=='current')fail(400,'Choose the version to keep.');
    await c.query('UPDATE entry_conflict SET resolved=true WHERE conflict_id=$1',[n]);await audit(c,req.user.id,req.body.choice==='field'?'use field copy':'keep office copy','entry_conflict',n);
  });saved(req,res,'/admin/field','Conflicting edits resolved.');
}));
const cms=require('../lib/page-content');
const renderPage=require('../lib/render-page');
const sitePhotos=require('../lib/site-photos');
// GET /admin/content lists every public page and whether it has a draft or published version.
router.get('/admin/content',read,wrap(async(req,res)=>{
  const [{rows:versions},{rows:businesses},{rows:pillars},{rows:projects}]=await Promise.all([
    db.query("SELECT DISTINCT ON (p.slug) p.slug,v.status,v.created_at FROM page p JOIN page_version v USING(page_id) WHERE v.status IN ('published','draft') ORDER BY p.slug,v.version_no DESC"),
    db.query('SELECT business_id,business_name,description,published FROM business ORDER BY business_name'),
    db.query('SELECT pillar_id,pillar_name FROM pillar ORDER BY pillar_id'),
    db.query('SELECT project_id,project_name,province FROM project ORDER BY project_name')
  ]);
  view(res,'content',{cms,versions,businesses,pillars,projects});
}));
// All saved versions of one page (newest first) and who edited each one.
async function revisions(slug){
  if(!Object.hasOwn(cms.editorPaths,slug))fail(404,'Page unavailable.');
  return (await db.query(`SELECT v.page_version_id AS id,v.version_no,v.status,v.created_at,s.first_name,s.last_name
    FROM page p JOIN page_version v USING(page_id) JOIN staff s ON s.staff_id=v.edited_by
    WHERE p.slug=$1 ORDER BY v.version_no DESC`,[slug])).rows;
}
function revisionKey(history){
  return [history[0]?.id||0,history.find(v=>v.status==='published')?.id||0].join('-');
}
async function selectedContent(slug,history,version){
  if(version==='original')return {selected:null,raw:null,copy:cms.contentFor(slug,null)};
  const selected=version===undefined?history.find(v=>v.status!=='archived'):history.find(v=>v.id===id(version));
  if(version!==undefined&&!selected)fail(404,'Page version unavailable.');
  const record=selected?(await db.query('SELECT body FROM page_version WHERE page_version_id=$1',[selected.id])).rows[0]:null;
  const raw=record?office.pageText(record):null;
  return {selected,raw,copy:cms.contentFor(slug,raw)};
}
// GET /admin/content/:slug opens the page editor for one page.
router.get('/admin/content/:slug',read,wrap(async(req,res)=>{
  const slug=req.params.slug,history=await revisions(slug);
  const [page,photos]=await Promise.all([selectedContent(slug,history,req.query.version),sitePhotos.library()]);
  page.copy=cms.contentFor(slug,page.raw,photos);
  res.set('Cache-Control','private, no-store').render('workspace/content-editor',{
    ...page,slug,history,cms,photos,original:req.query.version==='original',base:revisionKey(history),section:'content',
    title:cms.editorLabels[slug],detail:cms.editorLabels[slug],edit:req.user.role!=='viewer'
  });
}));
function previewContent(req,res,slug,copy){
  if(slug==='shared'){
    res.locals.sharedPreview=true;
    return renderPage(req,res,'home',require('../lib/records').pageCopy('home'),undefined,copy);
  }
  return renderPage(req,res,slug,copy);
}
// Preview a page version exactly how donors will see it, before publishing.
router.get('/admin/content/:slug/preview',read,wrap(async(req,res)=>{
  const slug=req.params.slug,history=await revisions(slug),{raw}=await selectedContent(slug,history,req.query.version);
  res.locals.cmsPreview=true;
  res.locals.user=null;
  res.set({'Cache-Control':'private, no-store','X-SRCA-Preview':'page','X-Robots-Tag':'noindex'});
  return previewContent(req,res,slug,raw);
}));
router.post('/admin/content/:slug/preview',write,wrap(async(req,res)=>{
  const slug=req.params.slug;
  if(!Object.hasOwn(cms.editorPaths,slug))fail(404,'Page unavailable.');
  res.locals.cmsPreview=true;
  res.locals.user=null;
  res.set({'Cache-Control':'private, no-store','X-SRCA-Preview':'page','X-Robots-Tag':'noindex'});
  return previewContent(req,res,slug,cms.fromForm(slug,req.body,await sitePhotos.library()));
}));
// POST /admin/content saves the page editor. We never overwrite old text: every save INSERTs a new
// page_version row as a draft, and publishing marks one version as published. That gives us full history.
router.post('/admin/content',write,wrap(async(req,res)=>{
  const b=req.body,slug=b.slug;
  if(!Object.hasOwn(cms.editorPaths,slug))fail(400,'Choose a public page.');
  const photos=await sitePhotos.library();
  const copy=cms.fromForm(slug,b,photos),publish=b.action==='publish';
  await transaction(async c=>{
    const {rows:[p]}=await c.query('INSERT INTO page(slug,title) VALUES($1,$2) ON CONFLICT(slug) DO UPDATE SET slug=excluded.slug RETURNING page_id',[slug,cms.editorLabels[slug]]);
    const {rows:history}=await c.query('SELECT page_version_id AS id,version_no,status,body FROM page_version WHERE page_id=$1 ORDER BY version_no DESC',[p.page_id]);
    // If someone else saved this page after you opened it, you have to reload so you don't erase their changes.
    if(b.base!==undefined&&b.base!==revisionKey(history))fail(409,'Another editor changed this page. Open the latest version before saving your changes.');
    const active=history.find(v=>v.status!=='archived');
    if(active && !Object.hasOwn(copy,'fields'))copy.fields=office.pageText(active).fields||{};
    if(slug==='home' && active && !Object.hasOwn(copy,'videoUrl')){
      const previous=office.pageText(active);
      if(previous.videoUrl)copy.videoUrl=previous.videoUrl;
    }
    // Older clients submit only the introduction. Keep sections saved by a newer editor.
    if(active && !Object.hasOwn(copy,'sections')){
      const previous=office.pageText(active);
      if(Array.isArray(previous.sections))copy.sections=previous.sections;
      if(previous.heroPhoto)copy.heroPhoto=previous.heroPhoto;
    }
    let versionId=active?.id;
    const same=active && JSON.stringify(cms.contentFor(slug,office.pageText(active),photos))===JSON.stringify(cms.contentFor(slug,copy,photos));
    if(!same || (!publish && active?.status==='published')){
      await c.query("UPDATE page_version SET status='archived' WHERE page_id=$1 AND status='draft'",[p.page_id]);
      const {rows:[v]}=await c.query("INSERT INTO page_version(page_id,version_no,body,status,edited_by) VALUES($1,$2,$3,'draft',$4) RETURNING page_version_id",[p.page_id,(history[0]?.version_no||0)+1,JSON.stringify(copy),req.user.id]);
      versionId=v.page_version_id;
      await audit(c,req.user.id,'draft','page_version',versionId);
    }
    if(publish)await publishVersion(c,p.page_id,versionId,req.user.id);
  });
  saved(req,res,'/admin/content/'+slug,publish?'Page published.':'Draft saved.');
}));
// Publishing archives the old published version and marks the new one published. The site always shows the published one.
async function publishVersion(c,pageId,versionId,staffId){
  await c.query("UPDATE page_version SET status='archived' WHERE page_id=$1 AND status='published' AND page_version_id<>$2",[pageId,versionId]);
  const result=await c.query("UPDATE page_version SET status='published',published_at=now() WHERE page_version_id=$1 AND status<>'published'",[versionId]);
  if(result.rowCount)await audit(c,staffId,'publish','page_version',versionId);
}
// Publish an older version again (used to roll back a page).
router.post('/admin/content/:id/publish',write,wrap(async(req,res)=>{
  const n=id(req.params.id);
  const slug=await transaction(async c=>{
    const {rows:[v]}=await c.query('SELECT p.page_id,p.slug FROM page p JOIN page_version v USING(page_id) WHERE v.page_version_id=$1 FOR UPDATE OF p',[n]);
    if(!v)fail(404,'Version unavailable.');
    await publishVersion(c,v.page_id,n,req.user.id);
    return v.slug;
  });saved(req,res,'/admin/content/'+slug,'Page published.');
}));
// CREATE a new project or business that field reports can be linked to. Province and map location are required.
router.post('/admin/targets',write,wrap(async(req,res)=>{
  const b=req.body,name=text(b.name,150),province=text(b.province,50),description=text(b.description,3000);
  if(!['Central','Choiseul','Guadalcanal','Isabel','Makira-Ulawa','Malaita','Rennell and Bellona','Temotu','Western'].includes(province))fail(400,'Choose a Solomon Islands province.');
  if(b.lat===''||b.lon===''||!Number.isFinite(Number(b.lat))||!Number.isFinite(Number(b.lon))||Math.abs(b.lat)>90||Math.abs(b.lon)>180)fail(400,'Enter the program location.');
  await transaction(async c=>{
    if(b.kind==='project'){
      const {rows:[p]}=await c.query('INSERT INTO project(pillar_id,project_name,province,latitude,longitude,description) VALUES($1,$2,$3,$4,$5,$6) RETURNING project_id',[id(b.pillar),name,province,b.lat,b.lon,description]);
      await audit(c,req.user.id,'create','project',p.project_id);
    }else if(b.kind==='business'){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||!Number.isFinite(Number(b.target))||Number(b.target)<0)fail(400,'Enter a start date and a nonnegative revenue target.');
      const {rows:[a]}=await c.query('INSERT INTO business(business_name,description,start_date,province,latitude,longitude,sustain_target_revenue) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING business_id',[name,description,b.start,province,b.lat,b.lon,Number(b.target)]);
      await audit(c,req.user.id,'create','business',a.business_id);
    }else fail(400,'Choose a target type.');
  });saved(req,res,'/admin/content#programs','Field program added.');
}));
// GET /admin/consent lists photos and stories with the people in them and whether they gave permission.
// ILIKE is a case-insensitive search.
router.get('/admin/consent',read,wrap(async(req,res)=>{
  const search=String(req.query.q||'').trim().slice(0,100),page=office.pageNumber(req.query.page);
  const limit=office.pageSize,offset=(page-1)*limit;
  const {rows}=await db.query(`SELECT ph.photo_id,f.field_entry_id,(${publicRecordSQL}) AS report_public,ph.caption,ph.original_kind,ph.withdrawn_at,ph.consent_verified,ph.signature IS NOT NULL signed,
    (${publicRecordSQL}) AND (${verifiedPhotoSQL}) AS photo_public,
    coalesce(pr.project_name,b.business_name,f.school_name,f.village) target,f.entry_date::text AS day,
    ARRAY(SELECT cp.full_name || CASE WHEN cp.is_minor THEN ' · guardian: '||cp.guardian_name ELSE '' END
      FROM photo_consent pc JOIN consent_person cp USING(person_id) WHERE pc.photo_id=ph.photo_id) people
    FROM photo ph JOIN field_entry f USING(field_entry_id) LEFT JOIN project pr USING(project_id) LEFT JOIN business b USING(business_id)
    WHERE $1='' OR concat_ws(' ',ph.caption,pr.project_name,f.school_name,f.village,b.business_name,f.entry_date) ILIKE '%'||$1||'%'
      OR EXISTS(SELECT 1 FROM photo_consent pc JOIN consent_person cp USING(person_id) WHERE pc.photo_id=ph.photo_id AND concat_ws(' ',cp.full_name,cp.guardian_name) ILIKE '%'||$1||'%')
    ORDER BY photo_id DESC LIMIT $2 OFFSET $3`,[search,limit+1,offset]);
  const {rows:stories}=await db.query(`SELECT s.story_id,s.title,s.body,s.status,s.withdrawn_at,f.review_status,f.public_verified,
    ARRAY(SELECT concat_ws(' · ',cp.full_name,cp.guardian_name,sc.consent_given_at::text) FROM story_consent sc JOIN consent_person cp USING(person_id) WHERE sc.story_id=s.story_id) people
    FROM story s JOIN field_entry f USING(field_entry_id) LEFT JOIN project pr USING(project_id) WHERE $1='' OR
    concat_ws(' ',s.title,pr.project_name,f.village,f.entry_date) ILIKE '%'||$1||'%' OR EXISTS(SELECT 1 FROM story_consent sc JOIN consent_person cp USING(person_id) WHERE sc.story_id=s.story_id AND concat_ws(' ',cp.full_name,cp.guardian_name) ILIKE '%'||$1||'%')
    ORDER BY story_id DESC LIMIT $2 OFFSET $3`,[search,limit+1,offset]);
  view(res,'consent',{rows:rows.slice(0,limit),stories:stories.slice(0,limit),page,search,more:rows.length>limit||stories.length>limit});
}));
// Shows the signed permission record (names, guardian, date, signature) for a photo or story.
router.get('/admin/permission/:kind/:id',read,wrap(async(req,res)=>{
  const isPhoto=req.params.kind==='photo';
  if(!isPhoto&&req.params.kind!=='story')fail(404,'Permission record unavailable.');
  const source=isPhoto?'photo':'story';
  const {rows}=await db.query(`SELECT cp.full_name,cp.guardian_name,cp.is_minor,c.consent_given_at::text AS day,
    c.consent_withdrawn_at::text AS withdrawn_day,coalesce(cp.signature,s.signature) signature
    FROM ${source}_consent c JOIN consent_person cp USING(person_id) JOIN ${source} s USING(${source}_id)
    WHERE c.${source}_id=$1 ORDER BY cp.person_id`,[id(req.params.id)]);
  res.set('Cache-Control','private, no-store').render('workspace/permission',{title:'Signed permission',rows,source});
}));
// Staff can withdraw a photo from public use (which also pulls any stories with the same people), or mark consent as checked.
router.post('/admin/consent/:id',write,wrap(async(req,res)=>{
  const n=id(req.params.id);
  let publicEntry;
  await transaction(async c=>{
    if(req.body.action==='withdraw'){
      if(!(await c.query("SELECT 1 FROM photo WHERE photo_id=$1 AND original_kind='public' FOR UPDATE",[n])).rowCount)fail(400,'This document is already private.');
      await c.query('UPDATE photo SET withdrawn_at=coalesce(withdrawn_at,now()), consent_verified=false,image_bytes=NULL WHERE photo_id=$1',[n]);
      await c.query('UPDATE photo_consent SET consent_withdrawn_at=coalesce(consent_withdrawn_at,current_date) WHERE photo_id=$1',[n]);
      await c.query('UPDATE story_consent SET consent_withdrawn_at=coalesce(consent_withdrawn_at,current_date) WHERE person_id IN(SELECT person_id FROM photo_consent WHERE photo_id=$1)',[n]);
      await c.query("UPDATE story SET status='withdrawn',withdrawn_at=coalesce(withdrawn_at,now()) WHERE story_id IN (SELECT sc.story_id FROM story_consent sc JOIN photo_consent pc USING(person_id) WHERE pc.photo_id=$1)",[n]);
    }else if(['verify','verify-and-publish'].includes(req.body.action)){
      const {rows:[record]}=await c.query(`SELECT f.field_entry_id,(${publicRecordSQL}) AS report_public
        FROM photo p JOIN field_entry f USING(field_entry_id) WHERE p.photo_id=$1 FOR UPDATE OF f,p`,[n]);
      if(!record)fail(404,'Photo unavailable.');
      if(record.report_public !== (req.body.action==='verify-and-publish')){
        fail(409,'The report’s publication status changed. Reopen the photo permission to review its current public use.');
      }
      if(record.report_public)publicEntry=record.field_entry_id;
      const result=await c.query(`UPDATE photo p SET consent_verified=true WHERE photo_id=$1 AND original_kind='public' AND withdrawn_at IS NULL AND signature IS NOT NULL
        AND EXISTS(SELECT 1 FROM photo_consent WHERE photo_id=p.photo_id)
        AND NOT EXISTS(SELECT 1 FROM photo_consent WHERE photo_id=p.photo_id AND consent_withdrawn_at IS NOT NULL)`,[n]);
      if(!result.rowCount)fail(409,'A current signed consent record is required.');
    }else fail(400,'Choose a consent action.');
    const outcome=req.body.action==='withdraw'?'withdraw':publicEntry?'verify and publish':'verify';
    await audit(c,req.user.id,outcome,'photo',n);
  });
  if(publicEntry)return saved(req,res,'/admin/field?entry='+publicEntry,'Photo permission verified. The photo is now on the published report.');
  saved(req,res,'/admin/consent',req.body.action==='withdraw'?'Public use withdrawn.':'Photo consent verified. The report is private.');
}));
// Staff-only photo viewer. Photos are private, so they're only sent through this route after a role check.
router.get('/admin/media/:id',read,wrap(async(req,res)=>{const {rows:[p]}=await db.query('SELECT image_bytes,file_key,mime_type FROM photo WHERE photo_id=$1 AND withdrawn_at IS NULL',[id(req.params.id)]);await require('../lib/media').respond(res,p);}));
// Public photo route. A photo only shows on the donor site if the report was approved, consent was verified,
// and nobody withdrew their permission.
router.get('/media/:id',wrap(async(req,res)=>{
  const {rows:[p]}=await db.query(`SELECT ph.image_bytes,ph.file_key,ph.mime_type FROM photo ph JOIN field_entry f USING(field_entry_id)
    WHERE ph.photo_id=$1 AND ${publicRecordSQL} AND ${verifiedPhotoSQL}`,[id(req.params.id)]);
  res.set('Cache-Control','no-store');await require('../lib/media').respond(res,p);
}));
// University projects: READ the open projects, team applications, milestone plans and reports.
router.get('/admin/university',read,wrap(async(req,res)=>{
  const {rows:calls}=await db.query('SELECT *,xmin::text AS revision FROM university_call ORDER BY id DESC');
  const {rows:apps}=await db.query('SELECT a.*,c.title,i.university FROM university_application a JOIN university_call c ON c.id=a.call_id JOIN inquiry i USING(inquiry_id) ORDER BY a.id DESC');
  const {rows:reports}=await db.query('SELECT r.*,m.amount_sbd,m.reference FROM milestone_report r LEFT JOIN milestone_release m ON m.report_id=r.id ORDER BY id DESC');
  const {rows:plans}=await db.query('SELECT *,due_date::text AS day FROM milestone_plan ORDER BY due_date,id');
  view(res,'university',{calls,apps,reports,plans});
}));
// CREATE a new university project.
router.post('/admin/university',write,wrap(async(req,res)=>{
  await transaction(async c=>{const {rows:[call]}=await c.query('INSERT INTO university_call(title,body,open) VALUES($1,$2,$3) RETURNING id',[text(req.body.title,150),text(req.body.body,4000),req.body.open==='yes']);await audit(c,req.user.id,'create','university_call',call.id);});saved(req,res,'/admin/university','Project saved.');
}));
router.post('/admin/university/:id/content',write,wrap(async(req,res)=>{
  const call=id(req.params.id),title=text(req.body.title,150),body=text(req.body.body,4000);
  await transaction(async c=>{
    const updated=await c.query('UPDATE university_call SET title=$2,body=$3 WHERE id=$1 AND xmin::text=$4',[call,title,body,text(req.body.revision,20)]);
    if(!updated.rowCount)fail(409,'This call changed. Reopen it before saving.');
    await audit(c,req.user.id,'edit','university_call',call);
  });
  saved(req,res,'/admin/university','Project updated.');
}));
router.post('/admin/university/:id/call-status',write,wrap(async(req,res)=>{
  const call=id(req.params.id),open=req.body.open;
  if(!['yes','no'].includes(open))fail(400,'Choose whether to accept applications.');
  await transaction(async c=>{
    if(!(await c.query('UPDATE university_call SET open=$2 WHERE id=$1',[call,open==='yes'])).rowCount)fail(404,'Project unavailable.');
    await audit(c,req.user.id,open==='yes'?'open':'close','university_call',call);
  });
  saved(req,res,'/admin/university','Project updated.');
}));
// Staff score a university team's application (fit, feasibility, impact) and approve or decline it.
// Approved teams get a private link to send progress reports. We only save a hash of it, so we show the link once here.
router.post('/admin/university/:id',write,wrap(async(req,res)=>{
  const n=id(req.params.id),decision=req.body.decision;
  const scores=['fit','feasibility','impact'].map(key=>req.body[key]);
  if(!['Approved','Declined','Pending'].includes(decision)||scores.some(v=>!/^\d{1,3}$/.test(v)||Number(v)>100))fail(400,'Enter three scores from 0 to 100 and choose a decision.');
  const total=Math.round(scores.reduce((sum,s)=>sum+Number(s),0)/3);
  const token=await transaction(async c=>{
    const {rows:[a]}=await c.query('SELECT decision,token_expires>now() AS current FROM university_application WHERE id=$1 FOR UPDATE',[n]);
    if(!a)fail(404,'Application unavailable.');
    if(decision!=='Approved' && (await c.query('SELECT 1 FROM milestone_report WHERE application_id=$1 UNION ALL SELECT 1 FROM milestone_plan WHERE application_id=$1 LIMIT 1',[n])).rowCount)fail(409,'This team already has milestone work.');
    const fresh=decision==='Approved'&&(a.decision!=='Approved'||!a.current||req.body.rotate==='yes')?crypto.randomBytes(32).toString('base64url'):null;
    await c.query(`UPDATE university_application SET fit=$1,feasibility=$2,impact=$3,score=$4,decision=$5,reviewed_by=$6,
      token_hash=CASE WHEN $5<>'Approved' THEN NULL ELSE coalesce($7,token_hash) END,
      token_expires=CASE WHEN $5<>'Approved' THEN NULL WHEN $7 IS NOT NULL THEN now()+interval '180 days' ELSE token_expires END WHERE id=$8`,
      [...scores,total,decision,req.user.id,fresh?tokenHash(fresh):null,n]);
    await audit(c,req.user.id,decision.toLowerCase(),'university_application',n);
    return fresh;
  });
  if(token)return res.render('workspace/team-link',{title:'Team milestone link',privateCredential:true,link:'/milestone/'+token});
  saved(req,res,'/admin/university','Application decision saved.');
}));
// Schedule a milestone (due date and payment amount) for an approved team.
router.post('/admin/university/:id/plan',write,wrap(async(req,res)=>{
  const n=id(req.params.id),amount=positiveAmount(req.body.amount),due=req.body.due;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due)fail(400,'Choose a valid due date.');
  await transaction(async c=>{
    const r=await c.query("INSERT INTO milestone_plan(application_id,title,due_date,amount_sbd) SELECT id,$2,$3,$4 FROM university_application WHERE id=$1 AND decision='Approved' FOR SHARE",[n,text(req.body.title,160),due,amount]);
    if(!r.rowCount)fail(409,'Approve this team before scheduling a milestone.');
    await audit(c,req.user.id,'schedule milestone','university_application',n);
  });saved(req,res,'/admin/university','Milestone scheduled.');
}));
function positiveAmount(value){
  if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(String(value))||Number(value)<=0)fail(400,'Enter a positive amount in SBD.');
  return value;
}
// Accept a milestone report or ask the team for changes.
router.post('/admin/milestones/:id',write,wrap(async(req,res)=>{
  const n=id(req.params.id),status=req.body.status;
  if(!['Accepted','Changes requested'].includes(status))fail(400,'Choose a status.');
  await transaction(async c=>{
    let note=null;
    if(status==='Changes requested'){
      note=typeof req.body.note==='string'?req.body.note.trim():'';
      if(!note||note.length>1500)fail(400,'Describe the changes the university team needs to make in 1–1,500 characters.');
    }
    const r=await c.query(`UPDATE milestone_report SET status=$2,
      review_note=coalesce($3,review_note),
      review_requested_at=CASE WHEN $3::text IS NULL THEN review_requested_at ELSE now() END,
      prior_body=CASE WHEN $3::text IS NULL THEN prior_body ELSE body END
      WHERE id=$1 AND release_approved_by IS NULL`,[n,status,note]);
    if(!r.rowCount)fail(409,'This milestone is no longer available for review.');
    await audit(c,req.user.id,status==='Accepted'?'accepted':'request changes','milestone_report',n);
  });saved(req,res,'/admin/university','Milestone review saved.');
}));
// Only admins can approve releasing money for a milestone, and then record the payment. This keeps two steps for spending.
router.post('/admin/milestones/:id/approve-release',admin,wrap(async(req,res)=>{
  const n=id(req.params.id);
  await transaction(async c=>{
    const r=await c.query("UPDATE milestone_report SET release_approved_by=$2 WHERE id=$1 AND status='Accepted' AND release_approved_by IS NULL",[n,req.user.id]);
    if(!r.rowCount)fail(409,'Accept the report before approving its funding.');
    await audit(c,req.user.id,'approve release','milestone_report',n);
  });saved(req,res,'/admin/university','Funding release approved.');
}));
router.post('/admin/milestones/:id/funding',admin,wrap(async(req,res)=>{
  const n=id(req.params.id),amount=positiveAmount(req.body.amount);
  await transaction(async c=>{
    const r=await c.query(`INSERT INTO milestone_release(report_id,amount_sbd,reference,recorded_by)
      SELECT r.id,$2,$3,$4 FROM milestone_report r LEFT JOIN milestone_plan p ON p.id=r.plan_id
      WHERE r.id=$1 AND r.status='Accepted' AND r.release_approved_by IS NOT NULL AND (p.id IS NULL OR p.amount_sbd>=$2) ON CONFLICT DO NOTHING`,[n,amount,text(req.body.reference,120),req.user.id]);
    if(!r.rowCount)fail(409,'Check the approved release, scheduled amount and previous payment record.');
    await audit(c,req.user.id,'record funding','milestone_report',n);
  });saved(req,res,'/admin/university','Payment recorded.');
}));
// Operations page: system status, the full activity log, and (for admins) the team list.
router.get('/admin/operations',read,wrap(async(req,res)=>{
  const {rows:[stats]}=await db.query('SELECT now() db_time,(SELECT count(*) FROM mail_outbox WHERE sent_at IS NULL) waiting,(SELECT count(*) FROM entry_conflict WHERE NOT resolved) conflicts');
  const log=await recentActivity(25);
  let team=[],fieldEmail=false;
  if(req.user.role==='admin'){
    ({rows:team}=await db.query(`SELECT staff_id,first_name,last_name,email,role_name,invitation_pending,field_email_override
      FROM staff JOIN staff_role USING(role_id) WHERE is_active AND
      (invitation_pending OR field_passcode_hash IS NOT NULL OR password_hash LIKE '$2%') ORDER BY first_name,last_name`));
    fieldEmail=(await db.query('SELECT require_email FROM field_access_policy')).rows[0].require_email;
  }
  view(res,'operations',{stats,log,team,fieldEmail,ai:!!process.env.BEDROCK_MODEL_ID,mail:require('../lib/mail').enabled(),counts:metrics(await published())});
}));
const access=require('../lib/staff-access');
const teamPath='/admin/operations#team-access';
// Admins add teammates here. Office staff get an email invite to set their own password, so admins never know anyone's password.
// Field officers get a 4-digit passcode instead.
router.post('/admin/operations/team-access',admin,wrap(async(req,res)=>{
  const {first,last,email:address,role}=req.body;
  if(!['field','viewer','editor'].includes(role))fail(400,'Choose a team access level.');
  const pin=role==='field'?(req.body.pin || String(crypto.randomInt(10000)).padStart(4,'0')):null;
  const hash=pin && await access.passcodeHash(pin);
  const recipient=email(address);
  await transaction(async c=>{
    const {rows:[u]}=await c.query(`INSERT INTO staff(first_name,last_name,email,role_id,password_hash,invitation_pending,field_passcode_hash,passcode_version,field_email_override)
      SELECT $1,$2,$3,role_id,'!',$5,$6,$7,$8 FROM staff_role WHERE role_name=$4
      ON CONFLICT DO NOTHING RETURNING staff_id,email`,[text(first,50),text(last,50),recipient,role,role!=='field',hash,pin?1:0,role==='field'?access.emailOverride(req.body.verification):null]);
    if(!u)fail(409,'This email already has an account. Check Team access for a pending invitation.');
    if(role!=='field')await access.queueLink(c,u,'invite');
    await audit(c,req.user.id,'create staff account','staff',u.staff_id);
  });
  if(pin && !req.body.pin)return res.set('Cache-Control','private, no-store').render('workspace/staff-access',{title:'Field passcode',address:recipient,pin});
  saved(req,res,teamPath,role==='field'?'Field officer added.':'Invitation queued for '+recipient+'.');
}));
// Resend an invitation email.
router.post('/admin/operations/team-access/:id/resend',admin,wrap(async(req,res)=>{
  await transaction(async c=>{
    const {rows:[u]}=await c.query('SELECT staff_id,email FROM staff WHERE staff_id=$1 AND is_active AND invitation_pending FOR UPDATE',[id(req.params.id)]);
    if(!u)fail(409,'This invitation is no longer pending.');
    if(!await access.queueLink(c,u,'invite'))fail(429,'Wait one minute before sending another invitation.');
    await audit(c,req.user.id,'resend invite','staff',u.staff_id);
  });
  saved(req,res,teamPath,'Invitation queued.');
}));
// Turns on or off the email code for field officers when they sign in.
router.post('/admin/operations/field-verification',admin,wrap(async(req,res)=>{
  await transaction(async c=>{
    await c.query('UPDATE field_access_policy SET require_email=$1 WHERE singleton',[req.body.requireEmail==='on']);
    await audit(c,req.user.id,'field email policy','staff',req.user.id);
  });
  saved(req,res,teamPath,'Field sign-in setting saved.');
}));
// Change a field officer's passcode or email setting. A new passcode signs them out on their old devices.
router.post('/admin/operations/team-access/:id/field',admin,wrap(async(req,res)=>{
  const n=id(req.params.id),hash=req.body.pin?await access.passcodeHash(req.body.pin):null;
  await transaction(async c=>{
    const updated=await c.query(`UPDATE staff SET field_email_override=$2,field_passcode_hash=coalesce($3,field_passcode_hash),
      access_version=access_version+CASE WHEN $3 IS NULL THEN 0 ELSE 1 END,
      passcode_version=passcode_version+CASE WHEN $3 IS NULL THEN 0 ELSE 1 END,
      field_failures=0,field_retry_at=NULL FROM staff_role r WHERE r.role_id=staff.role_id AND r.role_name='field' AND staff_id=$1 AND is_active`,
      [n,access.emailOverride(req.body.verification),hash]);
    if(!updated.rowCount)fail(404,'Field officer unavailable.');
    await audit(c,req.user.id,'edit field access','staff',n);
  });
  saved(req,res,teamPath,'Field officer access saved.');
}));
// Builds a draft donor update for a date range from approved results and published stories.
// The AI only writes the thank-you opening. All numbers come straight from our database.
router.post('/admin/operations/donor-update',write,wrap(async(req,res)=>{
  const {start,end}=req.body;
  const isDay=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  if(!isDay(start)||!isDay(end)||start>end)fail(400,'Choose a valid reporting period.');
  const entries=(await published()).filter(row=>row.day>=start&&row.day<=end);
  const {rows:stories}=await db.query(`SELECT s.title,s.body,f.field_entry_id FROM story s JOIN field_entry f USING(field_entry_id)
    WHERE f.entry_date BETWEEN $1::date AND $2::date AND NOT f.superseded AND f.public_verified AND f.review_status='approved'
    AND s.status='published' AND s.withdrawn_at IS NULL
    AND EXISTS(SELECT 1 FROM story_consent c WHERE c.story_id=s.story_id)
    AND NOT EXISTS(SELECT 1 FROM story_consent c WHERE c.story_id=s.story_id AND c.consent_withdrawn_at IS NOT NULL)
    ORDER BY f.entry_date DESC,s.story_id`,[start,end]);
  let intro='Thank you for supporting the work of Solomon Rise & Care. Here is what our field team documented during this period.';
  if(entries.length){
    try{
      const generated=await require('../lib/assistant').generate('Write one short opening for a donor update from Solomon Rise & Care, using only the supplied program categories. Thank readers. Leave all figures, dates, outcomes and stories to the verified report below. Do not name people or locations.',{categories:[...new Set(entries.map(e=>e.kind))]});
      if(generated && !/\d/.test(generated))intro=generated;
    }catch{/* The source-linked worksheet also works without the model. */}
  }
  await audit(db,req.user.id,'prepare donor update','field_entry',0);
  res.render('workspace/donor-update',{title:'Donor update draft',start,end,intro,entries,stories});
}));
// Admins can download the CRM or approved field data as a CSV file to open in Excel.
router.get('/admin/export/:kind',admin,wrap(async(req,res)=>{
  const kind=req.params.kind;
  const sql={crm:`SELECT i.inquiry_id,first_name,last_name,email,inquiry_type,pipeline_stage,submitted_at,organization_kind,
    (SELECT string_agg(t.support_type_name,', ' ORDER BY t.support_type_name) FROM inquiry_support x JOIN support_type t USING(support_type_id) WHERE x.inquiry_id=i.inquiry_id) AS support
    FROM inquiry i JOIN contact USING(contact_id) ORDER BY i.inquiry_id`,field:"SELECT field_entry_id,entry_date,entry_type,people_served,employees,hours_worked,monthly_revenue,reviewed_at FROM field_entry WHERE review_status='approved' AND NOT superseded AND NOT filed AND cardinality(missing_details)=0 ORDER BY field_entry_id"};
  if(!Object.hasOwn(sql,kind))fail(404,'Unknown export.');
  const data=await transaction(async c=>{const result=await c.query(sql[kind]);await audit(c,req.user.id,'export',kind,0);return result;});
  // Puts every value in quotes, and adds a ' in front of anything starting with = + - @ so Excel won't run it as a formula.
  const keys=data.fields.map(f=>f.name), cell=v=>{let s=v instanceof Date?v.toISOString():String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  res.attachment('srca-'+kind+'.csv').type('text/csv').send([keys.map(cell).join(','),...data.rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n'));
}));
module.exports=router;
