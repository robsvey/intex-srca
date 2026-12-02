const express=require('express');
const sharp=require('sharp');
const media=require('../lib/media');
const {db,wrap,fail,text,id,uuid,transaction,audit,allowed}=require('../lib/common');
const {lookups}=require('../lib/records');
const router=express.Router();
const field=allowed('admin','editor','field');
const kinds=['visit','school_payment','installation','food_distribution','business_metrics','story'];
router.get('/field',field,(req,res)=>res.render('workspace/field',{title:'Field notebook',fieldPage:true}));
// The practice screen uses sample choices in tab memory. Staff APIs keep their usual authorization.
router.get('/field/practice',(_req,res)=>res.render('workspace/field',{title:'Practice notebook',fieldPage:true,practice:true}));
router.get('/field/offline',(req,res)=>{res.locals.user=null;res.render('workspace/field',{title:'Field notebook',fieldPage:true});});
router.get('/api/field/context',field,wrap(async(req,res)=>res.json({staff:req.user,...await lookups()})));
router.get('/api/field/history',field,wrap(async(req,res)=>{
  const result=await db.query("SELECT client_uuid,entry_type,entry_date::text AS day,review_status,review_note,version FROM field_entry WHERE recorded_by=$1 ORDER BY synced_at DESC LIMIT 80",[req.user.id]);
  res.json(result.rows);
}));
function number(n,max,whole=false) {
  if(n===''||n==null)return null;
  const x=Number(n);
  if(!Number.isFinite(x)||x<0||x>max||(whole&&!Number.isInteger(x)))fail(400,'Enter a valid metric.');
  return x;
}
function coordinate(n,max){
  if(n===''||n==null)return null;
  const x=Number(n); if(!Number.isFinite(x)||Math.abs(x)>max)fail(400,'Invalid GPS coordinates.');return x;
}
async function image(data,format,max){
  if(typeof data!=='string'||data.length>max*1.4||!data.startsWith('data:image/'+format+';base64,'))fail(400,'Use a compressed photo or signature.');
  const raw=Buffer.from(data.slice(data.indexOf(',')+1),'base64');
  if(raw.length>max||!raw.length)fail(400,'The image is too large or empty.');
  try{
    const pipeline=sharp(raw,{limitInputPixels:12000000});
    if((await pipeline.metadata()).format!==format)fail(400,'Invalid image.');
    return format==='png'?await pipeline.resize({width:500,withoutEnlargement:true}).png().toBuffer():await pipeline.rotate().resize({width:1280,height:1280,fit:'inside',withoutEnlargement:true}).jpeg({quality:75}).toBuffer();
  }catch{fail(400,'The image could not be read.');}
}
router.get('/api/field/mutations/:mutation',field,wrap(async(req,res)=>{
  const {rows:[result]}=await db.query('SELECT response FROM field_sync_request WHERE staff_id=$1 AND mutation_id=$2',[req.user.id,uuid(req.params.mutation)]);
  if(!result)return res.json({status:'new'});
  const outcome=result.response;
  if(outcome.status==='conflict'&&outcome.conflictId){
    const {rows:[conflict]}=await db.query('SELECT resolved FROM entry_conflict WHERE conflict_id=$1',[outcome.conflictId]);
    if(conflict?.resolved)return res.json({status:'resolved'});
  }
  res.json(outcome);
}));
router.get('/api/field/uploads/:mutation/:photo',field,wrap(async(req,res)=>{
  const {rows}=await db.query("SELECT part FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2 AND photo_uuid=$3 AND created_at>now()-interval '7 days' ORDER BY part",[req.user.id,uuid(req.params.mutation),uuid(req.params.photo)]);
  res.json(rows.map(r=>r.part));
}));
router.put('/api/field/uploads/:mutation/:photo/:part',field,wrap(async(req,res)=>{
  const mutation=uuid(req.params.mutation),photo=uuid(req.params.photo),part=Number(req.params.part),encoded=req.body.chunk;
  if(!Number.isInteger(part)||part<0||part>11||typeof encoded!=='string'||encoded.length>65536||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))fail(400,'Invalid upload segment.');
  const bytes=Buffer.from(encoded,'base64');
  if(bytes.length<1||bytes.length>49152)fail(400,'Invalid upload size.');
  await transaction(async c=>{
    await c.query('SELECT pg_advisory_xact_lock($1,$2)',[371,req.user.id]);
    await c.query("DELETE FROM field_upload_part WHERE staff_id=$1 AND created_at<now()-interval '7 days'",[req.user.id]);
    const prior=await c.query('SELECT (payload=$5 OR payload=$6) AS matches FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2 AND photo_uuid=$3 AND part=$4',[req.user.id,mutation,photo,part,bytes,media.segmentRef(bytes)]);
    if(prior.rowCount){if(!prior.rows[0].matches)fail(409,'Upload segment differs. Save a new copy.');return;}
    const quota=await c.query('SELECT count(*)::int n FROM field_upload_part WHERE staff_id=$1',[req.user.id]);
    if(quota.rows[0].n>=1400)fail(429,'Finish syncing your existing visits before uploading more photos.');
    const payload=await media.savePart(req.user.id,mutation,photo,part,bytes);
    await c.query('INSERT INTO field_upload_part(staff_id,mutation_id,photo_uuid,part,payload) VALUES($1,$2,$3,$4,$5)',[req.user.id,mutation,photo,part,payload]);
  });
  res.sendStatus(204);
}));
router.post('/api/field/sync',field,wrap(async(req,res)=>{
  const b=req.body, clientId=uuid(b.clientId), mutation=uuid(b.mutationId);
  if(Number(b.staffId)!==req.user.id)fail(403,'Sign back in as the officer who recorded this visit.');
  if(!kinds.includes(b.kind)||!/^\d{4}-\d{2}-\d{2}$/.test(b.day)||!Number.isFinite(Date.parse(b.day))||new Date(b.day).toISOString().slice(0,10)!==b.day)fail(400,'Choose an entry type and a valid date.');
  const visitNote=text(b.note,3000,false),village=text(b.village,120,false);
  const lat=coordinate(b.latitude,90),lon=coordinate(b.longitude,180);
  if((lat===null)!==(lon===null)||(!village&&lat===null))fail(400,'Capture a GPS location or enter the village.');
  const count=number(b.people,100000,true),employees=number(b.employees,100000,true),hours=number(b.hours,999999),revenue=number(b.revenue,999999999),cost=number(b.cost,999999999);
  if(b.kind==='business_metrics'&&(employees===null||hours===null||revenue===null||cost===null||!b.business))fail(400,'Complete the business metrics and select a business.');
  if(['food_distribution','school_payment'].includes(b.kind)&&count===null)fail(400,'Record the number of people served.');
  if(!!b.project===!!b.business)fail(400,'Choose one project or one business.');
  if(!Array.isArray(b.photos)||b.photos.length>3)fail(400,'Attach at most three photos per entry.');
  const cleanup=[];
  const result=await transaction(async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[clientId]);
    const {rows:[prior]}=await c.query('SELECT response,staff_id FROM field_sync_request WHERE mutation_id=$1',[mutation]);
    if(prior){if(prior.staff_id!==req.user.id)fail(403,'This request belongs to a different officer.');return prior.response;}
    if(b.kind==='business_metrics'&&b.business){
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['business-month:'+id(b.business)+':'+b.day.slice(0,7)]);
    }
    const {rows:[previous]}=await c.query('SELECT * FROM field_entry WHERE client_uuid=$1 FOR UPDATE',[clientId]);
    const {rows:[month]}=b.kind==='business_metrics'&&b.business&&!previous?await c.query("SELECT * FROM field_entry WHERE business_id=$1 AND entry_type='business_metrics' AND date_trunc('month',entry_date)=date_trunc('month',$2::date) ORDER BY field_entry_id DESC LIMIT 1 FOR UPDATE",[id(b.business),b.day]):{rows:[]};
    if(previous && previous.recorded_by!==req.user.id && req.user.role==='field')fail(403,'This record belongs to another officer.');
    const conflicting=month||(previous&&Number(b.baseVersion)!==previous.version?previous:null);
    if(conflicting){
      const proposed={kind:b.kind,day:b.day,note:visitNote,people:count,employees,hours,revenue,cost};
      const {rows:[conflict]}=await c.query('INSERT INTO entry_conflict(field_entry_id,submitted_by,base_version,submitted_data) VALUES($1,$2,$3,$4) RETURNING conflict_id',[conflicting.field_entry_id,req.user.id,Number(b.baseVersion)||0,proposed]);
      const response={status:'conflict',version:conflicting.version,conflictId:conflict.conflict_id};
      await c.query('INSERT INTO field_sync_request VALUES($1,$2,$3,$4)',[mutation,req.user.id,conflicting.field_entry_id,response]);
      return response;
    }
    const pillar=id(b.pillar),project=b.project?id(b.project):null,business=b.business?id(b.business):null;
    if(project && !(await c.query('SELECT 1 FROM project WHERE project_id=$1 AND pillar_id=$2',[project,pillar])).rowCount)fail(400,'Choose the correct project and pillar.');
    if(business && !(await c.query("SELECT 1 FROM business,pillar WHERE business_id=$1 AND pillar_id=$2 AND pillar_name='Job Creation'",[business,pillar])).rowCount)fail(400,'Select a business in Job Creation.');
    const args=[clientId,pillar,project,business,b.kind,b.day,lat,lon,count,employees,hours,revenue,visitNote,req.user.id,village,number(b.accuracy,1000000),cost,number(b.exchange,100)||null];
    const {rows:[entry]}=await c.query(`INSERT INTO field_entry(client_uuid,pillar_id,project_id,business_id,entry_type,entry_date,latitude,longitude,people_served,employees,hours_worked,monthly_revenue,note,recorded_by,village,gps_accuracy,operating_cost,usd_per_sbd)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT(client_uuid) DO UPDATE SET note=excluded.note,people_served=excluded.people_served,employees=excluded.employees,hours_worked=excluded.hours_worked,monthly_revenue=excluded.monthly_revenue,operating_cost=excluded.operating_cost,review_status='pending',public_verified=false,reviewed_at=NULL,version=field_entry.version+1
      RETURNING field_entry_id,version`,args);
    let storyId=null;
    for(const pic of b.photos){
      const photoId=uuid(pic.id),kind=pic.kind;
      if(!['internal','paper','public'].includes(kind))fail(400,'Choose the intended use of each photograph.');
      let imageData=pic.data;
      if(pic.parts){
        const {rows:parts}=await c.query('SELECT part,payload FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2 AND photo_uuid=$3 ORDER BY part',[req.user.id,mutation,photoId]);
        if(!Number.isInteger(pic.parts)||pic.parts>12||parts.length!==pic.parts||parts.some((r,i)=>r.part!==i))fail(422,'The photo upload is incomplete. Resume sync.');
        const buffers=await Promise.all(parts.map(r=>media.loadPart(req.user.id,mutation,photoId,r.part,r.payload)));
        for(const part of parts){
          const key=media.stagedKey(req.user.id,mutation,photoId,part.part,part.payload);
          if(key)cleanup.push(key);
        }
        imageData='data:image/jpeg;base64,'+Buffer.concat(buffers).toString('base64');
      }
      const bytes=await image(imageData,'jpeg',390000);
      if(kind==='public' && (!pic.signed||!Array.isArray(pic.people)||!pic.people.length||pic.people.length>15))fail(400,'Record consent for each person before requesting publication.');
      const signature=kind==='public'?await image(pic.signature,'png',80000):null;
      const savedPhoto=await media.savePhoto(clientId,photoId,bytes);
      const {rows:[photo]}=await c.query('INSERT INTO photo(field_entry_id,file_key,file_size_kb,client_uuid,original_kind,mime_type,image_bytes,signature,caption) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING photo_id',[entry.field_entry_id,savedPhoto.key,Math.ceil(savedPhoto.size/1024),photoId,kind,savedPhoto.type,savedPhoto.bytes,signature,text(pic.caption,255,false)]);
      if(kind==='public'&&pic.storyPermission===true&&b.kind==='story'&&!storyId){
        const draft=await c.query("INSERT INTO story(field_entry_id,title,body) VALUES($1,'Field story draft',$2) RETURNING story_id",[entry.field_entry_id,visitNote||'']);
        storyId=draft.rows[0].story_id;
      }
      if(kind==='public')for(const person of pic.people){
        const {rows:[p]}=await c.query('INSERT INTO consent_person(full_name,is_minor,guardian_name) VALUES($1,$2,$3) RETURNING person_id',[text(person.name,100),!!person.minor,text(person.guardian,100,!!person.minor)]);
        await c.query('INSERT INTO photo_consent(photo_id,person_id,consent_given_at) VALUES($1,$2,$3)',[photo.photo_id,p.person_id,b.day]);
        if(storyId&&pic.storyPermission===true) await c.query('INSERT INTO story_consent(story_id,person_id,consent_given_at) VALUES($1,$2,$3)',[storyId,p.person_id,b.day]);
      }
    }
    await c.query('DELETE FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2',[req.user.id,mutation]);
    await audit(c,req.user.id,'sync','field_entry',entry.field_entry_id);
    const response={status:'saved',version:entry.version};
    await c.query('INSERT INTO field_sync_request VALUES($1,$2,$3,$4)',[mutation,req.user.id,entry.field_entry_id,response]);
    return response;
  });
  if(result.status==='saved')media.discard(cleanup).catch(()=>console.error('Photo stage cleanup deferred'));
  res.status(result.status==='conflict'?409:200).json(result);
}));
module.exports=router;
