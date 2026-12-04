// READ queries for the field results we show donors. Only results staff approved and verified for the public are used.
const {db}=require('./common');
const {programs}=require('./site');
const targetsSQL='FROM field_entry f LEFT JOIN project p USING(project_id) LEFT JOIN business b USING(business_id)';
const programProvinceSQL = "coalesce(nullif(p.province,''),nullif(b.province,''),'Solomon Islands')";
const publicRecordSQL = "NOT f.superseded AND cardinality(f.missing_details)=0 AND f.review_status='approved' AND f.public_verified";
// donorCardSQL is the part of the SELECT that builds one result card. Photos only show if consent was given and not withdrawn.
// All queries using this condition alias the photo as ph.
const verifiedPhotoSQL = `ph.original_kind='public' AND ph.consent_verified AND ph.withdrawn_at IS NULL
  AND ph.signature IS NOT NULL AND EXISTS(SELECT 1 FROM photo_consent pc WHERE pc.photo_id=ph.photo_id)
  AND NOT EXISTS(SELECT 1 FROM photo_consent pc WHERE pc.photo_id=ph.photo_id AND pc.consent_withdrawn_at IS NOT NULL)`;
const donorCardSQL = `f.field_entry_id id,coalesce(f.public_province,${programProvinceSQL}) province,
    CASE WHEN p.field_uuid IS NULL AND f.entry_type<>'school_payment' THEN coalesce(p.project_name,b.business_name,replace(f.entry_type,'_',' ')) ELSE CASE WHEN f.entry_type='school_payment' THEN 'Education support' ELSE replace(f.entry_type,'_',' ') END END target,
    CASE WHEN f.entry_type='school_payment' AND f.capture_version=2 AND f.fee_class IS DISTINCT FROM 'School fee' THEN 'education_purchase' ELSE f.entry_type END kind,to_char(f.entry_date,'YYYY-MM-DD') AS day,f.public_summary summary,
    ARRAY(SELECT ph.photo_id FROM photo ph WHERE ph.field_entry_id=f.field_entry_id AND ${verifiedPhotoSQL} ORDER BY ph.photo_id) photos`;
// published() gets every approved, public result, newest first. The home page, impact map and reports all use this.
async function published(){
  const {rows}=await db.query(`SELECT ${donorCardSQL},f.capture_version,f.fee_class,f.project_id,
    lower(trim(coalesce(f.station,''))) station_key,f.reviewed_at,f.people_served,f.employees,
    f.business_id,f.monthly_revenue,f.operating_cost,f.usd_per_sbd,
    (f.capture_version=1 AND EXISTS(SELECT 1 FROM staff seed WHERE seed.staff_id=f.recorded_by AND seed.email LIKE '%@srca.example.org')) AS demonstration
    ${targetsSQL} WHERE ${publicRecordSQL} ORDER BY f.entry_date DESC,f.field_entry_id DESC`);
  return rows;
}
// published() orders newest first. Use the newest public location for each
// station and business so an updated location cannot count in two provinces.
function measurementRows(records){
  const fees=[],stations=new Map(),businesses=new Map();
  for(const row of records){
    if(row.kind==='school_payment'&&(row.capture_version!==2||row.fee_class==='School fee'))fees.push(row);
    if(row.kind==='installation'){
      const key=row.capture_version===2?row.project_id+':'+row.station_key:'legacy:'+row.id;
      if(!stations.has(key))stations.set(key,row);
    }
    if(row.kind==='business_metrics'&&!businesses.has(row.business_id))businesses.set(row.business_id,row);
  }
  return [fees,[...stations.values()],[...businesses.values()]];
}
// metrics() counts school fee payments, water stations and jobs for the summary numbers.
function metrics(records){
  const [fees,stations,businesses]=measurementRows(records);
  return [fees.length,stations.length,businesses.reduce((total,row)=>total+Number(row.employees||0),0)];
}
// Headcounts describe support per payment or station. The notebook does not identify individual students publicly.
// publicResults() adds up the totals shown on the site, like "students covered by school fees".
function publicResults(records){
  const [fees,stations,businesses]=measurementRows(records);
  function result(label,rows,amount){
    const known=rows.filter(row=>amount(row)!=null);
    return {label,value:known.length?known.reduce((total,row)=>total+Number(amount(row)),0):null,
      date:known[0]?.day||null,missing:rows.length-known.length};
  }
  return {
    education:result('Students covered by school-fee payments',fees,row=>row.people_served),
    water:result('Water installations',stations,()=>1),
    reach:result('People served by water installations',stations,row=>row.people_served),
    jobs:result('Employees in latest business reports',businesses,row=>row.employees)
  };
}
// Generalized province anchors on the 800 × 560 coastline, including the Temotu inset.
const provinceAnchors={
  Central:[458,288],Choiseul:[196,122],Guadalcanal:[460,337],Isabel:[368,198],
  'Makira-Ulawa':[598,419],Malaita:[530,265],'Rennell and Bellona':[461,518],Temotu:[704,430],Western:[211,218]
};
// provinceResults() groups results by province for the impact map. The x/y numbers above place each province on our map image.
function provinceResults(records){
  const groups=new Map();
  for(const row of records){
    if(!Object.hasOwn(provinceAnchors,row.province))continue;
    const name=row.province;
    if(!groups.has(name)){
      const [x,y]=provinceAnchors[name];
      groups.set(name,{name,x,y,count:0,latest:row.day,totals:[null,null,null]});
    }
    groups.get(name).count++;
  }
  measurementRows(records).forEach((rows,i)=>{
    for(const row of rows){
      const group=groups.get(row.province);
      const value=i===0?row.people_served:i===2?row.employees:1;
      if(group&&value!=null)group.totals[i]=(group.totals[i]??0)+Number(value);
    }
  });
  return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
// lookups() loads the dropdown lists (pillars, projects, businesses, support types) used by forms.
async function lookups() {
  const [{rows:pillars},{rows:projects},{rows:businesses},{rows:support}]=await Promise.all([
    db.query('SELECT pillar_id id,pillar_name name FROM pillar ORDER BY pillar_id'),
    db.query('SELECT project_id id,project_name name,pillar_id,province,village,field_uuid FROM project WHERE merged_into IS NULL ORDER BY project_name'),
    db.query('SELECT business_id id,business_name name,province FROM business ORDER BY business_name'),
    db.query('SELECT support_type_id id,support_type_name name FROM support_type ORDER BY support_type_id')
  ]);return {pillars,projects,businesses,support};
}
// pageCopy() gets the newest published version of a page's text that staff saved with the page editor.
async function pageCopy(slug) {
  const {rows}=await db.query("SELECT v.body FROM page p JOIN page_version v USING(page_id) WHERE p.slug=$1 AND v.status='published' ORDER BY v.version_no DESC LIMIT 1",[slug]);
  if(!rows.length)return null;
  try { const copy=JSON.parse(rows[0].body); if(typeof copy.title==='string'&&typeof copy.body==='string')return copy; } catch {}
  return {body:rows[0].body};
}
module.exports={verifiedPhotoSQL,publicRecordSQL,donorCardSQL,programProvinceSQL,published,metrics,publicResults,provinceResults,lookups,pageCopy,programs};
