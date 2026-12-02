const version='srca-field-offline-v3';
const shell=['/field/offline','/css/styles.css','/js/field.js','/js/session.js','/field/manifest.webmanifest','/assets/srca-logo-full-color.svg','/assets/srca-logo-full-white.svg','/assets/poppins-400.woff2','/assets/poppins-600.woff2','/assets/bricolage-grotesque-800.woff2'];
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('srca-field-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin)return;
  if(event.request.mode==='navigate'&&url.pathname==='/field'){
    event.respondWith(fetch(event.request).catch(()=>caches.match('/field/offline')));return;
  }
  if(shell.includes(url.pathname))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
