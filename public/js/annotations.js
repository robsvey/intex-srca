const launchNote=document.querySelector('#mark-page'), noteDialog=document.querySelector('#note-dialog');
launchNote.addEventListener('click',()=>{
  launchNote.textContent='Select an area to annotate';
  function pick(event){
    event.preventDefault();event.stopImmediatePropagation();
    const target=event.target.closest('button,a,label,h1,h2,h3,p,section,article,main')||event.target;
    noteDialog.querySelector('[name=path]').value=location.pathname;
    noteDialog.querySelector('[name=element]').value=(target.getAttribute('aria-label')||target.querySelector('h1,h2,h3')?.textContent||target.textContent||target.tagName).trim().slice(0,160);
    launchNote.textContent='Annotate this page';noteDialog.showModal();noteDialog.querySelector('textarea').focus();
  }
  setTimeout(()=>document.addEventListener('click',pick,{capture:true,once:true}),0);
});
noteDialog.querySelector('[data-cancel]').addEventListener('click',()=>noteDialog.close());
