const {pages} = require('./site');
const {features,photos,inquiryCopy} = require('./editorial');
const {text,fail} = require('./common');

const paths = {home:'/',work:'/work',education:'/work/education',water:'/work/water',jobs:'/work/jobs',impact:'/impact',about:'/about',accountability:'/accountability',businesses:'/businesses',partner:'/get-involved',contact:'/contact',university:'/university',privacy:'/privacy',brand:'/brand'};
const labels = {home:'Home',work:'Our work',education:'Education',water:'Water and housing',jobs:'Job creation',impact:'Impact map',about:'About',accountability:'Accountability',businesses:'Businesses',partner:'Get involved',contact:'Contact',university:'University projects',privacy:'Privacy',brand:'Brand resources'};
const links = {
  ...Object.fromEntries(Object.entries(paths).map(([slug,path])=>[path,labels[slug]])),
  '/work/water#home-repair':'Home repair photos',
  '/reports/november-2026-program-results.pdf':'Founders’ program results (PDF)',
  '/reports/srca-company-profile.pdf':'SRCA company profile (PDF)',
  '/contact?type=Institutional%20funder&from=accountability':'Report request',
  '/contact?type=Business&from=businesses':'Business inquiry'
};
const heroPhotos = {home:'wash-installation',about:'honiara-team',work:'field-officers',businesses:'workshop',
  university:'business-class',accountability:'honiara-team',partner:'village-jetty',
  ...Object.fromEntries(Object.entries(features).map(([slug,f])=>[slug,f.photo]))};
const verification = {
  heading:'How we check field reports',
  body:'Field officers write up each visit and take photos when they can. Once they have a signal, they send the report to Honiara. Office staff check it and decide what to publish.\n\nWe keep receipts and household locations private. Before we publish a photo or story, we check that the people in it have given permission.',
  link:'/contact?type=Institutional%20funder&from=accountability',linkText:'Request a report or governance document'
};
const originalSections = {
  home:{photo:'repair-after',heading:'One home before and after repairs',body:'The crew’s photos show the old timber walls and the covered veranda of the repaired home.',link:'/work/water#home-repair',linkText:'See the repair photos'},
  about:{photo:'field-officers',heading:'How the association began',body:'Corey and Janis Lindley served as missionaries in the Solomon Islands. In 2025, they founded Solomon Rise & Care with Solomon Islanders.\n\nThe association is registered in the Solomon Islands under the Charitable Trust Act. Its registration number is CT 134 of 2026.',link:'/accountability',linkText:'How we report our work'},
  businesses:{photo:'enterprise-detail',heading:'The café and farming pilots',body:'In November 2026, the founders described two pilots. The women’s team was looking for a site for a café selling shave ice. The farming pilot would raise livestock and grow crops for local markets.',link:'/contact?type=Business&from=businesses',linkText:'Partner as a business'},
  accountability:{...verification,photo:'station-work'},
  ...Object.fromEntries(Object.entries(features).map(([slug,f])=>[slug,{heading:f.heading,body:f.body+'\n\n'+f.follow,photo:f.detail}]))
};
function videoLinks(value) {
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname;
  let key;
  if (host === 'youtu.be') key = path.slice(1);
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    key = path === '/watch' ? url.searchParams.get('v') : path.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1];
  }
  if (key && /^[A-Za-z0-9_-]{11}$/.test(key)) {
    return { watch: 'https://www.youtube.com/watch?v=' + key, player: 'https://www.youtube-nocookie.com/embed/' + key };
  }
  const vimeo = host === 'vimeo.com' && path.match(/^\/(\d{1,12})\/?$/);
  return vimeo ? { watch: 'https://vimeo.com/' + vimeo[1], player: 'https://player.vimeo.com/video/' + vimeo[1] } : null;
}
function contentFor(slug,copy) {
  const [title,body]=slug==='contact'?inquiryCopy.Donor:pages[slug];
  const sections=Array.isArray(copy?.sections)?copy.sections:originalSections[slug]?[originalSections[slug]]:[];
  return {title:copy?.title||title,body:copy?.body||body,sections,video:slug==='home'?videoLinks(copy?.videoUrl):null,
    heroPhoto:heroPhotos[slug]?(Object.hasOwn(photos,copy?.heroPhoto)?copy.heroPhoto:heroPhotos[slug]):null};
}
const maxSections=8;
function fromForm(slug,form) {
  const copy={title:text(form.title,150),body:text(form.body,6000)};
  if(slug==='home' && Object.hasOwn(form,'videoUrl')){
    const input=text(form.videoUrl,500,false);
    const video=videoLinks(input);
    if(input&&!video)fail(400,'Enter a public YouTube or Vimeo video link.');
    copy.videoUrl=video?.watch||'';
  }
  if(form.sectionEditor!=='1') return copy;
  if(heroPhotos[slug]&&form.heroPhoto){
    if(!Object.hasOwn(photos,form.heroPhoto))fail(400,'Choose a library photo.');
    copy.heroPhoto=form.heroPhoto;
  }
  const values=name=>form[name]===undefined?[]:[].concat(form[name]);
  const headings=values('heading');
  const fields=['sectionBody','photo','link','linkText'].map(values);
  if(headings.length>maxSections || fields.some(field=>field.length!==headings.length)) fail(400,'Check the page sections and try again.');
  copy.sections=headings.map((heading,i)=>{
    const [body,photo,link,linkText]=fields.map(field=>field[i]);
    if((photo&&!Object.hasOwn(photos,photo)) || (link&&!Object.hasOwn(links,link))) fail(400,'Choose a listed photo or destination.');
    return {heading:text(heading,150),body:text(body,2500),photo:photo||'',link:link||'',linkText:link?text(linkText,100,false)||links[link]:''};
  });
  return copy;
}
module.exports={paths,labels,links,heroPhotos,originalSections,contentFor,fromForm,maxSections};
