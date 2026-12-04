const version='srca-field-offline-v14';
const notebook='/field/offline';
const shell=[notebook,'/css/controls.css','/css/field.css?v=9','/js/field-notebook.js?v=13','/js/field-storage.js?v=9','/js/field-photos.js?v=9','/js/session.js','/field/manifest.webmanifest','/assets/srca-logo-full-white.svg','/assets/srca-logo-icon-color.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('srca-field-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));

async function cachedNotebook(cache){
  const cached=await cache.match(notebook,{ignoreVary:true});
  if(!cached) return null;
  const until=cached.headers.get('X-SRCA-Access-Until');
  if(cached.headers.get('X-SRCA-Offline-Mode')==='device' || Number(until)>Date.now() || (!until && ['localhost','127.0.0.1'].includes(location.hostname))) return cached;
  return null;
}
async function navigate(request){
  const cache=await caches.open(version);
  let response;
  try{response=await fetch(request);}catch{
    return await cachedNotebook(cache) || new Response('Reconnect to enter the site password and reopen the field notebook.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
  if(response.headers.get('X-SRCA-Site-Access')==='locked'){
    await cache.delete(notebook,{ignoreVary:true});
  }else if(response.ok && !response.redirected){
    if(new URL(request.url).pathname===notebook){
      await cache.put(notebook,response.clone());
    }else{
      const grant=response.headers.get('X-SRCA-Access-Until');
      const cached=await cachedNotebook(cache);
      if(!cached || cached.headers.get('X-SRCA-Access-Until')!==grant || cached.headers.get('X-SRCA-Offline-Mode')!==response.headers.get('X-SRCA-Offline-Mode')){
        try{
          const latest=await fetch(notebook,{cache:'no-store'});
          if(latest.ok && !latest.redirected) await cache.put(notebook,latest);
        }catch{/* The current online document can still open. */}
      }
    }
  }
  return response;
}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin)return;
  if(event.request.mode==='navigate' && url.pathname==='/field/story-permissions'){
    event.respondWith(fetch(event.request).catch(()=>Response.redirect(new URL('/field#story-permissions-offline',url).href)));
    return;
  }
  if(url.pathname===notebook || (event.request.mode==='navigate' && url.pathname==='/field')){
    event.respondWith(navigate(event.request));
  }else if(shell.includes(url.pathname+url.search)){
    event.respondWith((async()=>{
      const cache=await caches.open(version);
      const permitted=await cachedNotebook(cache);
      return (permitted && await cache.match(event.request,{ignoreVary:true})) || fetch(event.request);
    })());
  }
});
