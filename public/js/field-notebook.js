import { openNotebook, sendVisit } from './field-storage.js?v=8';
import { photoControls } from './field-photos.js?v=7';

const $ = (selector) => document.querySelector(selector);
const form = $('#entry'),
  fields = form.elements,
  lock = $('#device-lock');
const visitButtons = [...document.querySelectorAll('[data-kind]')];
const tabs = [...document.querySelectorAll('[data-view]')];
const panels = { home: $('#home'), lock, entry: form, queue: $('#queue'), history: $('#sent') };
const en = (node) => (node.dataset.english ??= node.textContent);
const preference = localStorage.getItem('srca-field-language') || navigator.language.split('-')[0];
let language = preference === 'pis' ? 'pis' : 'en';
const t = (english, pijin) => (language === 'pis' ? pijin : english);
function translate(root = document) {
  root.querySelectorAll('[data-pijin]').forEach((node) => {
    node.textContent = t(en(node), node.dataset.pijin);
  });
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    use = document.createElementNS(ns, 'use');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}
const practiceMode = document.body.hasAttribute('data-practice');
let practiceOffline = false;
const connected = () => navigator.onLine && !practiceOffline;
let ctx,
  notebook,
  unlocked = false,
  authenticated = false,
  officeReachable = true,
  syncing = false,
  syncAgain = false;
let view = 'home',
  pending = { view: 'home' },
  kind = '',
  geo = {},
  dirty = false,
  session = 0;
let queueRows = [],
  sentRows = [],
  historyState = 'loading',
  historyRequest = 0;
const notice = $('#connection');
function error(message, input) {
  $('#entry-error').textContent = message;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'entry-error');
    input.focus();
  }
}
const photos = photoControls(form, t, translate, icon, error);
function kindLabel(value) {
  return (
    visitButtons.find((button) => button.dataset.kind === value)?.querySelector('[data-pijin]').textContent ||
    t('Visit', 'Visit')
  );
}
let lockStep='passcode', switching=false;
function lockText() {
  const remembered=!switching && ctx?.staff.email;
  const emailStep=lockStep==='email', replace=lockStep==='replace-pin';
  $('#lock-title').textContent=emailStep?t('Check your email','Sekem imel'):
    replace?t('Update your passcode','Changem paswod'):t('Unlock notebook','Openem buk');
  $('#lock-hint').textContent=emailStep?t('Enter the six-digit code we sent.','Raetem sikis namba long imel.'):
    replace?t('Choose four digits to open your notebook from now on.','Susim foa namba fo openem buk blong iu.'):
    remembered?ctx.staff.name:t('Use your field email and device passcode.','Iusim imel an paswod blong fon.');
  $('#lock-address').hidden=Boolean(remembered)||lockStep!=='passcode';
  lock.elements.email.disabled=$('#lock-address').hidden;
  $('#lock-switch').hidden=!remembered||lockStep!=='passcode'||!connected();
  $('#lock-pin').hidden=lock.elements.pin.disabled=lockStep!=='passcode';
  $('#lock-replacement').hidden=lock.elements.replacement.disabled=!replace;
  lock.elements.replacement.required=replace;
  $('#lock-code').hidden=$('#lock-resend').hidden=!emailStep;
  lock.elements.code.disabled=!emailStep;
  lock.elements.code.required=emailStep;
  $('#lock-submit').textContent=emailStep?t('Verify code','Sekem kod'):
    replace?t('Continue','Gohed'):t('Unlock','Openem');
}
function remember(context){
  ctx=context;
  localStorage.setItem('srca-field-context',JSON.stringify(ctx));
}
async function authPost(path,data){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(data)});
  if(!response.ok){
    const result=await response.json().catch(()=>({}));
    throw Error(result.error || (response.status===429?'Too many attempts. Please wait and try again.':'Sign-in is unavailable. Try again when connected.'));
  }
  return response.json();
}
function renderNetwork() {
  const online = connected() && officeReachable,
    badge = $('#network');
  badge.classList.toggle('off', !online);
  badge.firstElementChild.replaceWith(icon(online ? 'online' : 'offline'));
  badge.lastElementChild.textContent = online ? t('Online', 'Online') : t('Offline', 'Oflaen');
  if (practiceMode)
    $('#practice-network').textContent = practiceOffline
      ? t('Go online', 'Go online')
      : t('Try offline', 'Traem oflaen');
  $('#sync').disabled = !connected() || !unlocked || syncing || !queueRows.length;
}
function visitRow(value, title, detail) {
  const row = document.createElement('li'),
    tile = document.createElement('span'),
    copy = document.createElement('div');
  const heading = document.createElement('strong'),
    description = document.createElement('small');
  tile.className = 'visit-icon ' + value;
  tile.append(icon(value));
  heading.textContent = title;
  description.textContent = detail;
  copy.append(heading, description);
  row.append(tile, copy);
  return row;
}
function renderQueue() {
  const count = queueRows.length;
  const info = !unlocked
    ? t('Save visits here, even offline.', 'Sevem olketa visit long fon, nomata no gat internet.')
    : count
      ? count + t(' waiting. Open notebook to finish sending.', ' weit. Openem buk fo sendem finis.')
      : t('No visits waiting to send.', 'No gat visit wea i weit fo send.');
  $('#phone-info').textContent = info;
  const badge = $('[data-view=queue] [data-badge]');
  badge.hidden = !unlocked || !count;
  badge.textContent = count;
  $('#queue-status').textContent = syncing
    ? t('Sending…', 'Sendem nao…')
    : count
      ? info
      : t('No visits waiting.', 'No gat visit wea i weit.');
  $('#local-list').replaceChildren(
    ...queueRows.map((row) =>
      visitRow(
        row.kind,
        kindLabel(row.kind),
        [
          row.day,
          row.village,
          row.syncIssue ||
            (row.conflict ? t('Office review', 'Ofis bae lukim') : t('Saved on phone', 'Sev long fon'))
        ]
          .filter(Boolean)
          .join(' · ')
      )
    )
  );
  renderNetwork();
}
async function refreshQueue() {
  queuedVisits = await notebook.rows();
  queueRows = queuedVisits
    .map(({ kind, day, village, conflict, syncIssue }) => ({ kind, day, village, conflict, syncIssue }))
    .sort((a, b) => b.day.localeCompare(a.day));
  renderQueue();
}
function renderHistory() {
  const statuses = {
    pending: t('Awaiting review', 'Weit fo ofis'),
    approved: t('Approved', 'Ofis i apruvim'),
    rejected: t('Returned', 'Ofis sendem bak'),
    returned: t('Returned', 'Ofis sendem bak')
  };
  $('#history').replaceChildren(
    ...sentRows.map((row) => {
      const entryKind = baseKind(row.entry_type);
      const listItem = visitRow(
        entryKind,
        row.target || kindLabel(entryKind),
        [
          row.day,
          row.family_name,
          row.village,
          row.missing_details?.length
            ? t('Needs details', 'Samting i sot')
            : row.filed
              ? t('Filed', 'Ofis i sevem')
              : statuses[row.review_status],
          row.review_note
        ]
          .filter(Boolean)
          .join(' · ')
      );
      if (row.review_status === 'rejected' || row.missing_details?.length) {
        const fix = document.createElement('button');
        fix.type = 'button';
        fix.className = 'outline';
        fix.textContent = t('Fix and resend', 'Fiksim an sendem moa');
        fix.onclick = () => startVisit(entryKind, row);
        listItem.append(fix);
      }
      return listItem;
    })
  );
  $('#history-status').textContent =
    historyState === 'failed'
      ? t('Connect to see sent visits.', 'Konek fo lukim olketa visit wea send finis.')
      : historyState === 'loading'
        ? t('Loading…', 'Weit smol…')
        : sentRows.length
          ? ''
          : t('No sent visits yet.', 'No visit i send yet.');
}
async function loadSentVisits() {
  const response = await fetch('/api/field/history', { headers: { Accept: 'application/json' } });
  if (!response.ok) throw Error();
  return response.json();
}
async function fetchHistory() {
  const request = ++historyRequest;
  historyState = 'loading';
  renderHistory();
  try {
    if (!connected()) throw Error();
    const rows = practiceMode ? notebook.history() : await loadSentVisits();
    if (request !== historyRequest) return;
    sentRows = rows;
    historyState = 'ready';
    officeReachable = true;
  } catch (err) {
    if (request !== historyRequest) return;
    if (err instanceof TypeError) officeReachable = false;
    historyState = 'failed';
  }
  renderNetwork();
  renderHistory();
}
async function sync() {
  if (!unlocked || !connected()) return;
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  renderQueue();
  try {
    let received = false;
    do {
      syncAgain = false;
      for (const row of await notebook.rows()) {
        if (!connected()) break;
        if (practiceMode) {
          notebook.send(row);
          received = true;
        } else {
          try {
            if (await sendVisit(row, notebook)) received = true;
          } catch (err) {
            if (!err.recordIssue) throw err;
            await notebook.save({ ...row, syncIssue: err.message });
          }
        }
        officeReachable = true;
      }
    } while (syncAgain && connected());
    if (received) {
      notice.textContent = t('Received by office.', 'Ofis i kasem finis.');
      if (!practiceMode) {
        const updated = await fetch('/api/field/context');
        if (updated.ok) {
          const latest = await updated.json();
          if (latest.staff.id === ctx.staff.id) {
            ctx = latest;
            localStorage.setItem('srca-field-context', JSON.stringify(ctx));
          }
        }
      }
    }
    if (view === 'history') await fetchHistory();
  } catch (err) {
    if (err instanceof TypeError) officeReachable = false;
    if(!practiceMode && ['401','403'].includes(err.message))$('#reauth').hidden=false;
    notice.textContent = ['401', '403'].includes(err.message)
      ? t('Sign in again to send saved visits.', 'Saen in moa fo sendem olketa visit.')
      : t(
          'Visits are still on this phone. Try Sync now when connected.',
          'Olketa visit stap yet long fon. Konek an traem sendem moa.'
        );
  } finally {
    syncing = false;
    await refreshQueue();
  }
}
let correction = null;
let queuedVisits = [];
const actions = {
  installation: [
    ['water_visit', 'Choose activity', 'Susim waka'],
    ['installation', 'Installed a station', 'Putim niu stesen'],
    ['water_check', 'Checked', 'Sekem'],
    ['water_repair', 'Repaired', 'Fiksim'],
    ['water_update', 'Other update', 'Nara nius']
  ],
  visit: [
    ['visit', 'Other visit', 'Nara visit'],
    ['home_repair', 'Home repair', 'Fiksim haos']
  ]
};
const localDay = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
function baseKind(value) {
  if (value.startsWith('water_')) return 'installation';
  return value === 'home_repair' ? 'visit' : value;
}
function option(value, label) {
  return new Option(label, value);
}
function localProjects() {
  return [
    ...new Map(queuedVisits.filter((r) => r.newProject).map((r) => [r.newProject.id, r.newProject])).values()
  ];
}
function targets() {
  if (!ctx || !kind) return;
  const select = fields.target,
    previous = select.value,
    business = kind === 'business_metrics';
  const needs = ctx.pillars.find((p) => p.name === 'Basic Human Needs')?.id;
  select.replaceChildren(option('', t('Choose…', 'Susim…')));
  if (business) {
    for (const b of ctx.businesses) select.add(option('business:' + b.id, b.name));
    select.add(option('new', t('Business not listed', 'Bisnis no stap long list')));
  } else {
    for (const p of ctx.projects) {
      if (kind === 'installation' && p.pillar_id !== needs) continue;
      select.add(option('project:' + p.id, [p.name, p.village].filter(Boolean).join(' · ')));
    }
    for (const p of localProjects())
      if (!ctx.projects.some((v) => v.field_uuid === p.id))
        select.add(option('local:' + p.id, p.name + ' · ' + p.village));
    if (kind !== 'story') select.add(option('new', t('Add project', 'Adem projek')));
  }
  select.value = previous;
  if (select.selectedIndex < 0) select.value = '';
  $('#target-label').textContent = business ? t('Business', 'Bisnis') : t('Project', 'Projek');
  $('#new-name-label').textContent = business
    ? t('Business name', 'Nem blong bisnis')
    : t('Local project name', 'Nem blong projek');
  updateTarget();
}
function updateTarget() {
  $('#new-name').hidden = fields.target.value !== 'new';
  const priorProgram = fields.program.value;
  $('#program-field').hidden =
    kind !== 'story' ||
    fields.target.value.startsWith('project:') ||
    fields.target.value.startsWith('local:');
  fields.program.replaceChildren(
    option('', t('Choose program', 'Susim program')),
    ...ctx.pillars.map((p) => option(String(p.id), p.name))
  );
  fields.program.value = priorProgram;
  suggestProjects();
  const [type, key] = fields.target.value.split(':');
  const stations = new Set(
    (ctx.stations || [])
      .filter((s) => type === 'project' && String(s.project_id) === key)
      .map((s) => s.station)
  );
  for (const v of queuedVisits)
    if (
      v.station &&
      ((type === 'project' && String(v.project) === key) || (type === 'local' && v.newProject?.id === key))
    )
      stations.add(v.station);
  $('#station-options').replaceChildren(...[...stations].map((name) => new Option(name, name)));
  const selected =
    type === 'local'
      ? localProjects().find((p) => p.id === key)
      : ctx.projects.find((p) => String(p.id) === key);
  if (!fields.village.value && selected?.village && type !== 'business')
    fields.village.value = selected.village;
}
function suggestProjects() {
  const matches = $('#project-matches');
  matches.replaceChildren();
  const name = fields.newName.value.trim().toLowerCase();
  if (fields.target.value !== 'new' || kind === 'business_metrics' || name.length < 2) return;
  const options = [...fields.target.options]
    .filter(
      (o) =>
        (o.value.startsWith('project:') || o.value.startsWith('local:')) &&
        o.text.toLowerCase().includes(name)
    )
    .slice(0, 3);
  for (const match of options) {
    const use = document.createElement('button');
    use.type = 'button';
    use.className = 'quiet';
    use.textContent = t('Use ', 'Iusim ') + match.text;
    use.onclick = () => {
      fields.target.value = match.value;
      updateTarget();
    };
    matches.append(use);
  }
}
fields.newName.oninput = suggestProjects;
function previewMissing() {
  const hint = $('#missing-preview');
  const missing = [];
  if (kind === 'school_payment') {
    if (!fields.school.value.trim()) missing.push(t('school name', 'nem blong skul'));
    if (!fields.family.value.trim()) missing.push(t('family name', 'famili nem'));
  }
  hint.hidden = !missing.length;
  hint.textContent = missing.length
    ? t('You can send this now. Still needed: ', 'Iu save sendem nao. Samting i sot: ') + missing.join(', ')
    : '';
}
function schoolMatch() {
  const typed = fields.school.value,
    match =
      typed.trim() &&
      [...(ctx?.schools || []), ...queuedVisits.map((v) => v.school).filter(Boolean)].find(
        (s) => s.toLowerCase().startsWith(typed.toLowerCase()) && s.length > typed.length
      );
  const button = $('#school-match'),
    ghost = $('#school-ghost');
  ghost.replaceChildren();
  button.hidden = !match;
  if (!match) return;
  const prefix = document.createElement('span');
  prefix.className = 'typed';
  prefix.textContent = typed;
  ghost.append(prefix, match.slice(typed.length));
  button.textContent = t('Use ', 'Iusim ') + match;
  button.onclick = () => {
    fields.school.value = match;
    schoolMatch();
    previewMissing();
    fields.school.focus();
  };
}
fields.school.oninput = schoolMatch;
fields.school.onkeydown = (e) => {
  if (
    e.key === 'ArrowRight' &&
    fields.school.selectionEnd === fields.school.value.length &&
    !$('#school-match').hidden
  ) {
    e.preventDefault();
    $('#school-match').click();
  }
};
function entryLabels() {
  $('#kind-name').textContent = kindLabel(kind);
  $('#photo-heading').textContent =
    kind === 'school_payment'
      ? t('Photograph receipt', 'Tekem foto blong risit')
      : t('Photos', 'Olketa foto');
  form.classList.toggle('photo-story', kind === 'story');
  $('#visit-note span').textContent = kind === 'story'
    ? t('Description (optional)', 'Stori (sapos iu laek)')
    : t('Visit note', 'Stori o not blong visit');
  $('#school-fields').hidden = kind !== 'school_payment';
  $('#target-fields').hidden = ['school_payment', 'food_distribution'].includes(kind);
  $('#visit-note').hidden = kind === 'school_payment';
  $('#business-numbers').hidden = kind !== 'business_metrics';
  $('#date-details').hidden = kind === 'business_metrics';
  $('#story-sign').hidden = !fields.note.value.trim() || kind === 'school_payment';
  $('#action-field').hidden = !actions[kind];
  const event = fields.event.value;
  fields.event.replaceChildren(...(actions[kind] || []).map(([v, e, p]) => option(v, t(e, p))));
  if ([...fields.event.options].some((o) => o.value === event)) fields.event.value = event;
  $('#station-field').hidden = kind !== 'installation';
  $('#people-field span').textContent = kind === 'school_payment'
    ? t('Students covered by this payment (if known)', 'Haomas studen nao peimen ia kavarem (sapos iu save)')
    : t('People helped (if known)', 'Haomas pipol kasem help (sapos iu save)');
  $('#people-field').hidden = !(
    kind === 'school_payment' || kind === 'visit' ||
    (kind === 'installation' && fields.event.value === 'installation')
  );
  const photoBlock = $('#capture-photos');
  if (['school_payment', 'food_distribution', 'story'].includes(kind)) $('#school-fields').before(photoBlock);
  else $('#visit-note').after(photoBlock);
}
function startVisit(value, record = null) {
  if (dirty && !confirm(t('Discard this unfinished visit?', 'Tekemaot disfala visit wea iu no sevem yet?')))
    return;
  session++;
  form.reset();
  kind = value;
  correction = record;
  dirty = false;
  geo = {};
  fields.kind.value = value;
  fields.day.value = record?.day || localDay();
  fields.month.value = fields.day.value.slice(0, 7);
  $('#location').textContent = '';
  photos.reset();
  targets();
  entryLabels();
  error('');
  if (record) {
    for (const [name, key] of Object.entries({
      school: 'school_name',
      family: 'family_name',
      purchase: 'purchase_note',
      station: 'station',
      village: 'village',
      note: 'note',
      people: 'people_served',
      employees: 'employees',
      hours: 'hours_worked',
      revenue: 'monthly_revenue',
      cost: 'operating_cost'
    }))
      fields[name].value = record[key] ?? '';
    fields.target.value = record.business_id
      ? 'business:' + record.business_id
      : record.project_id
        ? 'project:' + record.project_id
        : record.business_hint
          ? 'new'
          : '';
    fields.newName.value = record.business_hint || '';
    fields.program.value = record.pillar_id || '';
    fields.event.value = record.entry_type;
    if (record.latitude != null)
      geo = { latitude: record.latitude, longitude: record.longitude, accuracy: record.gps_accuracy };
    updateTarget();
    entryLabels();
  }
  $('#correction-note').hidden = !record;
  $('#correction-note').textContent = record?.review_note || record?.missing_details?.join(', ') || '';
  $('#existing-evidence').textContent = record?.photo_count
    ? record.photo_count + t(' earlier photo(s) on file', ' foto i stap long ofis')
    : '';
  schoolMatch();
  previewMissing();
  $('#kind-icon').replaceChildren(icon(value));
  show('entry');
  if (!record && !practiceMode && navigator.permissions) {
    const current = session;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((p) => {
        if (p.state === 'granted' && current === session && view === 'entry' && !fields.village.value)
          $('#gps').click();
      })
      .catch(() => {});
  }
}
function show(next, focus = true) {
  view = next;
  for (const [id, panel] of Object.entries(panels)) panel.hidden = id !== next;
  const active = next === 'lock' ? pending.view : next;
  for (const tab of tabs) {
    if (tab.dataset.view === (active === 'entry' ? 'home' : active)) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  if (focus) {
    const heading = panels[next].querySelector('h2');
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }
}
function navigate(next, value) {
  notice.textContent = '';
  if (next === 'home') {
    pending = { view: 'home' };
    show('home');
    return;
  }
  if (!ctx || !notebook) {
    pending = {view:next,value};
    lockText();show('lock');return;
  }
  if (!unlocked) {
    pending = { view: next, value };
    lockText();
    show('lock');
    return;
  }
  if (next === 'entry') {
    startVisit(value);
    return;
  }
  show(next);
  if (next === 'history') fetchHistory();
  else refreshQueue().catch(storageError);
}
function storageError() {
  notice.textContent = t(
    'Phone storage is unavailable. Free some space and try again.',
    'Fon no save sevem. Mekem spes long fon an traem moa.'
  );
}
function localize() {
  document.documentElement.lang = language;
  translate();
  for (const button of document.querySelectorAll('[data-lang]'))
    button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  document.title = t('Field notebook', 'Buk blong filwok') + ' | Solomon Rise & Care';
  if (!practiceMode) lockText();
  renderQueue();
  renderHistory();
  photos.render();
  if (kind) {
    targets();
    entryLabels();
  }
}
for (const button of document.querySelectorAll('[data-lang]')) {
  button.onclick = () => {
    language = button.dataset.lang;
    localStorage.setItem('srca-field-language', language);
    localize();
  };
}
for (const button of visitButtons) button.onclick = () => navigate('entry', button.dataset.kind);
for (const button of tabs) button.onclick = () => navigate(button.dataset.view);
$('#open-queue').onclick = () => navigate('queue');
$('#lock-back').onclick = () => {
  lockStep='passcode';switching=false;lock.reset();$('#lock-error').textContent='';$('#lock-old').hidden=true;
  lockText();navigate('home');
};
$('#lock-now').onclick = () => location.reload();
$('#lock-switch').onclick=()=>{
  switching=true;lock.reset();$('#lock-old').hidden=true;$('#lock-error').textContent='';lockText();lock.elements.email.focus();
};
$('#lock-resend').onclick=async()=>{
  try{await authPost('/login/resend',{});$('#lock-error').textContent=t('New code sent.','Niu kod i go finis.');}
  catch(err){$('#lock-error').textContent=err.message;}
};
lock.onsubmit = async (event) => {
  event.preventDefault();
  let pin=lock.elements.pin.value;
  let previous=lock.elements.previous.value;
  $('#lock-submit').disabled=true;
  $('#lock-error').textContent='';
  try{
    let online=connected() && officeReachable;
    if(online){
      const address=switching||!ctx?.staff.email?lock.elements.email.value:ctx.staff.email;
      let result;
      try{
        if(lockStep==='email'){
          result=await authPost('/login/verify',{code:lock.elements.code.value});
        }else{
          const credentials={email:address,pin};
          if(lockStep==='replace-pin')credentials.replacement=lock.elements.replacement.value;
          result=await authPost('/login/field',credentials);
        }
      }catch(err){
        if(!(err instanceof TypeError) || lockStep!=='passcode' || switching)throw err;
        officeReachable=online=false;
      }
      if(result?.step==='replace-pin'){
        lockStep='replace-pin';lockText();lock.elements.replacement.focus();return;
      }
      if(result?.step==='email'){
        if(ctx?.staff.email===address)remember({...ctx,staff:{...ctx.staff,requireEmail:true,offlineUntil:0}});
        lockStep='email';lockText();lock.elements.code.focus();return;
      }
      if(online){
        if(lock.elements.replacement.value){
          previous=previous || pin;
          pin=lock.elements.replacement.value;
          lock.elements.pin.value=pin;
          lock.elements.replacement.value='';
          lockStep='passcode';lockText();
        }
        const response=await fetch('/api/field/context',{headers:{Accept:'application/json'}});
        if(!response.ok)throw Error('Sign in again to open the notebook.');
        const next=await response.json();
        if(next.staff.email.toLowerCase()!==address.toLowerCase())throw Error('Sign in again with your field email.');
        if(!notebook || next.staff.id!==ctx?.staff.id)notebook=await openNotebook(next.staff.id);
        remember(next);switching=false;lockStep='passcode';authenticated=true;lockText();
      }
    }
    if(!online){
      if(lockStep!=='passcode')throw Error(t('Reconnect to finish signing in.','Konek moa fo saen in.'));
      if(switching || !notebook?.exists())throw Error(t('Connect once to set up this phone.','Konek fastaem fo redim fon.'));
      if(ctx.staff.requireEmail!==false && !(ctx.staff.offlineUntil>Date.now()))
        throw Error(t('Connect to verify your email before opening this notebook.','Konek fo sekem imel fastaem.'));
    }
    await notebook.unlock(pin,{version:ctx.staff.pinVersion,online,previousPasscode:previous});
    unlocked=true;lock.reset();$('#lock-old').hidden=true;$('#lock-now').hidden=false;$('#field-permissions').hidden=!online;
    if(location.pathname==='/field/offline')history.replaceState(null,'','/field');
    enableVisits();await refreshQueue();navigate(pending.view,pending.value);sync().catch(storageError);
  }catch(err){
    if(err.needsPrevious){$('#lock-old').hidden=false;lock.elements.previous.focus();}
    $('#lock-error').textContent=err.name==='OperationError'?t('Check your device passcode.','Sekem paswod blong fon.'):err.message;
  }finally{$('#lock-submit').disabled=false;renderNetwork();}
};
fields.target.onchange = updateTarget;
fields.event.onchange = entryLabels;
form.addEventListener('input', (event) => {
  dirty = true;
  previewMissing();
  if (event.target === fields.note)
    $('#story-sign').hidden = !fields.note.value.trim() || kind === 'school_payment';
  error('');
  event.target.removeAttribute('aria-invalid');
  event.target.removeAttribute('aria-describedby');
});
$('#gps').onclick = () => {
  const current = session;
  const failed = () => {
    if (current === session)
      $('#location').textContent = t('GPS unavailable. Enter the village.', 'GPS no waka. Raetem vilij.');
  };
  if (!navigator.geolocation) {
    failed();
    return;
  }
  $('#location').textContent = t('Finding location…', 'Lukaotem ples…');
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (current !== session) return;
      geo = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy
      };
      dirty = true;
      $('#location').textContent = t('GPS saved', 'GPS sev finis') + ' · ±' + Math.round(geo.accuracy) + ' m';
      error('');
    },
    failed,
    { timeout: 12000, enableHighAccuracy: true }
  );
};
$('#prev').onclick = () => navigate('home');
form.onsubmit = async (event) => {
  event.preventDefault();
  const submit = form.querySelector('[type=submit]');
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const [type, key] = fields.target.value.split(':'),
      business = kind === 'business_metrics';
    const evidence = photos.collect(),
      actual = fields.event.value || kind;
    const row = {
      captureVersion: 2,
      clientId: correction?.client_uuid || crypto.randomUUID(),
      baseVersion: correction?.version || 0,
      mutationId: crypto.randomUUID(),
      staffId: ctx.staff.id,
      kind: actual,
      day: business ? (fields.month.value || localDay().slice(0, 7)) + '-01' : fields.day.value || localDay(),
      village: fields.village.value.trim(),
      note: fields.note.value.trim(),
      photos: evidence,
      ...geo
    };
    if (type === 'project') row.project = key;
    if (type === 'business') row.business = key;
    if (type === 'local') row.newProject = localProjects().find((p) => p.id === key);
    if (type === 'new' && fields.newName.value.trim()) {
      if (business) row.businessHint = fields.newName.value.trim();
      else
        row.newProject = { id: crypto.randomUUID(), name: fields.newName.value.trim(), village: row.village };
    }
    if (business)
      for (const n of ['employees', 'hours', 'revenue', 'cost']) {
        if (!fields[n].validity.valid)
          throw Error(t('Check the business figures.', 'Sekem olketa namba blong bisnis.'));
        row[n] = fields[n].value;
      }
    if (kind === 'school_payment')
      Object.assign(row, {
        school: fields.school.value.trim(),
        family: fields.family.value.trim(),
        purchase: fields.purchase.value.trim()
      });
    if (kind === 'installation') row.station = fields.station.value.trim();
    if (!$('#people-field').hidden) {
      if (!fields.people.validity.valid)
        throw Error(t('Check the number of people.', 'Sekem namba blong pipol.'));
      row.people = fields.people.value;
    }
    if (kind !== 'school_payment') row.storyConsent = photos.storyConsent();
    if (kind === 'story') {
      row.program =
        type === 'local'
          ? localProjects().find((p) => p.id === key)?.program ||
            ctx.pillars.find((p) => p.name === 'Basic Human Needs')?.id
          : fields.program.value;
      if (row.newProject) row.newProject.program = row.program;
    }
    await notebook.save(row);
    dirty = false;
    kind = '';
    correction = null;
    session++;
    form.reset();
    photos.reset();
    await refreshQueue();
    show('queue');
    notice.textContent = t('Saved on this phone.', 'Sev long disfala fon.');
    sync().catch(storageError);
  } catch (err) {
    error(err.message);
  } finally {
    submit.disabled = false;
  }
};
$('#sync').onclick = () => sync().catch(storageError);
window.addEventListener('online', () => {
  officeReachable = true;
  renderNetwork();
  sync().catch(storageError);
});
window.addEventListener('offline', () => {
  renderNetwork();
  if (view === 'history') {
    historyRequest++;
    historyState = 'failed';
    renderHistory();
  }
});
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});
localize();
function enableVisits() {
  $('#program-help').hidden = true;
  for (const button of visitButtons) button.disabled = false;
  $('#open-queue').disabled = false;
}
async function initialize() {
  if (practiceMode) {
    const { practiceNotebook } = await import('./field-practice.js');
    notebook = practiceNotebook();
    ctx = notebook.context;
    unlocked = true;
    $('#practice-network').onclick = () => {
      practiceOffline = !practiceOffline;
      renderQueue();
      if (view === 'history') fetchHistory();
      if (connected()) sync().catch(storageError);
    };
    enableVisits();
    return;
  }
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('/field/sw.js', { scope: '/field' }).catch(() => {
      notice.textContent = t(
        'Offline setup failed. Reopen while connected.',
        'Oflaen no redi. Konek an open moa.'
      );
    });
  const cached = localStorage.getItem('srca-field-context');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), cached ? 6000 : 30000);
  try {
    const response = await fetch('/api/field/context', {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if(response.status===409 && (await response.json()).setup){location.replace('/login/device');return;}
    if(response.status===401 || response.status===403){
      ctx=JSON.parse(cached || 'null');
    }else{
      if(!response.ok)throw Error();
      remember(await response.json());
      authenticated=true;
    }
  } catch {
    officeReachable=false;
    ctx=JSON.parse(cached || 'null');
  } finally {
    clearTimeout(timeout);
    renderNetwork();
  }
  if(ctx)notebook=await openNotebook(ctx.staff.id);
  if(!ctx || !authenticated || !notebook?.exists()){
    lockText();show('lock',false);
    return;
  }
  enableVisits();
}
initialize().catch(storageError);
