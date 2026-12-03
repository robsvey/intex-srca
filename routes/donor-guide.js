const express=require('express');
const {rateLimit}=require('express-rate-limit');
const sanitize=require('sanitize-html');
const {wrap,fail}=require('../lib/common');
const {paths,labels}=require('../lib/page-content');
const {pageCopy}=require('../lib/records');
const renderPage=require('../lib/render-page');
const {answer}=require('../lib/donor-guide');
const router=express.Router();
const limit=(max,global=false)=>rateLimit({windowMs:15*60e3,limit:max,standardHeaders:'draft-7',legacyHeaders:false,
  ...(global?{keyGenerator:()=> 'public-guide'}:{}),message:{error:'Please try again in a few minutes.'}});
router.post('/api/ask-srca',limit(20),limit(120,true),wrap(async(req,res)=>{
  const {question,previous=[]}=req.body||{};
  if(typeof question!=='string'||!question.trim()||question.length>400||!Array.isArray(previous)||previous.length>2||previous.some(key=>typeof key!=='string'||key.length>25))fail(400,'Enter a question of up to 400 characters.');
  res.set('Cache-Control','no-store').json(await answer(question.trim(),previous));
}));
const site='https://risesolomons.org';
async function exportChapter(app,slug){
  const render=(template,values)=>new Promise((resolve,reject)=>app.render(template,{...values,user:null,cmsPreview:true},(error,html)=>error?reject(error):resolve(html)));
  const html=await renderPage({query:{}},{render},slug,pageCopy(slug));
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if(!main)throw Error('Missing public page');
  return sanitize(main[1],{
    allowedTags:['section','h1','h2','h3','h4','p','div','span','b','strong','em','a','dl','dt','dd','ul','ol','li','article','small','figcaption','summary','br'],
    allowedAttributes:{a:['href']},allowedSchemes:['http','https','mailto','tel'],
    nonTextTags:['style','script','textarea','form','button','noscript','svg','picture'],
    transformTags:{a:(_,attrs)=>{
      let href;
      try{href=new URL(attrs.href,site+paths[slug]).href;}catch{}
      return {tagName:'a',attribs:href?{href}:{}};
    }}
  });
}
router.get('/downloads/public-site.html',limit(5),wrap(async(req,res)=>{
  const chapters=[];
  for(const [slug,path] of Object.entries(paths))chapters.push({slug,path,label:labels[slug],body:await exportChapter(req.app,slug)});
  res.set('Cache-Control','no-store').attachment('Solomon-Rise-and-Care.html').render('site/public-export',{chapters,site,day:new Date().toISOString().slice(0,10)});
}));
module.exports=router;
