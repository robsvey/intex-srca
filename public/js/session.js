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
