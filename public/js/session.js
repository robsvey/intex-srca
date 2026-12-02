document.querySelectorAll('form[data-logout]').forEach(form=>{
  form.addEventListener('submit',()=>{
    localStorage.removeItem('srca-field-context');
  });
});
