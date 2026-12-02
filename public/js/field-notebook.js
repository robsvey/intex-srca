import { openNotebook, sendVisit } from './field-storage.js';
import { photoControls } from './field-photos.js';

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
  step = 0,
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
function lockText() {
  const exists = notebook?.exists();
  $('#lock-title').textContent = exists
    ? t('Unlock notebook', 'Openem buk')
    : t('Protect this phone', 'Lukautem disfala fon');
  $('#lock-hint').textContent = exists
    ? t('Enter your device passphrase.', 'Raetem paswod blong disfala fon.')
    : t(
        'Choose 8 or more characters. Use the same passphrase to open saved visits.',
        'Susim paswod wea garem 8 leta o namba o moa. Iusim sem paswod fo openem olketa visit.'
      );
  lock.elements.pin.autocomplete = exists ? 'current-password' : 'new-password';
  $('#lock-submit').textContent = exists ? t('Unlock', 'Openem') : t('Set passphrase', 'Sevem paswod');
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
      ? count + t(' waiting to send', ' weit fo send')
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
          row.conflict ? t('Office review', 'Ofis bae lukim') : t('Saved on phone', 'Sev long fon')
        ]
          .filter(Boolean)
          .join(' · ')
      )
    )
  );
  renderNetwork();
}
async function refreshQueue() {
  queueRows = (await notebook.rows())
    .map(({ kind, day, village, conflict }) => ({ kind, day, village, conflict }))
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
    ...sentRows.map((row) =>
      visitRow(
        row.entry_type,
        kindLabel(row.entry_type),
        [row.day, statuses[row.review_status] || row.review_status, row.review_note]
          .filter(Boolean)
          .join(' · ')
      )
    )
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
    do {
      syncAgain = false;
      for (const row of await notebook.rows()) {
        if (!connected()) break;
        if (practiceMode) notebook.send(row);
        else await sendVisit(row, notebook);
        officeReachable = true;
      }
    } while (syncAgain && connected());
    if (view === 'history') await fetchHistory();
  } catch (err) {
    if (err instanceof TypeError) officeReachable = false;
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
function targets() {
  if (!ctx || !kind) return;
  const previous = fields.target.value;
  fields.target.replaceChildren(new Option(t('Choose…', 'Susim…'), ''));
  for (const [type, items, label] of [
    ['project', ctx.projects, t('Projects', 'Olketa projek')],
    ['business', ctx.businesses, t('Businesses', 'Olketa bisnis')]
  ]) {
    if (type === 'project' && kind === 'business_metrics') continue;
    const group = document.createElement('optgroup');
    group.label = label;
    for (const item of items) group.append(new Option(item.name, type + ':' + item.id));
    if (items.length) fields.target.append(group);
  }
  fields.target.value = previous;
  if (!fields.target.value) fields.target.selectedIndex = fields.target.options.length === 2 ? 1 : 0;
  businessFields();
}
const moneyFields = ['employees', 'hours', 'revenue', 'cost', 'exchange'];
function businessFields() {
  const business = fields.target.value.startsWith('business:');
  $('#business-numbers').hidden = !business;
  for (const name of moneyFields) {
    fields[name].disabled = !business;
    fields[name].required = kind === 'business_metrics' && name !== 'exchange';
  }
  if (kind === 'business_metrics') $('#business-numbers').open = true;
  fields.people.required = ['school_payment', 'food_distribution'].includes(kind);
}
function showStep(index, focus = true) {
  step = index;
  const sections = [...form.querySelectorAll('[data-step]')];
  sections.forEach((section, i) => (section.hidden = i !== step));
  form.querySelectorAll('.steps li').forEach((item, i) => {
    item.classList.toggle('done', i < step);
    if (i === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  $('#next').hidden = step === 2;
  form.querySelector('[type=submit]').hidden = step !== 2;
  if (focus) sections[step].querySelector('h3').focus();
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
function entryLabels() {
  $('#kind-name').textContent = kindLabel(kind);
  const headings = {
    school_payment: t('Add a receipt', 'Adem risit'),
    installation: t('Add a water photo', 'Adem foto blong wata')
  };
  $('#photo-heading').textContent = headings[kind] || t('Add photos', 'Adem foto');
  $('#people-label').textContent =
    kind === 'school_payment'
      ? t('Children helped', 'Pikinini wea kasem help')
      : fields.people.required
        ? t('People helped', 'Pipol wea kasem help')
        : t('People helped (optional)', 'Pipol wea kasem help (sapos iu laek)');
}
function startVisit(value) {
  if (
    kind !== value &&
    dirty &&
    !confirm(t('Discard this unfinished visit?', 'Tekemaot disfala visit wea iu no sevem yet?'))
  )
    return;
  if (kind !== value) {
    session++;
    form.reset();
    kind = value;
    step = 0;
    dirty = false;
    geo = {};
    $('#location').textContent = '';
    $('#business-numbers').open = false;
    fields.kind.value = value;
    fields.use.value = value === 'school_payment' ? 'paper' : 'internal';
    const now = new Date();
    fields.day.value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    targets();
    photos.reset();
    error('');
    form.querySelectorAll('[aria-invalid]').forEach((input) => {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    });
    $('#kind-icon').className = 'mini-icon ' + kind;
    $('#kind-icon').replaceChildren(icon(kind));
  }
  entryLabels();
  show('entry');
  showStep(step);
}
function navigate(next, value) {
  notice.textContent = '';
  if (next === 'home') {
    pending = { view: 'home' };
    show('home');
    return;
  }
  if (!ctx || !notebook) {
    notice.textContent = t(
      'Connect and sign in to set up this phone.',
      'Konek an saen in fo redim disfala fon.'
    );
    return;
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
$('#lock-back').onclick = () => navigate('home');
$('#lock-now').onclick = () => location.reload();
lock.onsubmit = async (event) => {
  event.preventDefault();
  $('#lock-submit').disabled = true;
  try {
    await notebook.unlock(lock.elements.pin.value);
    unlocked = true;
    lock.reset();
    $('#lock-now').hidden = false;
    await refreshQueue();
    navigate(pending.view, pending.value);
    sync().catch(storageError);
  } catch {
    notice.textContent = t(
      'Could not unlock. Check the device passphrase.',
      'Buk no open. Sekem paswod blong fon.'
    );
    lock.elements.pin.focus();
  } finally {
    $('#lock-submit').disabled = false;
  }
};
fields.target.onchange = businessFields;
form.addEventListener('input', (event) => {
  dirty = true;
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
function validate(index) {
  const section = form.querySelector('[data-step="' + index + '"]');
  for (const input of section.querySelectorAll('input,select,textarea')) {
    if (!input.willValidate || input.validity.valid) continue;
    if (input.closest('details')) input.closest('details').open = true;
    error(
      input === fields.target
        ? t('Choose a project or business.', 'Susim projek o bisnis.')
        : input === fields.day
          ? t('Choose a date.', 'Susim deit.')
          : t('Enter a valid number.', 'Raetem stret namba.'),
      input
    );
    return false;
  }
  if (index === 0 && !fields.village.value.trim() && geo.latitude === undefined) {
    error(t('Enter the village or use GPS.', 'Raetem vilij o iusim GPS.'), fields.village);
    return false;
  }
  return true;
}
$('#prev').onclick = () => {
  error('');
  if (step === 0) navigate('home');
  else showStep(step - 1);
};
$('#next').onclick = () => {
  if (validate(step)) {
    error('');
    showStep(step + 1);
  }
};
form.onsubmit = async (event) => {
  event.preventDefault();
  if (step !== 2) {
    $('#next').click();
    return;
  }
  const submit = form.querySelector('[type=submit]');
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const evidence = photos.collect(),
      [type, id] = fields.target.value.split(':');
    const pillar =
      type === 'business'
        ? ctx.pillars.find((p) => p.name === 'Job Creation')?.id
        : ctx.projects.find((p) => String(p.id) === id)?.pillar_id;
    const row = {
      clientId: crypto.randomUUID(),
      mutationId: crypto.randomUUID(),
      staffId: ctx.staff.id,
      pillar,
      [type]: id,
      kind,
      day: fields.day.value,
      village: fields.village.value.trim(),
      note: fields.note.value.trim(),
      people: fields.people.value,
      photos: evidence,
      ...geo
    };
    for (const name of moneyFields) if (!fields[name].disabled) row[name] = fields[name].value;
    await notebook.save(row);
    dirty = false;
    kind = '';
    session++;
    form.reset();
    photos.reset();
    await refreshQueue();
    show('queue');
    notice.textContent = t('Visit saved on this phone.', 'Visit i sev long disfala fon.');
    sync().catch(storageError);
  } catch (err) {
    error(
      err instanceof DOMException
        ? t('Could not save. Check free space on this phone.', 'No save sevem. Sekem spes long fon.')
        : err.message
    );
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
  const hasTargets = ctx.projects.length + ctx.businesses.length > 0;
  $('#program-help').hidden = hasTargets;
  for (const button of visitButtons)
    button.disabled = !hasTargets || (button.dataset.kind === 'business_metrics' && !ctx.businesses.length);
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
    if (response.status === 401 || response.status === 403) {
      localStorage.removeItem('srca-field-context');
      location.replace('/login?next=/field');
      return;
    }
    if (!response.ok) throw Error();
    ctx = await response.json();
    authenticated = true;
    localStorage.setItem('srca-field-context', JSON.stringify(ctx));
  } catch {
    officeReachable = false;
    ctx = JSON.parse(cached || 'null');
  } finally {
    clearTimeout(timeout);
    renderNetwork();
  }
  if (!ctx) {
    notice.textContent = t(
      'Connect and sign in once to use this phone offline.',
      'Konek an saen in fastaem fo iusim fon oflaen.'
    );
    return;
  }
  notebook = await openNotebook(ctx.staff.id);
  if (!notebook.exists() && !authenticated) {
    notebook = null;
    notice.textContent = t('Connect once to protect this phone.', 'Konek fastaem fo lukautem disfala fon.');
    return;
  }
  enableVisits();
}
initialize().catch(storageError);
