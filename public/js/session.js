// When someone logs out, clear the field app data saved in this browser so the next person can't see it.
document.querySelectorAll('form[data-logout]').forEach(form=>{
  form.addEventListener('submit',()=>{
    localStorage.removeItem('srca-field-context');
  });
});

// Lets you close the dropdown menu with the Escape key or by clicking somewhere else.
const pulldown=document.querySelector('.pulldown');
if(pulldown){
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&pulldown.open){pulldown.open=false;pulldown.querySelector('summary').focus();}});
  document.addEventListener('click',event=>{if(pulldown.open&&!pulldown.contains(event.target))pulldown.open=false;});
}

const cookieNotice=document.querySelector('.cookie-notice');
if(cookieNotice){
  const key='srca-cookie-notice-v1';
  const details=document.querySelector('#cookies');
  let acknowledged=false;
  try{acknowledged=localStorage.getItem(key)==='seen';}catch{/* Storage may be unavailable in private browsing. */}
  cookieNotice.hidden=acknowledged || (Boolean(details) && location.hash==='#cookies');
  cookieNotice.querySelector('button').addEventListener('click',()=>{
    cookieNotice.hidden=true;
    try{localStorage.setItem(key,'seen');}catch{/* The notice still closes for this page. */}
  });
  cookieNotice.querySelector('a').addEventListener('click',()=>{cookieNotice.hidden=true;});
}
