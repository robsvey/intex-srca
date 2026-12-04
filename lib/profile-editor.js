// Editing business profiles and stories that show on the public site. Every save makes a new revision,
// so staff can see the history and restore an older version.
const express=require('express');
const {db,wrap,fail,id,text,allowed,transaction,audit}=require('./common');
const {provinces}=require('./field-capture');
const router=express.Router();
const edit=allowed('admin','editor');
const witness=allowed('field','admin','editor');
// Only these two tables can be edited here. The table name comes from this list, never straight from the URL.
const tables={business:'business_id',story:'story_id'};
function target(req){
  const kind=req.params.kind;
  if(!Object.hasOwn(tables,kind))fail(404,'Record unavailable.');
  return {kind,column:tables[kind],key:id(req.params.id)};
}
// Existing business revisions have a null title. New revisions keep their display details
// together in this business-only slot, while the description remains plain text.
function businessDetails(item,revision){
  if(revision?.title)return JSON.parse(revision.title);
  return {name:item.business_name,province:item.province,started:item.started};
}
function editedBusiness(form,base){
  const name=text(form.name??base.name,150),province=text(form.province??base.province,50);
  const started=text(form.started??base.started,10);
  if(province!==base.province&&!provinces.includes(province))fail(400,'Choose a province.');
  const date=new Date(started+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(started)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==started)fail(400,'Choose a valid start date.');
  return {name,province,started};
}
// load() reads the record plus all of its saved revisions (newest first).
async function load(c,target,lock=false){
  const {kind,column,key}=target;
  const {rows:[item]}=await c.query('SELECT *'+(kind==='business'?', start_date::text AS started':'')+' FROM '+kind+' WHERE '+column+'=$1'+(lock?' FOR UPDATE':''),[key]);
  if(!item)fail(404,'Record unavailable.');
  const {rows:history}=await c.query('SELECT * FROM editorial_revision WHERE '+column+'=$1 ORDER BY id DESC',[key]);
  if(kind==='business')for(const revision of history)revision.details=businessDetails(item,revision);
  return {item,history,version:String(history[0]?.id||0)};
}
// GET shows the editor page for one business or story.
router.get('/admin/editorial/:kind/:id',edit,wrap(async(req,res)=>{
  const t=target(req),{item,history,version}=await load(db,t);
  const {rows:signatures}=t.kind==='story'?await db.query('SELECT es.revision_id,es.signature,es.signed_at FROM editorial_signature es JOIN editorial_revision r ON r.id=es.revision_id WHERE r.story_id=$1 ORDER BY es.signed_at',[t.key]):{rows:[]};
  res.render('workspace/profile-editor',{signatures,provinces,details:t.kind==='business'?businessDetails(item,history[0]):null,office:require('./office'),section:t.kind==='business'?'content':'consent',kind:t.kind,item,history,version,title:item.business_name||item.title});
}));
// save() handles the four buttons: save draft, publish, restore an old revision, or withdraw (take it off the site).
async function save(req,res){
  const t=target(req),b=req.body;
  await transaction(async c=>{
    const {item,history,version}=await load(c,t,true);
    if(item.withdrawn_at)fail(409,'Permission for this story was withdrawn.');
    if(String(b.version)!==version)fail(409,'A newer version is available. Reopen the editor.');
    const previous=history[0],action=b.action;
    if(!['draft','publish','restore','withdraw'].includes(action))fail(400,'Choose an editorial action.');
    const source=action==='restore'?history.find(v=>String(v.id)===String(b.revision)):null;
    if(action==='restore'&&!source)fail(400,'Choose a revision from this record.');
    const body=action==='withdraw'?item.description??item.body:source?.body??text(b.body,t.kind==='story'?7000:3000);
    let title=t.kind==='story'?(action==='withdraw'?item.title:source?.title??text(b.title,150)):null;
    // Businesses: publish sets published=true so the profile shows on the site, withdraw hides it.
    if(t.kind==='business'){
      const details=action==='withdraw'?businessDetails(item):source?.details??editedBusiness(b,businessDetails(item,previous));
      title=JSON.stringify(details);
      if(action==='publish')await c.query('UPDATE business SET description=$2,business_name=$3,province=$4,start_date=$5,published=true WHERE business_id=$1',[t.key,body,details.name,details.province,details.started]);
      if(action==='withdraw')await c.query('UPDATE business SET published=false WHERE business_id=$1',[t.key]);
    // Stories: withdrawing also marks the person's consent as withdrawn so it can't be republished.
    }else if(action==='withdraw'){
      await c.query("UPDATE story SET status='withdrawn',withdrawn_at=now() WHERE story_id=$1",[t.key]);
      await c.query('UPDATE story_consent SET consent_withdrawn_at=coalesce(consent_withdrawn_at,current_date) WHERE story_id=$1',[t.key]);
    // A story can only be published if the field report was approved and everyone in the story signed off on that exact wording.
    }else if(action==='publish'){
      const sameVersion=previous?.title===title&&previous.body===body;
      const result=await c.query(`UPDATE story s SET body=$2,title=$3,status='published',published_at=now()
        FROM field_entry f WHERE s.story_id=$1 AND s.field_entry_id=f.field_entry_id AND f.review_status='approved' AND f.public_verified AND NOT f.superseded
        AND EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id)
        AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id AND sc.consent_withdrawn_at IS NOT NULL)
        AND ((s.signed_text=$2 AND coalesce(s.signed_title,'Field story draft')=$3) OR
          ($4::bigint IS NOT NULL AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id
          AND NOT EXISTS(SELECT 1 FROM editorial_signature es WHERE es.revision_id=$4 AND es.person_id=sc.person_id))))`,
        [t.key,body,title,sameVersion?previous.id:null]);
      if(!result.rowCount)fail(409,'Clear the field report for public use. For changed wording, save a draft and collect each signature in the field notebook.');
    }
    // INSERT a new revision row every time, even for drafts. That's our edit history.
    await c.query('INSERT INTO editorial_revision('+t.column+',title,body,action,edited_by) VALUES($1,$2,$3,$4,$5)',[t.key,title,body,action==='restore'?'draft':action,req.user.id]);
    await audit(c,req.user.id,action,t.kind,t.key);
  });
  res.redirect(303,'/admin/editorial/'+t.kind+'/'+t.key);
}
router.post('/admin/editorial/:kind/:id',edit,wrap(save));
// Old bookmarked forms must reopen to pick up the latest version and permissions.
for(const [path,kind] of [['/admin/business/:id','business'],['/admin/stories/:id','story']]){
  router.post(path,edit,wrap((req,res)=>{req.params.kind=kind;return save(req,res);}));
}
// Only the latest draft for a current, unwithdrawn story can collect a new signature.
const signatureQueue=`SELECT e.id,e.title,e.body,s.story_id,cp.person_id,cp.full_name,cp.is_minor,
 CASE WHEN cp.is_minor THEN nullif(cp.guardian_name,'') ELSE cp.full_name END AS signer
 FROM editorial_revision e JOIN story s USING(story_id) JOIN field_entry f USING(field_entry_id)
 JOIN story_consent sc USING(story_id) JOIN consent_person cp USING(person_id)
 WHERE e.action='draft' AND s.withdrawn_at IS NULL AND NOT f.superseded AND sc.consent_withdrawn_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM story_consent withdrawn WHERE withdrawn.story_id=s.story_id AND withdrawn.consent_withdrawn_at IS NOT NULL)
 AND (f.recorded_by=$1 OR $2='admin') AND NOT EXISTS(SELECT 1 FROM editorial_revision newer WHERE newer.story_id=s.story_id AND newer.id>e.id)
 AND NOT EXISTS(SELECT 1 FROM editorial_signature es WHERE es.revision_id=e.id AND es.person_id=cp.person_id)`;
const permissionPath='/field/story-permissions';
router.use(permissionPath,(_req,res,next)=>{res.set('Cache-Control','private, no-store');next();});
router.head(permissionPath,witness,(_req,res)=>res.sendStatus(204));
async function showPermissions(req,res,error=null){
  const {rows}=await db.query(signatureQueue+' ORDER BY e.id,cp.person_id',[req.user.id,req.user.role]);
  res.render('workspace/story-permissions',{rows,error});
}
router.get(permissionPath,witness,wrap((req,res)=>showPermissions(req,res)));
router.post(permissionPath,witness,wrap(async(req,res)=>{
  const json=req.get('Accept')==='application/json';
  try {
    const revision=id(req.body.revision),person=id(req.body.person),signed=text(req.body.signature,100);
    if(req.body.grant!=='yes')fail(400,'grant');
    await transaction(async c=>{
      // Draft creation and withdrawal serialize on this same story row. Read the latest
      // revision in a second statement after acquiring the lock, including after a wait.
      await c.query(`SELECT s.story_id FROM story s JOIN editorial_revision e USING(story_id)
        WHERE e.id=$1 FOR UPDATE OF s`,[revision]);
      const {rows:[entry]}=await c.query(signatureQueue+' AND e.id=$3 AND cp.person_id=$4',[req.user.id,req.user.role,revision,person]);
      if(!entry)fail(409,'changed');
      if(entry.signer?.trim().toLowerCase()!==signed.toLowerCase())fail(400,'signer');
      await c.query('INSERT INTO editorial_signature(revision_id,person_id,signature,witness) VALUES($1,$2,$3,$4)',[revision,person,signed,req.user.id]);
      await audit(c,req.user.id,'renew consent','story',entry.story_id);
    });
  }catch(err){
    if(![400,409].includes(err.status))throw err;
    const error=['changed','grant','signer'].includes(err.message)?err.message:'signer';
    res.status(err.status);
    if(json)return res.json({error});
    return showPermissions(req,res,error);
  }
  if(json)return res.sendStatus(204);
  res.redirect(303,permissionPath);
}));
module.exports=router;
