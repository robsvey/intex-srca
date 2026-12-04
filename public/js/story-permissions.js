const byId = (id) => document.getElementById(id);
const content = byId('permissions'), status = byId('permission-status'), network = byId('permission-network');
const copy = {
  ready: ['', ''],
  offline: ['Reconnect to the office, then review the current story before signing.', 'Konek moa long ofis, den lukim stori moa bifo iu saen.'],
  checking: ['Checking the office connection…', 'Sekem koneksen long ofis…'],
  access: ['Sign in again to open the current stories.', 'Saen in moa fo openem olketa stori.'],
  changed: ['This version is no longer available. Reopen the current stories.', 'Disfala stori i senis. Openem olketa stori moa.'],
  grant: ['Confirm permission before signing.', 'Sekem pamis bifo iu saen.'],
  signer: ['Enter the full name of the signer shown.', 'Taepem ful nem blong man o woman wea mas saen.'],
  saving: ['Sending signature…', 'Sendem saen…'],
  saved: ['The office received this signature.', 'Ofis kasem disfala saen finis.'],
  uncertain: ['The office has not confirmed this signature. Reopen the current stories to check before signing again.', 'Ofis no talem yet sapos saen i kasem. Openem olketa stori moa fo sekem fastaem.']
};
let language = (localStorage.getItem('srca-field-language') || navigator.language.split('-')[0]) === 'pis' ? 'pis' : 'en';
let message = status.dataset.initialError || 'ready', connection = 'online', requestNumber = 0;
function render() {
  document.documentElement.lang = language;
  document.title = language === 'pis' ? 'Pamis fo serem stori | Buk blong filwok' : 'Story permissions | Field notebook';
  for (const el of document.querySelectorAll('[data-pijin]')) {
    el.dataset.english ??= el.textContent;
    el.textContent = language === 'pis' ? el.dataset.pijin : el.dataset.english;
  }
  for (const btn of document.querySelectorAll('[data-lang]')) btn.setAttribute('aria-pressed',String(btn.dataset.lang === language));
  const offline = connection === 'offline', checking = connection === 'checking';
  network.classList.toggle('off',offline || checking);
  network.querySelector('use').setAttribute('href',offline || checking ? '#i-offline' : '#i-online');
  network.lastElementChild.textContent = checking ? (language==='pis'?'Sekem…':'Checking…') : offline ? (language==='pis'?'Oflaen':'Offline') : 'Online';
  status.textContent = copy[message][language==='pis'?1:0];
  content.hidden = connection !== 'online' || ['changed','uncertain','access'].includes(message);
  byId('permission-reload').hidden = !['changed','uncertain','access','offline'].includes(message);
}
for (const btn of document.querySelectorAll('[data-lang]')) btn.addEventListener('click',()=>{
  language=btn.dataset.lang;localStorage.setItem('srca-field-language',language);render();
});
function offline() {
  ++requestNumber;
  connection='offline';message='offline';render();
}
async function reconnect() {
  if (!navigator.onLine) return offline();
  const n=++requestNumber;
  connection='checking';message='checking';render();
  try {
    const res=await fetch(location.pathname,{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(n!==requestNumber)return;
    if(res.status===204) return location.reload();
    if(res.status===401 || res.status===403 || res.redirected){connection='online';message='access';render();return;}
  } catch { if(n!==requestNumber)return; }
  offline();
}
content.addEventListener('submit',async event=>{
  event.preventDefault();
  if (!navigator.onLine || connection!=='online') return offline();
  const form=event.target,button=form.querySelector('button[type=submit]');
  if(button.disabled)return;
  button.disabled=true;message='saving';render();
  try {
    const res=await fetch(form.action,{method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams(new FormData(form)),cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(res.status===204){
      form.closest('article').remove();
      byId('no-stories').hidden=!!content.querySelector('article');
      message='saved';
    }else if(res.status===401||res.status===403||res.redirected){message='access';}
    else{const body=await res.json();message=['grant','signer','changed'].includes(body.error)?body.error:'uncertain';}
  }catch{connection='offline';message='uncertain';}
  finally{button.disabled=false;render();}
});
window.addEventListener('offline',offline);
window.addEventListener('online',reconnect);
window.addEventListener('pagehide',()=>{for(const form of document.forms) form.reset();content.hidden=true;});
window.addEventListener('pageshow',event=>{
  if(event.persisted)return reconnect();
  if(!navigator.onLine)offline();
});
if (!navigator.onLine) offline(); else render();
