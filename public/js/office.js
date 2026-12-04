// Small helpers for the staff workspace pages.
// Opens and closes the sidebar menu on phones.
const menu = document.querySelector('.rail-toggle');
const rail = document.querySelector('.office-rail');
const small = window.matchMedia('(max-width: 960px)');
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
// If a link points to a collapsed section, open it automatically.
function revealTarget(hash) {
  const target=document.getElementById(hash.slice(1));
  if(!target)return;
  for(let details=target.closest('details'); details; details=details.parentElement?.closest('details')){
    details.open=true;
  }
}
window.addEventListener('hashchange',()=>revealTarget(location.hash));
document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>revealTarget(link.hash)));
revealTarget(location.hash);
// Keep the second date valid when the reporting period changes.
for (const form of document.querySelectorAll('[data-donor-period]')) {
  const {start, end} = form.elements;
  const button = form.querySelector('button');
  const label = button.textContent;
  function syncDates() { end.min = start.value; }
  start.addEventListener('input', syncDates);
  syncDates();
  form.addEventListener('submit', () => {
    form.setAttribute('aria-busy', 'true');
    button.disabled = true;
    button.textContent = 'Preparing update…';
  });
  window.addEventListener('pageshow', () => {
    form.removeAttribute('aria-busy');
    button.disabled = false;
    button.textContent = label;
  });
}
// The printed introduction mirrors the on-screen report.
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
const intro=document.querySelector('[data-print-source]');
const output=document.querySelector('[data-print-copy]');
if(intro && output) intro.addEventListener('input',()=>{output.textContent=intro.value;});
// On the "add a project or business" form, only show the fields for the type that's picked.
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

// Live donor preview on the field review form: as staff type the public summary, the preview card updates.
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
  form.addEventListener('submit', event => {
    const decision = event.submitter?.value;
    let check;
    if (decision === 'approved' && fields.feeClass) {
      check = [
        [fields.feeClass, 'Choose the purchase type shown on the receipt.'],
        [fields.amount, 'Enter the verified amount in SBD.'],
        [fields.reference, 'Enter the school payment reference.']
      ].find(([control]) => !control.value.trim());
    } else if (decision === 'rejected' && fields.province && !fields.note.value.trim()) {
      check = [fields.note, 'Tell the officer what to correct.'];
    }
    if (!check) return;
    event.preventDefault();
    const [control, message] = check;
    control.setCustomValidity(message);
    control.reportValidity();
    control.setCustomValidity('');
  });
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  updatePreview();
});

// Team access form: field officers get a passcode field, office staff get an email invitation instead.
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
