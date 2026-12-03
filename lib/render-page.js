const crypto=require('node:crypto');
const {db}=require('./common');
const {programs,roleTypes,donorSupport,giftBudgets,pages}=require('./site');
const {published,metrics,provinceResults,lookups}=require('./records');
const editorial=require('./editorial');
const {paths,contentFor,originalSections}=require('./page-content');

async function renderPage(req,res,slug,copySource) {
  const hasReports=['home','about','impact','accountability','education','water','jobs','businesses'].includes(slug);
  const hasStories=['home','impact','education','water','jobs'].includes(slug);
  const [copy,all,options,calls,businesses,stories,directory]=await Promise.all([
    copySource,
    hasReports?published():[],
    slug==='contact'?lookups():null,
    ['contact','university'].includes(slug)
      ? db.query('SELECT id,title,body FROM university_call WHERE open ORDER BY id DESC').then(result=>result.rows):[],
    slug==='businesses'
      ? db.query('SELECT business_id,business_name,description,province,start_date FROM business WHERE published ORDER BY business_name').then(result=>result.rows):[],
    hasStories?db.query(`SELECT s.story_id,s.title,s.body,p.pillar_name FROM story s JOIN field_entry f USING(field_entry_id)
      JOIN pillar p ON p.pillar_id=f.pillar_id
      WHERE s.status='published' AND s.withdrawn_at IS NULL AND NOT f.superseded AND f.review_status='approved' AND f.public_verified
      AND EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id)
      AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id AND sc.consent_withdrawn_at IS NOT NULL)
      ORDER BY s.published_at DESC LIMIT 20`).then(result=>result.rows):[],
    ['accountability','about','contact'].includes(slug)?require('./directory').listedItems(true):[]
  ]);
  const content=contentFor(slug,copy);
  const footprint=['impact','home'].includes(slug)?provinceResults(all):[];
  const province=slug==='impact'&&footprint.some(row=>row.name===req.query.province)?req.query.province:'';
  const mapReport = slug==='impact' ? all.find(report=>String(report.id)===req.query.report) : null;
  if(slug==='impact' && req.query.report && !mapReport) {
    return res.status(404).render('message',{title:'Report unavailable',message:'This report is unavailable for public viewing.'});
  }
  const sourceSlug=Object.hasOwn(paths,req.query.from)?req.query.from:'contact';
  res.render('site/page',{
    ...editorial,publicPage:true,slug,paths,title:content.title,lead:content.body,
    heroPhoto:content.heroPhoto,video:content.video,sections:content.sections,hasOriginalSections:Object.hasOwn(originalSections,slug),
    programs,province,mapReport,records:province?all.filter(r=>r.province===province):all,
    footprint,hasPublishedReports:all.length>0,metrics:metrics(all),
    metricDates:['school_payment','installation','business_metrics'].map(kind=>all.find(r=>r.kind===kind)?.day),
    options,calls,businesses,directory,partners:directory.filter(i=>i.kind==='Partner'),stories,roleTypes,donorSupport,giftBudgets,
    giftBudget:giftBudgets.some(b=>b.amount===req.query.budget)?req.query.budget:'',
    inquiryMessage:req.query.topic==='stewardship'?'Please send the current board list and the latest financial report, including program and administration costs.':'',
    locations:require('./locations.json'),contactOverride:slug==='contact'&&!!copy,inquiryCopy:{...editorial.inquiryCopy,Other:pages.contact},
    preselected:roleTypes.includes(req.query.type)?req.query.type:'Donor',
    call:String(req.query.call||''),requestId:crypto.randomUUID(),sourceSlug,source:paths[sourceSlug]
  });
}
module.exports=renderPage;
