const {db}=require('./common');
const {programs}=require('./site');
const targetsSQL='FROM field_entry f LEFT JOIN project p USING(project_id) LEFT JOIN business b USING(business_id)';
async function published(){
  const {rows}=await db.query(`SELECT f.field_entry_id id,coalesce(f.public_province,nullif(p.province,''),b.province,'Solomon Islands') province,
    CASE WHEN p.field_uuid IS NULL AND f.entry_type<>'school_payment' THEN coalesce(p.project_name,b.business_name,replace(f.entry_type,'_',' ')) ELSE CASE WHEN f.entry_type='school_payment' THEN 'Education support' ELSE replace(f.entry_type,'_',' ') END END target,
    f.capture_version,f.fee_class,f.project_id,lower(trim(coalesce(f.station,''))) station_key,
    CASE WHEN f.entry_type='school_payment' AND f.capture_version=2 AND f.fee_class IS DISTINCT FROM 'School fee' THEN 'education_purchase' ELSE f.entry_type END kind,to_char(f.entry_date,'YYYY-MM-DD') AS day,f.reviewed_at,f.people_served,f.employees,f.business_id,f.public_summary summary,f.monthly_revenue,f.operating_cost,f.usd_per_sbd,
    ARRAY(SELECT ph.photo_id FROM photo ph WHERE ph.field_entry_id=f.field_entry_id AND ph.original_kind='public' AND ph.consent_verified AND ph.withdrawn_at IS NULL
      AND ph.signature IS NOT NULL AND EXISTS(SELECT 1 FROM photo_consent pc WHERE pc.photo_id=ph.photo_id)
      AND NOT EXISTS(SELECT 1 FROM photo_consent pc WHERE pc.photo_id=ph.photo_id AND pc.consent_withdrawn_at IS NOT NULL)) photos
    ${targetsSQL} WHERE NOT f.superseded AND cardinality(f.missing_details)=0 AND f.review_status='approved' AND f.public_verified ORDER BY f.entry_date DESC,f.field_entry_id DESC`);
  return rows;
}
function metrics(records){
  const latest=new Map();
  for(const r of records) if(r.kind==='business_metrics' && !latest.has(r.business_id)) latest.set(r.business_id,Number(r.employees||0));
  const fees=records.filter(r=>r.kind==='school_payment'&&(r.capture_version!==2||r.fee_class==='School fee'));
  const stations=new Set(records.filter(r=>r.kind==='installation').map(r=>r.capture_version===2?r.project_id+':'+r.station_key:'legacy:'+r.id));
  return [fees.length,stations.size,[...latest.values()].reduce((a,b)=>a+b,0)];
}
async function lookups() {
  const [{rows:pillars},{rows:projects},{rows:businesses},{rows:support}]=await Promise.all([
    db.query('SELECT pillar_id id,pillar_name name FROM pillar ORDER BY pillar_id'),
    db.query('SELECT project_id id,project_name name,pillar_id,province,village,field_uuid FROM project WHERE merged_into IS NULL ORDER BY project_name'),
    db.query('SELECT business_id id,business_name name,province FROM business ORDER BY business_name'),
    db.query('SELECT support_type_id id,support_type_name name FROM support_type ORDER BY support_type_id')
  ]);return {pillars,projects,businesses,support};
}
async function pageCopy(slug) {
  const {rows}=await db.query("SELECT v.body FROM page p JOIN page_version v USING(page_id) WHERE p.slug=$1 AND v.status='published' ORDER BY v.version_no DESC LIMIT 1",[slug]);
  if(!rows.length)return null;
  try { const copy=JSON.parse(rows[0].body); if(typeof copy.title==='string'&&typeof copy.body==='string')return copy; } catch {}
  return {body:rows[0].body};
}
module.exports={published,metrics,lookups,pageCopy,programs};
