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

document.querySelectorAll('.donor-review').forEach(form => {
  const preview = form.querySelector('.donor-preview');
  const fields = form.elements;
  const title = preview.querySelector('[data-donor-title]');
  const initialTitle = title.textContent;
  const province = preview.querySelector('[data-donor-province]');
  const originalProvince = province.textContent;
  function updatePreview() {
    const business = fields.business?.selectedOptions[0];
    const matched = business?.value ? business : null;
    const defaultProvince = preview.dataset.projectProvince || matched?.dataset.province || preview.dataset.programProvince;
    province.textContent = fields.province ? fields.province.value || defaultProvince : originalProvince;
    title.textContent = matched && preview.dataset.businessTitle === 'true' ? matched.textContent : initialTitle;
    const kind = fields.feeClass ? (fields.feeClass.value === 'School fee' ? 'school payment' : 'education purchase') : preview.dataset.kind.replaceAll('_',' ');
    preview.querySelector('[data-donor-summary]').textContent = fields.summary.value.trim() || kind;
    form.querySelector('button[value="approved"]').textContent = fields.publish.checked ? 'Approve and publish' : 'Approve report';
  }
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  updatePreview();
});

const teamForm=document.querySelector('[data-team-form]');
if(teamForm){
  function updateTeamForm(){
    const field=teamForm.elements.role.value==='field';
    const options=teamForm.querySelector('[data-field-options]');
    options.hidden=!field;
    for(const control of options.querySelectorAll('input,select'))control.disabled=!field;
    teamForm.querySelector('[data-team-submit]').textContent=field?'Add field officer':'Email invitation';
  }
  teamForm.elements.role.addEventListener('change',updateTeamForm);
  updateTeamForm();
}
