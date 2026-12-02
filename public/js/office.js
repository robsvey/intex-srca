const menu = document.querySelector('.rail-toggle');
const rail = document.querySelector('.office-rail');
const small = window.matchMedia('(max-width: 800px)');
function setMenu(open) {
  menu.setAttribute('aria-expanded',String(open));
  rail.classList.toggle('menu-open',open);
}
if (menu) {
  rail.classList.add('has-toggle');
  menu.addEventListener('click',()=>setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  small.addEventListener('change',()=>setMenu(false));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && rail.classList.contains('menu-open')) {setMenu(false);menu.focus();}
  });
}
function revealAnchor() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open=true;
}
window.addEventListener('hashchange',revealAnchor);
document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{
  const target=document.getElementById(link.hash.slice(1));
  if(target instanceof HTMLDetailsElement) target.open=true;
}));
revealAnchor();
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
const intro=document.querySelector('[data-print-source]');
const output=document.querySelector('[data-print-copy]');
if(intro && output) intro.addEventListener('input',()=>{output.textContent=intro.value;});
const kind = document.querySelector('select[name="kind"]');
if (kind) {
  function showFields() {
    kind.form.querySelectorAll('[data-kind]').forEach(group=>{
      group.hidden=group.dataset.kind!==kind.value;
      group.querySelectorAll('input, select').forEach(input=>{
        input.disabled=group.hidden;
        input.required=!group.hidden;
      });
    });
  }
  kind.addEventListener('change',showFields);
  showFields();
}
