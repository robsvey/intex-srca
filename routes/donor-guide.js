// Routes for the "Ask SR&C" question box and the "download the public site" file.
const express=require('express');
const {rateLimit}=require('express-rate-limit');
const sanitize=require('sanitize-html');
const {wrap,db}=require('../lib/common');
const {paths,labels}=require('../lib/page-content');
const {pageCopy,published}=require('../lib/records');
const renderPage=require('../lib/render-page');
const {publicGuide}=require('../lib/donor-guide');
const router=express.Router();
// Bound repeated catalog and export generation.
const limit=(max,global=false)=>rateLimit({windowMs:15*60e3,limit:max,standardHeaders:'draft-7',legacyHeaders:false,
  ...(global?{keyGenerator:()=> 'public-guide'}:{}),message:{error:'Please try again in a few minutes.'}});
router.get('/api/ask-srca',limit(20),limit(120,true),wrap(async(_req,res)=>{
  res.set('Cache-Control','no-store').json(await publicGuide());
}));
const site='https://risesolomons.org';
// chapterText() cleans a page's HTML with sanitize-html, keeping only safe tags like headings, paragraphs and links.
function chapterText(html,path,chaptersByPath){
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if(!main)throw Error('Missing public page');
  return sanitize(main[1],{
    allowedTags:['section','h1','h2','h3','h4','p','div','span','b','strong','em','a','dl','dt','dd','ul','ol','li','article','small','figcaption','summary','br'],
    allowedAttributes:{a:['href']},allowedSchemes:['http','https','mailto','tel'],
    nonTextTags:['style','script','textarea','form','button','noscript','svg','picture'],
    transformTags:{a:(_,attrs)=>{
      let href;
      try{
        const link=new URL(attrs.href,site+path);
        const local=link.origin===site&&!link.search&&!link.hash&&chaptersByPath.get(link.pathname);
        href=local?'#page-'+local:link.href;
      }catch{}
      return {tagName:'a',attribs:href?{href}:{}};
    }}
  });
}
// Builds one HTML file with every public page in it, so donors can save the site or print it to PDF.
router.get('/downloads/public-site.html',limit(5),limit(40,true),wrap(async(req,res)=>{
  const [shared,businessCopy,reports,businesses]=await Promise.all([pageCopy('shared'),pageCopy('businesses'),published(),db.query(
    'SELECT business_id,business_name,description,province,start_date FROM business WHERE published ORDER BY business_name')]);
  const businessFields=require('../lib/site-fields').reader(shared?.fields,businessCopy?.fields);
  const chapters=Object.entries(paths).map(([slug,path])=>({slug,path,label:labels[slug]}));
  for(const business of businesses.rows){
    chapters.push({slug:'business-'+business.business_id,path:'/businesses/'+business.business_id,label:business.business_name,business});
  }
  const chaptersByPath=new Map(chapters.map(chapter=>[chapter.path,chapter.slug]));
  const render=(template,values)=>new Promise((resolve,reject)=>req.app.render(template,{...values,user:null,cmsPreview:true},(error,html)=>error?reject(error):resolve(html)));
  for(const chapter of chapters){
    const html=chapter.business?await render('site/business',{publicPage:true,siteField:businessFields,title:chapter.label,business:chapter.business,
      reports:reports.filter(r=>r.kind==='business_metrics'&&r.business_id===chapter.business.business_id)}):
      await renderPage({query:{}},{render},chapter.slug,pageCopy(chapter.slug),reports,shared);
    chapter.body=chapterText(html,chapter.path,chaptersByPath);
  }
  res.set('Cache-Control','no-store').attachment('Solomon-Rise-and-Care.html').render('site/public-export',{chapters,site,day:new Date().toISOString().slice(0,10)});
}));
module.exports=router;
