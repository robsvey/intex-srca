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
  'no conflicts':'green', public:'green', approved:'green', published:'green', verified:'green', resolved:'green', connected:'green', enabled:'green', accepted:'green',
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
// Use the recorded action for the historical outcome. A record may have changed since then.
const subjects={inquiry:'inquiry',field_entry:'field report',entry_conflict:'field conflict',
  university_call:'university project',university_application:'university application',milestone_report:'milestone report',
  public_directory_item:'directory entry',page_version:'page version',photo:'photo',story:'story',staff:'teammate'};
function activityTitle(event) {
  const actions={update:'Updated',sync:'Synced',publish:'Published',review:'Reviewed',resolve:'Resolved',create:'Created',
    draft:'Drafted',withdraw:'Withdrew',export:'Exported',open:'Opened',close:'Closed',verify:'Verified permission for',
    approved:'Approved',declined:'Declined',pending:'Kept pending',accepted:'Accepted',returned:'Returned',
    'request changes':'Requested changes to','verify and publish':'Verified and published'};
  const phrases={'password login':'Signed in',login:'Signed in','email code login':'Signed in with email verification',
    'field sign in':'Signed in to the notebook','create staff account':'Created a teammate sign-in',
    consent:'Updated photo permissions','record funding':'Recorded a disbursement','approve release':'Approved funding release',
    'prepare donor update':'Prepared a donor update','approved public':'Approved and published field report',
    'approved private':'Approved field report for staff use','set pending':'Moved field report to pending',
    'use field copy':'Resolved conflict using the field copy','keep office copy':'Resolved conflict keeping the office copy',
    'schedule milestone':'Scheduled a milestone','field email policy':'Updated team field sign-in policy'};
  return phrases[event.action] || [actions[event.action]||pretty(event.action),subjects[event.table_name]||event.table_name.replaceAll('_',' ')].join(' ');
}
function activityLink(event,role) {
  const id=event.record_id;
  if(!id)return null;
  let href;
  switch(event.table_name){
    case 'field_entry': href='/admin/field?entry='+id; break;
    case 'entry_conflict': {
      const entry=event.action==='use field copy' && event.alternative_id ? event.alternative_id : event.conflict_report;
      if(entry)href='/admin/field?entry='+entry;
      break;
    }
    case 'photo': if(event.photo_report)href='/admin/field?entry='+event.photo_report+'#evidence-'+event.photo_report+'-'+id; break;
    case 'story': href=role==='viewer'?'/admin/permission/story/'+id:'/admin/editorial/story/'+id; break;
    case 'business': href=role==='viewer'?'/admin/content#business-'+id:'/admin/editorial/business/'+id; break;
    case 'project': href='/admin/content#project-'+id; break;
    case 'inquiry': href='/admin/crm/'+id; break;
    case 'contact': if(event.contact_inquiry)href='/admin/crm/'+event.contact_inquiry+'#contact-details'; break;
    case 'page_version': if(event.slug)href='/admin/content/'+encodeURIComponent(event.slug)+'?version='+id; break;
    case 'public_directory_item': href='/admin/directory#directory-'+id; break;
    case 'university_call': href='/admin/university#call-'+id; break;
    case 'university_application': href='/admin/university#application-'+id; break;
    case 'milestone_report': href='/admin/university#milestone-'+id; break;
    case 'staff':
      if(role==='admin' && event.team_record && event.action!=='field email policy')href='/admin/operations#teammate-'+id;
      break;
  }
  return href ? {href,label:pretty(subjects[event.table_name]||event.table_name)+' #'+id} : null;
}
module.exports = {pageSize,pageNumber,listUrl,activityTitle,activityLink,areas, groups, day, time, titles, tones, pageText, pretty};
