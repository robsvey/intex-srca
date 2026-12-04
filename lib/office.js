// Shared settings for the staff workspace (admin side): tab names, date formats, status colors and paging.
// Area names in the workspace sidebar.
const areas = {
  overview: 'Overview', crm: 'Inquiries', field: 'Field review', consent: 'Consent',
  content: 'Site content', university: 'University', operations: 'Operations'
};
const groups = [
  ['Daily work', ['overview', 'crm', 'field', 'consent']],
  ['Programs', ['content', 'university']],
  ['Team', ['operations']]
];
// We show all dates and times in Solomon Islands time, since that's where the office is.
const zone = 'Pacific/Guadalcanal';
const day = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:zone});
const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', timeZone:zone});
const titles = {admin:'Administrator', editor:'Editor', viewer:'Office viewer'};
// Which color badge each status gets (green = done, amber = waiting, red = stopped).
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
// Lists in the workspace show 25 rows per page.
const pageSize=25;
function pageNumber(value) {
  return typeof value==='string' && /^[1-9]\d{0,5}$/.test(value)?Number(value):1;
}
// Builds the URL for list pages so search filters stay on when you go to the next page.
function listUrl(path,filters,change={}) {
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries({...filters,...change})){
    if(value && !(key==='page' && Number(value)===1)) params.set(key,value);
  }
  return params.size?path+'?'+params:path;
}
// Turns a row from audit_log into a readable sentence for the activity page, like "Published story".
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
