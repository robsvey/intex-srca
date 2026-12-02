const areas = {
  overview: 'Overview', crm: 'Inquiries', field: 'Field review', consent: 'Consent',
  content: 'Site content', university: 'University', annotations: 'Annotations', operations: 'Operations'
};
const groups = [
  ['Daily work', ['overview', 'crm', 'field', 'consent']],
  ['Programs', ['content', 'university']],
  ['Team', ['annotations', 'operations']]
];
const zone = 'Pacific/Guadalcanal';
const day = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:zone});
const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', timeZone:zone});
const titles = {admin:'Administrator', editor:'Editor', viewer:'Office viewer'};
const tones = {
  'no conflicts':'green', approved:'green', published:'green', verified:'green', resolved:'green', connected:'green', enabled:'green', accepted:'green',
  pending:'amber', paused:'amber', 'needs review':'amber', 'changes requested':'amber', new:'blue', open:'blue',
  rejected:'red', declined:'red', withdrawn:'red', overdue:'amber'
};
function pageText(version) {
  try {
    const parsed = JSON.parse(version.body);
    if (typeof parsed?.body === 'string') return parsed;
  } catch { /* Earlier page versions can contain plain text. */ }
  return {title:'', body:version.body};
}
function pretty(value) {
  const text = String(value || '').replaceAll('_',' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
module.exports = {areas, groups, day, time, titles, tones, pageText, pretty};
