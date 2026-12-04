// Builds every public page, including the landing page. It runs the database queries the page needs
// and then renders views/site/page.ejs with the results.
const crypto=require('node:crypto');
const {db}=require('./common');
const {programs,roleTypes,donorSupport}=require('./site');
const {published,publicResults,provinceResults,lookups,pageCopy}=require('./records');
const editorial=require('./editorial');
const siteFields=require('./site-fields');
const {paths,contentFor,originalSections}=require('./page-content');

// hasReports / hasStories decide which pages need field results and stories, so other pages don't run extra queries.
async function renderPage(req,res,slug,copySource,reportsSource,sharedSource=pageCopy('shared')) {
  const hasReports=['home','about','impact','accountability','education','water','jobs','businesses'].includes(slug);
  const hasStories=['home','impact','education','water','jobs'].includes(slug);
  // Promise.all runs these queries at the same time instead of one after another, so the page loads faster.
  const [copy,all,options,calls,businesses,stories,directory,shared]=await Promise.all([
    copySource,
    hasReports?(reportsSource??published()):[],
    slug==='contact'?lookups():null,
    ['contact','university'].includes(slug)
      ? db.query('SELECT id,title,body FROM university_call WHERE open ORDER BY id DESC').then(result=>result.rows):[],
    slug==='businesses'
      ? db.query('SELECT business_id,business_name,description,province,start_date FROM business WHERE published ORDER BY business_name').then(result=>result.rows):[],
    // Stories only show if they were approved by staff and the people in them gave consent that hasn't been withdrawn.
    hasStories?db.query(`SELECT s.story_id,s.title,s.body,p.pillar_name FROM story s JOIN field_entry f USING(field_entry_id)
      JOIN pillar p ON p.pillar_id=f.pillar_id
      WHERE s.status='published' AND s.withdrawn_at IS NULL AND NOT f.superseded AND f.review_status='approved' AND f.public_verified
      AND EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id)
      AND NOT EXISTS(SELECT 1 FROM story_consent sc WHERE sc.story_id=s.story_id AND sc.consent_withdrawn_at IS NOT NULL)
      ORDER BY s.published_at DESC LIMIT 20`).then(result=>result.rows):[],
    ['accountability','about','contact'].includes(slug)?require('./directory').listedItems(true):[],
    sharedSource
  ]);
  const library=await require('./site-photos').libraryFor(copy);
  const content=contentFor(slug,copy,library);
  const siteField=siteFields.reader(shared?.fields,content.fields,library);
  const inquiryCopy={Donor:[content.title,content.body]};
  if(slug==='contact'){
    for(const role of roleTypes.filter(role=>role!=='Donor')){
      const prefix='contactRoles.'+role.toLowerCase().replace(/[^a-z]+/g,'-');
      inquiryCopy[role]=[siteField(prefix+'-0'),siteField(prefix+'-1')];
    }
  }
  // footprint = the numbers per province for the impact map on the home and impact pages.
  const footprint=['impact','home'].includes(slug)?provinceResults(all):[];
  const province=slug==='impact'&&footprint.some(row=>row.name===req.query.province)?req.query.province:'';
  const mapReport = slug==='impact' ? all.find(report=>String(report.id)===req.query.report) : null;
  if(slug==='impact' && req.query.report && !mapReport) {
    return res.status(404).render('message',{title:'Report unavailable',message:'This report is unavailable for public viewing.'});
  }
  const sourceSlug=Object.hasOwn(paths,req.query.from)?req.query.from:'contact';
  // Send everything to the EJS template. publicPage tells the layout to use the donor site header and footer.
  return res.render('site/page',{
    ...editorial,photos:library,siteField,publicPage:true,slug,paths,title:content.title,lead:content.body,
    heroPhoto:content.heroPhoto,video:content.video,sections:content.sections,hasOriginalSections:Object.hasOwn(originalSections,slug),
    programs,province,mapReport,records:province?all.filter(r=>r.province===province):all,
    footprint,includesDemo:all.some(row=>row.demonstration),hasPublishedReports:all.length>0,results:publicResults(all),
    options,calls,businesses,directory,partners:directory.filter(i=>i.kind==='Partner'),stories,roleTypes,donorSupport,
    inquiryMessage:req.query.topic==='stewardship'?'Please send the current board list and the latest financial report, including program and administration costs.':'',
    locations:require('./locations.json'),contactOverride:slug==='contact'&&!!copy,inquiryCopy,
    preselected:roleTypes.includes(req.query.type)?req.query.type:'Donor',
    // requestId is a new random id for the contact form so a double submit only saves once.
    call:String(req.query.call||''),requestId:crypto.randomUUID(),sourceSlug,source:paths[sourceSlug]
  });
}
module.exports=renderPage;
