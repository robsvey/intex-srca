const express=require('express');
const {storeEvidence}=require('../lib/field-evidence');
const {captureVisit,fieldContext,fieldHistory}=require('../lib/field-capture');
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
router.get('/api/field/context',field,wrap(async(req,res)=>res.json({staff:req.user,...await lookups(),...await fieldContext()})));
router.get('/api/field/history',field,wrap(async(req,res)=>{
  res.json(await fieldHistory(req.user.id));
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
  if(b.captureVersion===2){
    const response=await captureVisit(b,req.user.id,number,coordinate);
    return res.status(response.status==='conflict'?409:200).json(response);
  }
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
    const {rows:[month]}=b.kind==='business_metrics'&&b.business&&!previous?await c.query("SELECT * FROM field_entry WHERE business_id=$1 AND entry_type='business_metrics' AND NOT superseded AND date_trunc('month',entry_date)=date_trunc('month',$2::date) ORDER BY field_entry_id DESC LIMIT 1 FOR UPDATE",[id(b.business),b.day]):{rows:[]};
    if(previous && previous.recorded_by!==req.user.id)fail(403,'This record belongs to another officer.');
    // Older notebooks may still send queued visits. They cannot rewrite a reviewed record
    // or apply an older data shape to a report captured with the current notebook.
    if(previous && (previous.review_status==='approved' || previous.public_verified || previous.filed || previous.superseded || previous.capture_version!==1))
      fail(409,'This report cannot be changed from an older notebook. Your saved copy is still on this device.');
    const conflicting=month||(previous&&Number(b.baseVersion)!==previous.version?previous:null);
    const pillar=id(b.pillar),project=b.project?id(b.project):null,business=b.business?id(b.business):null;
    if(project && !(await c.query('SELECT 1 FROM project WHERE project_id=$1 AND pillar_id=$2',[project,pillar])).rowCount)fail(400,'Choose the correct project and pillar.');
    if(business && !(await c.query("SELECT 1 FROM business,pillar WHERE business_id=$1 AND pillar_id=$2 AND pillar_name='Job Creation'",[business,pillar])).rowCount)fail(400,'Select a business in Job Creation.');
    const storedId=conflicting&&previous?require('node:crypto').randomUUID():clientId;
    const args=[storedId,pillar,project,business,b.kind,b.day,lat,lon,count,employees,hours,revenue,visitNote,req.user.id,village,number(b.accuracy,1000000),cost,number(b.exchange,100)||null,Boolean(conflicting)];
    const {rows:[entry]}=await c.query(`INSERT INTO field_entry(client_uuid,pillar_id,project_id,business_id,entry_type,entry_date,latitude,longitude,people_served,employees,hours_worked,monthly_revenue,note,recorded_by,village,gps_accuracy,operating_cost,usd_per_sbd,superseded)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      ON CONFLICT(client_uuid) DO UPDATE SET note=excluded.note,people_served=excluded.people_served,employees=excluded.employees,hours_worked=excluded.hours_worked,monthly_revenue=excluded.monthly_revenue,operating_cost=excluded.operating_cost,review_status='pending',public_verified=false,reviewed_at=NULL,version=field_entry.version+1
      RETURNING field_entry_id,version`,args);
    await storeEvidence(c,{...b,clientId:storedId},entry,visitNote,req.user.id,cleanup);
    await c.query('DELETE FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2',[req.user.id,mutation]);
    await audit(c,req.user.id,'sync','field_entry',entry.field_entry_id);
    let response={status:'saved',version:entry.version};
    if(conflicting){
      const proposed={kind:b.kind,day:b.day,note:visitNote,people:count,employees,hours,revenue,cost};
      const {rows:[conflict]}=await c.query('INSERT INTO entry_conflict(field_entry_id,submitted_by,base_version,submitted_data,alternative_id) VALUES($1,$2,$3,$4,$5) RETURNING conflict_id',[conflicting.field_entry_id,req.user.id,conflicting.version,proposed,entry.field_entry_id]);
      response={status:'conflict',version:conflicting.version,conflictId:conflict.conflict_id};
    }
    await c.query('INSERT INTO field_sync_request VALUES($1,$2,$3,$4)',[mutation,req.user.id,entry.field_entry_id,response]);
    return response;
  });
  media.discard(cleanup).catch(()=>console.error('Photo stage cleanup deferred'));
  res.status(result.status==='conflict'?409:200).json(result);
}));
module.exports=router;
