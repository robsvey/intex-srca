const crypto=require('node:crypto');
const {db}=require('./common');
const {programs,roleTypes,pages}=require('./site');
const {published,metrics,lookups}=require('./records');
const editorial=require('./editorial');
const {paths,contentFor,originalSections}=require('./page-content');

async function renderPage(req,res,slug,copySource) {
  const hasReports=['home','impact','accountability','education','water','jobs','businesses'].includes(slug);
  const hasStories=['home','impact','education','water','jobs'].includes(slug);
  const [copy,all,options,calls,businesses,stories,partners]=await Promise.all([
    copySource,
    hasReports?published():[],
    slug==='contact'?lookups():null,
    ['contact','university'].includes(slug)
      ? db.query('SELECT id,title,body FROM university_call WHERE open ORDER BY id DESC').then(result=>result.rows):[],
    slug==='businesses'
      ? db.query('SELECT business_id,business_name,description,province,start_date FROM business WHERE published ORDER BY business_name').then(result=>result.rows):[],
    hasStories?db.query(`SELECT s.story_id,s.title,s.body,p.pillar_name FROM story s JOIN field_entry f USING(field_entry_id)
      JOIN pillar p ON p.pillar_id=f.pillar_id
      WHERE s.status='published' AND s.withdrawn_at IS NULL AND f.review_status='approved' AND f.public_verified
      AND EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id)
      AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id AND sc.consent_withdrawn_at IS NOT NULL)
      ORDER BY s.published_at DESC LIMIT 20`).then(result=>result.rows):[],
    slug==='about'?db.query('SELECT partner_name FROM partner WHERE show_publicly ORDER BY partner_name').then(result=>result.rows):[]
  ]);
  const content=contentFor(slug,copy);
  const province=slug==='impact'&&typeof req.query.province==='string'?req.query.province:'';
  res.render('site/page',{
    ...editorial,publicPage:true,slug,paths,title:content.title,lead:content.body,
    heroPhoto:content.heroPhoto,sections:content.sections,hasOriginalSections:Object.hasOwn(originalSections,slug),
    programs,province,records:province?all.filter(r=>r.province===province):all,
    mapProvinces:[...new Set(all.map(r=>r.province))],metrics:metrics(all),
    metricDates:['school_payment','installation','business_metrics'].map(kind=>all.find(r=>r.kind===kind)?.day),
    options,calls,businesses,partners,stories,roleTypes,
    contactOverride:slug==='contact'&&!!copy,inquiryCopy:{...editorial.inquiryCopy,Other:pages.contact},
    preselected:roleTypes.includes(req.query.type)?req.query.type:'Donor',
    call:String(req.query.call||''),requestId:crypto.randomUUID(),source:paths[req.query.from]||'/contact'
  });
}
module.exports=renderPage;
