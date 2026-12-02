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
const pageSize=25;
function pageNumber(value) {
  return typeof value==='string' && /^[1-9]\d{0,5}$/.test(value)?Number(value):1;
}
function listUrl(path,filters,change={}) {
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries({...filters,...change})){
    if(value && !(key==='page' && Number(value)===1)) params.set(key,value);
  }
  return params.size?path+'?'+params:path;
}
function activityTitle(event) {
  const subjects={inquiry:'inquiry',field_entry:'field report',entry_conflict:'field conflict',
    university_call:'university project',university_application:'university application',
    milestone_report:'milestone report',page_version:'page version',photo:'photo',story:'story'};
  const actions={update:'Updated',sync:'Synced',publish:'Published',review:'Reviewed',resolve:'Resolved',create:'Created',draft:'Drafted',withdraw:'Withdrew',export:'Exported'};
  const phrases={'password login':'Signed in',login:'Signed in','create staff account':'Created a teammate sign-in',
    consent:'Updated photo permissions','record funding':'Recorded a disbursement','prepare donor update':'Prepared a donor update'};
  return phrases[event.action] || [actions[event.action]||pretty(event.action),subjects[event.table_name]||event.table_name.replaceAll('_',' ')].join(' ');
}
module.exports = {pageSize,pageNumber,listUrl,activityTitle,areas, groups, day, time, titles, tones, pageText, pretty};
