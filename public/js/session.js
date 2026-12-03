document.querySelectorAll('form[data-logout]').forEach(form=>{
  form.addEventListener('submit',()=>{
    localStorage.removeItem('srca-field-context');
  });
});

const pulldown=document.querySelector('.pulldown');
if(pulldown){
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&pulldown.open){pulldown.open=false;pulldown.querySelector('summary').focus();}});
  document.addEventListener('click',event=>{if(pulldown.open&&!pulldown.contains(event.target))pulldown.open=false;});
}
