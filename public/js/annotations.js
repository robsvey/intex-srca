const launchNote=document.getElementById('mark-page');
const noteDialog=document.getElementById('note-dialog');
const noteForm=noteDialog.querySelector('form');
const pathInput=noteForm.elements.path;
pathInput.value=pathInput.value || location.pathname;

function openNote(label) {
  noteForm.elements.element.value=label.trim().slice(0,160);
  noteDialog.showModal();
  noteForm.elements.note.focus();
}
function endSelection() {
  launchNote.textContent='Annotate this page';
  document.removeEventListener('click',pick,true);
  document.removeEventListener('keydown',cancelPick);
}
function pick(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
  endSelection();
  const target=event.target.closest('button,a,label,summary,h1,h2,h3,p,section,article,main')||event.target;
  openNote(target.getAttribute('aria-label')||target.querySelector('h1,h2,h3')?.textContent||target.textContent||target.tagName);
}
function cancelPick(event) {
  if(event.key==='Escape') {endSelection();launchNote.focus();}
}
launchNote.addEventListener('click',event=>{
  if(event.detail===0) {
    endSelection();
    openNote(document.querySelector('main h1')?.textContent||document.title);
  }else{
    launchNote.textContent='Select an area to annotate';
    document.addEventListener('click',pick,true);
    document.addEventListener('keydown',cancelPick);
  }
});
noteDialog.querySelector('[data-cancel]').addEventListener('click',()=>noteDialog.close());
noteDialog.addEventListener('close',()=>launchNote.focus());
