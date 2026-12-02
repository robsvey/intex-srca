const reviewPath = '/r/2fa95c703a1f4f78a891881c';
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const json = (value,status=200)=>Response.json(value,{status,headers});
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const bounded = (value,max)=>typeof value==='string' && value.trim().length>0 && value.length<=max;
const prefix = 'team-comments/';
async function readComments(bucket) {
  const notes=[];let cursor;
  do {
    const page=await bucket.list({prefix,cursor,limit:100});
    for(let i=0;i<page.objects.length;i+=12){
      const items=await Promise.all(page.objects.slice(i,i+12).map(async ({key})=>{
        const obj=await bucket.get(key); return obj ? obj.json() : null;
      }));
      notes.push(...items.filter(Boolean));
    }
    cursor=page.truncated?page.cursor:undefined;
  } while(cursor);
  return json(notes.sort((a,b)=>b.date.localeCompare(a.date)));
}
async function feedback(req,bucket){
  if(req.method==='GET')return readComments(bucket);
  if(!['POST','DELETE'].includes(req.method))return json({},405);
  if(req.headers.get('Origin')!==new URL(req.url).origin || !req.headers.get('Content-Type')?.startsWith('application/json'))return json({},403);
  if(Number(req.headers.get('Content-Length'))>16000)return json({},413);
  const raw=await req.text();if(raw.length>8000)return json({},413);
  let d;try{d=JSON.parse(raw)}catch{return json({},400)}
  if(!d||!uuid.test(d.id)||!uuid.test(d.owner))return json({},400);
  const key=prefix+d.id;
  if(req.method==='DELETE'){
    const old=await bucket.head(key);
    if(old?.customMetadata?.owner!==d.owner)return json({},403);
    await bucket.delete(key);return json({removed:true});
  }
  if((d.area!=null && !bounded(d.area,100))||!bounded(d.route,240)||!bounded(d.who,70)||!bounded(d.comment,2000))return json({},400);
  const note={id:d.id,route:d.route.trim(),who:d.who.trim(),comment:d.comment.trim(),...(d.area?{area:d.area.trim()}:{}),date:new Date().toISOString()};
  const created=await bucket.put(key,JSON.stringify(note),{onlyIf:{etagDoesNotMatch:'*'},customMetadata:{owner:d.owner}});
  if(!created && (await bucket.head(key))?.customMetadata?.owner!==d.owner)return json({},409);
  return json({saved:true},created?201:200);
}
export default {
  async fetch(req,env){
    const url = new URL(req.url);
    const path=url.pathname.replace(/\/$/,'');
    if(path===reviewPath+'/feedback')return feedback(req,env.BUCKET);
    if(path===reviewPath && url.searchParams.has('asset') && ['GET','HEAD'].includes(req.method)){
      const name = url.searchParams.get('asset');
      if(!Object.hasOwn(assets,name))return new Response(null,{status:404,headers});
      const asset = assets[name];
      const cache = url.searchParams.get('v') === asset.revision ? 'private, max-age=31536000, immutable' : 'no-cache';
      const body = req.method==='HEAD' ? null : Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0));
      return new Response(body,{headers:{...headers,'Cache-Control':cache,'Content-Type':asset.type}});
    }
    if(path===reviewPath && ['GET','HEAD'].includes(req.method))return new Response(req.method==='HEAD'?null:page,{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}});
    if(path==='/robots.txt')return new Response('User-agent: *\nDisallow: /',{headers});
    return new Response('Open the full team review link from Nathan.',{status:404,headers});
  }
};
