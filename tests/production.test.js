const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const bcrypt=require('bcryptjs');
const sharp=require('sharp');
const OTP=require('otpauth');
const db=require('../db/db');
const app=require('../index');
let server,base,admin,field,viewer,photo,jpeg,signature;
const password=crypto.randomBytes(32).toString('hex');
function request(path,{method='GET',cookie,form,body}={}){
  const headers={Origin:base};
  if(cookie)headers.Cookie=cookie;
  if(form){headers['Content-Type']='application/x-www-form-urlencoded';body=new URLSearchParams(form);}
  else if(body){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  return fetch(base+path,{method,headers,body,redirect:'manual'});
}
async function account(role){
  const address=role+'@sr-ca.example';
  const hash=await bcrypt.hash(password,4);
  const {rows:[staff]}=await db.query('INSERT INTO staff(role_id,first_name,last_name,email,password_hash) SELECT role_id,$1::varchar,$2,$3,$4 FROM staff_role WHERE role_name=$1::varchar RETURNING staff_id',[role,'Tester',address,hash]);
  const start=await request('/login',{method:'POST',form:{email:address,password,next:'/admin'}});
  const pending=start.headers.get('set-cookie').split(';')[0];
  const secret=(await start.text()).match(/<code class="secret">([A-Z2-7]+)<\/code>/)[1];
  const totp=new OTP.TOTP({secret});
  const auth=await request('/login/verify',{method:'POST',cookie:pending,form:{code:totp.generate()}});
  assert.equal(auth.status,303);
  return {id:staff.staff_id,cookie:auth.headers.get('set-cookie').split(';')[0]};
}
before(async()=>{
  assert.equal(process.env.DB_NAME,'srca_test');
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  base='http://127.0.0.1:'+server.address().port;
  admin=await account('admin');field=await account('field');viewer=await account('viewer');
  const pixels=sharp({create:{width:30,height:30,channels:3,background:'green'}});
  jpeg='data:image/jpeg;base64,'+(await pixels.clone().jpeg().toBuffer()).toString('base64');
  signature='data:image/png;base64,'+(await pixels.clone().png().toBuffer()).toString('base64');
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));await db.end();});
test('public pages render, classroom field data stays private, sensitive routes are protected',async()=>{
  for(const path of ['/','/work','/work/education','/work/water','/work/jobs','/about','/impact','/accountability','/businesses','/get-involved','/contact','/university','/privacy','/brand','/field/offline','/health']){
    const response=await request(path);assert.equal(response.status,200,path);assert.doesNotMatch(await response.text(),/Starter page|team review build/i);
  }
  for(const path of ['/impact','/accountability']){
    const html=await (await request(path)).text();
    assert.match(html,/id="founders-report"/);
    assert.match(html,/href="\/reports\/november-2026-program-results.pdf"/);
    assert.doesNotMatch(html,/haven’t published any field reports|name="province"|data-print|data-stop/);
  }
  const accountability=await (await request('/accountability')).text();
  assert.match(accountability,/CT 134 of 2026/);
  assert.match(accountability,/srca-company-profile.pdf/);
  for(const file of ['srca-company-profile','november-2026-program-results']){
    const pdf=await request('/reports/'+file+'.pdf');
    assert.equal(pdf.status,200);
    assert.match(pdf.headers.get('content-type'),/application\/pdf/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
  }
  for(const path of ['/admin','/field'])assert.equal((await request(path)).status,302);
  assert.equal((await request('/db-check')).status,404);
  assert.equal((await request('/admin',{cookie:field.cookie})).status,403);
  for(const path of ['/admin','/admin/crm','/admin/field','/admin/content','/admin/consent','/admin/university','/admin/operations','/admin/annotations']){
    assert.equal((await request(path,{cookie:admin.cookie})).status,200,path);
  }
  assert.equal((await request('/admin/export/crm',{cookie:viewer.cookie})).status,403);
});
test('team review accepts a valid staff password and re-enabling MFA closes password-only access',async()=>{
  const previous=process.env.STAFF_MFA_REQUIRED;
  try{
    process.env.STAFF_MFA_REQUIRED='false';
    const signIn=(role,pw,next)=>request('/login',{method:'POST',form:{email:role+'@sr-ca.example',password:pw,next}});
    assert.equal((await signIn('admin','incorrect','/admin')).status,401);
    const officer=await signIn('field',password,'/admin');
    assert.equal(officer.headers.get('location'),'/field');
    const staff=await signIn('admin',password,'/admin/annotations');
    assert.equal(staff.status,303);assert.equal(staff.headers.get('location'),'/admin/annotations');
    const cookie=staff.headers.get('set-cookie').split(';')[0];
    assert.equal((await request('/admin/annotations',{cookie})).status,200);
    process.env.STAFF_MFA_REQUIRED='true';
    assert.equal((await request('/admin/annotations',{cookie})).status,302);
  }finally{if(previous===undefined)delete process.env.STAFF_MFA_REQUIRED;else process.env.STAFF_MFA_REQUIRED=previous;}
});
test('administrators can issue individual review logins and field officers can annotate the notebook',async()=>{
  const path='/admin/operations/team-access';
  const form={first:'Team',last:'Review',email:'reviewer@srca.example',role:'field'};
  assert.equal((await request(path,{method:'POST',cookie:viewer.cookie,form})).status,403);
  assert.equal((await request(path,{method:'POST',cookie:admin.cookie,form:{...form,role:'admin'}})).status,400);
  const created=await request(path,{method:'POST',cookie:admin.cookie,form});
  assert.equal(created.status,200);assert.match(created.headers.get('cache-control'),/no-store/);
  const issued=(await created.text()).match(/class="secret">([^<]+)/)[1];
  const {rows:[u]}=await db.query('SELECT password_hash FROM staff WHERE email=$1',[form.email]);
  assert.ok(await bcrypt.compare(issued,u.password_hash));
  assert.equal((await request(path,{method:'POST',cookie:admin.cookie,form})).status,409);
  const note={path:'/field',element:'Queue',note:'Show when the last sync finished.'};
  assert.equal((await request('/admin/annotations',{method:'POST',cookie:field.cookie,form:note})).status,303);
  assert.equal((await request('/admin/annotations',{method:'POST',cookie:field.cookie,form:{...note,path:'/admin'}})).status,403);
  assert.equal((await request('/admin/annotations',{cookie:field.cookie})).status,403);
});
test('triage keeps private messages local and gives uncertain cases to staff',async()=>{
  const {signals,reviewSuggestion}=require('../lib/assistant');
  const data=signals({inquiry_type:'Donor',pillars:[],support:['Funding'],message:'Can the school contact private.person@example.test about tuition?'});
  assert.doesNotMatch(JSON.stringify(data),/private.person|example.test|tuition/);
  const guess=await reviewSuggestion(data);
  assert.equal(guess.source,'rules');assert.equal(guess.model.pillar,'Education');
  const ambiguous=await reviewSuggestion({...data,topics:['education','water']});
  assert.deepEqual(ambiguous,{source:'manual',model:null});
});
test('updated locations attribute a business and a station to their most recent public province',()=>{
  const {metrics,provinceResults}=require('../lib/records');
  const newer={province:'Western',day:'2026-12-01'},older={province:'Malaita',day:'2026-11-01'};
  const station={kind:'installation',capture_version:2,project_id:8,station_key:'tank'};
  const business={kind:'business_metrics',business_id:3};
  const rows=[{...newer,...station},{...newer,...business,employees:0},{...older,...station},{...older,...business,employees:5}];
  assert.deepEqual(metrics(rows),[0,1,0]);
  assert.deepEqual(provinceResults(rows).map(p=>[p.name,p.count,p.totals]),[
    ['Malaita',2,[null,null,null]],['Western',2,[null,1,0]]
  ]);
});
test('inquiries deduplicate on retry and generate human-editable CRM work',async()=>{
  const {rows:[pillar]}=await db.query('SELECT pillar_id FROM pillar LIMIT 1');
  const {rows:[support]}=await db.query("SELECT support_type_id FROM support_type WHERE support_type_name='Funding'");
  const form={first:'QA',last:'Donor',email:'qc@example.net',country:'Solomon Islands',type:'Donor',giving:'Prefer to discuss',
    message:'Interested in school fee support',pillar:pillar.pillar_id,support:support.support_type_id,consent:'yes',requestId:crypto.randomUUID()};
  const {rows:[student]}=await db.query("SELECT support_type_id FROM support_type WHERE support_type_name='Student project'");
  assert.equal((await request('/inquiries',{method:'POST',form:{...form,support:student.support_type_id}})).status,400);
  for(let i=0;i<2;i++)assert.equal((await request('/inquiries',{method:'POST',form})).status,303);
  const result=await db.query('SELECT inquiry_id FROM inquiry WHERE client_uuid=$1',[form.requestId]);assert.equal(result.rowCount,1);
  const id=result.rows[0].inquiry_id;
  const contactLink='href="/admin/crm/'+id+'"';
  assert.ok((await (await request('/admin/crm?q=QC%40example.net&type=Donor',{cookie:admin.cookie})).text()).includes(contactLink));
  assert.ok(!(await (await request('/admin/crm?q=QC%40example.net&type=University',{cookie:admin.cookie})).text()).includes(contactLink));
  const detail=await request('/admin/crm/'+id,{cookie:admin.cookie});
  assert.equal(detail.status,200);
  assert.match(await detail.text(),/Giving range \(USD\)<\/dt><dd>Prefer to discuss/);
  const inQueue=async queue=>(await (await request('/admin/crm?q=qc%40example.net&queue='+queue,{cookie:admin.cookie})).text()).includes(contactLink);
  await db.query("UPDATE inquiry SET owner_staff_id=$2,submitted_at=now()-interval '20 days' WHERE inquiry_id=$1",[id,admin.id]);
  assert.equal(await inQueue('mine'),true);
  assert.equal(await inQueue('unassigned'),false);
  assert.equal(await inQueue('due'),true);
  await db.query("UPDATE inquiry SET owner_staff_id=NULL,pipeline_stage='Closed' WHERE inquiry_id=$1",[id]);
  assert.equal(await inQueue('mine'),false);
  assert.equal(await inQueue('unassigned'),true);
  assert.equal(await inQueue('due'),false);
  assert.equal((await request('/admin/crm/'+id,{method:'POST',cookie:admin.cookie,form:{action:'note',note:'Follow up next week'}})).status,303);
  assert.match(await (await request('/admin/crm/'+id,{cookie:admin.cookie})).text(),/Follow up next week/);
});
test('paging a filtered inbox keeps its filters and shows different records',async()=>{
  const {rows:[contact]}=await db.query('SELECT contact_id FROM contact LIMIT 1');
  await db.query(`INSERT INTO inquiry(contact_id,owner_staff_id,inquiry_type,message,consent_to_contact,source_page)
    SELECT $1,$2,'Other','Pagination fixture',true,'/contact' FROM generate_series(1,27)`,[contact.contact_id,viewer.id]);
  const list='/admin/crm?type=Other&queue=mine';
  const first=await (await request(list,{cookie:viewer.cookie})).text();
  const second=await (await request(list+'&page=2',{cookie:viewer.cookie})).text();
  const contacts=body=>Array.from(body.matchAll(/class="contact-cell" href="([^"]+)"/g),match=>match[1]);
  assert.equal(contacts(first).length,25);
  assert.equal(contacts(second).length,2);
  assert.equal(new Set([...contacts(first),...contacts(second)]).size,27);
  assert.match(first,/rel="next" href="\/admin\/crm\?type=Other&amp;queue=mine&amp;page=2"/);
});
test('ten visits with photos survive replay and publish only with separate reviews',async()=>{
  const {rows:[p]}=await db.query('SELECT project_id,pillar_id FROM project LIMIT 1');
  for(let i=0;i<10;i++){
    const data={clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),staffId:field.id,kind:i===0?'story':'visit',day:'2026-12-01',village:'Testing locality',
      project:p.project_id,pillar:p.pillar_id,note:'Internal integration test',photos:[{id:crypto.randomUUID(),data:jpeg,kind:'public',signed:true,storyPermission:i===0,signature,people:[{name:'Test person',minor:true,guardian:'Test guardian'}]}]};
    for(let n=0;n<2;n++){const r=await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:data});assert.equal(r.status,200,await r.text());}
  }
  const counted=await db.query('SELECT count(*)::int n FROM photo p JOIN field_entry f USING(field_entry_id) WHERE recorded_by=$1',[field.id]);assert.equal(counted.rows[0].n,10);
  const {rows:[record]}=await db.query('SELECT f.field_entry_id id,f.version,p.photo_id FROM field_entry f JOIN photo p USING(field_entry_id) WHERE f.recorded_by=$1 AND f.entry_type=$2 LIMIT 1',[field.id,'story']);photo=record.photo_id;
  const {rows:[story]}=await db.query('SELECT story_id FROM story WHERE field_entry_id=$1',[record.id]);
  const storyPath='/admin/stories/'+story.story_id;
  const decisionForm='action="/admin/field/'+record.id+'"';
  const selected=await request('/admin/field?entry='+record.id,{cookie:admin.cookie});
  assert.match(await selected.text(),new RegExp('id="report-'+record.id+'" open'));
  const fieldQueue=async queue=>(await request('/admin/field?queue='+queue,{cookie:admin.cookie})).text();
  assert.ok((await fieldQueue('pending')).includes(decisionForm));
  assert.ok(!(await fieldQueue('public')).includes(decisionForm));
  const storyForm={action:'publish',title:'Approved story headline',body:'Public story copy.'};
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:storyForm})).status,409);
  assert.equal((await request('/media/'+photo)).status,404);
  assert.equal((await request('/admin/field/'+record.id,{method:'POST',cookie:admin.cookie,form:{status:'approved',version:record.version,publish:'yes',summary:'Verified public visit'}})).status,303);
  assert.equal((await request('/media/'+photo)).status,404);
  assert.ok((await fieldQueue('public')).includes(decisionForm));
  assert.ok(!(await fieldQueue('pending')).includes(decisionForm));
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'verify'}})).status,303);
  assert.equal((await request('/media/'+photo)).status,200);
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:storyForm})).status,303);
  const publicPage=await (await request('/impact')).text();
  assert.match(publicPage,/Verified public visit/);assert.match(publicPage,/Approved story headline/);
  const draft=await request('/admin/operations/donor-update',{method:'POST',cookie:admin.cookie,form:{start:'2026-12-01',end:'2026-12-31'}});
  assert.equal(draft.status,200);assert.match(await draft.text(),new RegExp('/impact#entry-'+record.id));
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'withdraw'}})).status,303);
  assert.doesNotMatch(await (await request('/impact')).text(),/Approved story headline/);
  assert.equal((await request('/admin/media/'+photo,{cookie:admin.cookie})).status,404);
  assert.equal((await request('/media/'+photo)).status,404);
});
test('CMS publication and staff annotations persist across sessions',async()=>{
  assert.equal((await request('/admin/content',{method:'POST',cookie:admin.cookie,form:{slug:'about',title:'A new headline',body:'Approved editorial copy.'}})).status,303);
  const {rows:[draft]}=await db.query('SELECT page_version_id id FROM page_version ORDER BY page_version_id DESC LIMIT 1');
  assert.doesNotMatch(await (await request('/about')).text(),/A new headline/);
  assert.equal((await request('/admin/content/'+draft.id+'/publish',{method:'POST',cookie:admin.cookie,form:{}})).status,303);
  assert.match(await (await request('/about')).text(),/A new headline/);
  assert.equal((await request('/admin/annotations',{method:'POST',cookie:admin.cookie,form:{path:'/about',element:'Headline',note:'Adjust line break'}})).status,303);
  assert.match(await (await request('/admin/annotations',{cookie:viewer.cookie})).text(),/Adjust line break/);
});
test('page editor previews structured content privately, preserves revisions, and detects stale editors',async()=>{
  const path='/admin/content/water';
  const baseOf=html=>html.match(/name="base" value="([0-9-]+)"/)[1];
  const read=async(url,cookie)=> (await request(url,{cookie})).text();
  const initial=await read(path,admin.cookie);
  assert.match(initial,/Water at home/);
  const initialBase=baseOf(initial);
  const form={slug:'water',title:'Water in the village',heroPhoto:'malaita',body:'A local update.',sectionEditor:'1',heading:'Project notes',sectionBody:'A safe water supply.',photo:'rainwater',link:'/impact',linkText:'Impact map',base:initialBase};
  const post=(url,data,cookie=admin.cookie)=>request(url,{method:'POST',cookie,form:data});
  const preview=await post(path+'/preview',form);
  assert.equal(preview.status,200);
  assert.equal(preview.headers.get('x-srca-preview'),'page');
  const html=await preview.text();
  assert.match(html,/Project notes/);assert.match(html,/src="\/assets\/malaita-small.webp"/);
  assert.doesNotMatch(await read('/work/water'),/Project notes/);
  assert.equal((await post('/admin/content',form,viewer.cookie)).status,403);
  assert.equal((await request(path+'/preview',{cookie:field.cookie})).status,403);
  assert.equal((await post(path+'/preview',{...form,photo:'not-a-library-photo'})).status,400);
  assert.equal((await post(path+'/preview',{...form,link:'https:\/\/example.com'})).status,400);
  assert.equal((await post('/admin/content',form)).status,303);
  const saved=await read(path,admin.cookie);
  assert.match(saved,/Water in the village/);
  assert.equal((await post('/admin/content',{...form,title:'Stale copy',action:'publish'})).status,409);
  assert.doesNotMatch(await read('/work/water'),/Project notes|Stale copy/);
  assert.equal((await post('/admin/content',{...form,action:'publish',base:baseOf(saved)})).status,303);
  assert.match(await read('/work/water'),/Project notes/);
  assert.match(await read(path+'?version=original',admin.cookie),/Water at home/);
  assert.doesNotMatch(await read(path+'/preview?version=original',admin.cookie),/Project notes/);
  assert.equal((await request(path+'?version=99999999',{cookie:admin.cookie})).status,404);
});
test('conflicting business reports remain available for staff to resolve',async()=>{
  const {rows:[business]}=await db.query("SELECT business_id,pillar_id FROM business,pillar WHERE pillar_name='Job Creation' LIMIT 1");
  const data={staffId:field.id,kind:'business_metrics',day:'2028-04-01',business:business.business_id,pillar:business.pillar_id,village:'Test village',employees:4,hours:30,revenue:500,cost:600,exchange:.12,photos:[]};
  const first={...data,clientId:crypto.randomUUID(),mutationId:crypto.randomUUID()};
  const second={...data,revenue:540,clientId:crypto.randomUUID(),mutationId:crypto.randomUUID()};
  assert.equal((await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:first})).status,200);
  const conflict=await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:second});assert.equal(conflict.status,409);
  const {conflictId}=await conflict.json();
  assert.equal((await request('/admin/conflicts/'+conflictId,{method:'POST',cookie:admin.cookie,form:{choice:'field'}})).status,303);
  const state=await request('/api/field/mutations/'+second.mutationId,{cookie:field.cookie});assert.equal((await state.json()).status,'resolved');
});
test('university milestone access is private and records a disbursement only once',async()=>{
  const {rows:[i]}=await db.query('SELECT inquiry_id FROM inquiry ORDER BY inquiry_id LIMIT 1');
  const {rows:[c]}=await db.query("INSERT INTO university_call(title,body,open) VALUES('Test call','Test brief',true) RETURNING id");
  const {rows:[a]}=await db.query('INSERT INTO university_application(call_id,inquiry_id) VALUES($1,$2) RETURNING id',[c.id,i.inquiry_id]);
  const decision=await request('/admin/university/'+a.id,{method:'POST',cookie:admin.cookie,form:{decision:'Approved',score:85}});
  const token=(await decision.text()).match(/href="(\/milestone\/[\w-]+)"/)[1];assert.ok(token);
  assert.equal((await request(token,{method:'POST',form:{title:'Site visit',body:'Synthetic milestone report'}})).status,200);
  const {rows:[r]}=await db.query('SELECT id FROM milestone_report WHERE application_id=$1',[a.id]);
  assert.equal((await request('/admin/milestones/'+r.id,{method:'POST',cookie:admin.cookie,form:{status:'Accepted'}})).status,303);
  const path='/admin/milestones/'+r.id+'/funding',form={amount:45,reference:'Test ledger reference'};
  assert.equal((await request(path,{method:'POST',cookie:admin.cookie,form})).status,303);
  assert.equal((await request(path,{method:'POST',cookie:admin.cookie,form})).status,409);
});

test('field capture files routine work, links offline sites and gates distinct public results',async()=>{
  const create=(kind,extra={})=>({captureVersion:2,staffId:field.id,kind,day:'2026-12-02',clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),village:'Practice village',photos:[],...extra});
  const send=body=>request('/api/field/sync',{method:'POST',cookie:field.cookie,body});
  const row=async v=>(await db.query('SELECT * FROM field_entry WHERE client_uuid=$1',[v.clientId])).rows[0];
  async function review(v,form){
    const entry=await row(v);
    return request('/admin/field/'+entry.field_entry_id,{method:'POST',cookie:admin.cookie,form:{version:entry.version,status:'approved',publish:'yes',...form}});
  }
  const metrics=async()=>{const r=require('../lib/records');return r.metrics(await r.published());};
  const initial=await metrics();
  const site={id:crypto.randomUUID(),name:'Synthetic local site',village:'Synthetic village'};
  const install=create('installation',{newProject:site});
  const repair=create('water_repair',{newProject:site,note:'Replaced tap'});
  for(const v of [install,repair,install])assert.equal((await send(v)).status,200);
  assert.equal((await row(install)).project_id,(await row(repair)).project_id);
  assert.equal((await row(repair)).filed,true);
  assert.equal((await review(install,{province:'Malaita',summary:'Reviewed tank installation'})).status,303);
  const second=create('installation',{newProject:site});
  assert.equal((await send(second)).status,200);assert.equal((await review(second,{province:'Malaita'})).status,303);
  assert.equal((await metrics())[1],initial[1]+1);
  const receipt=create('school_payment',{school:'Sample Primary',purchase:'Private purchase note',photos:[{id:crypto.randomUUID(),kind:'paper',data:jpeg}]});
  assert.equal((await send(receipt)).status,200);
  const first=await row(receipt);
  const history=await request('/api/field/history',{cookie:field.cookie});assert.equal(history.status,200);assert.ok((await history.json()).some(v=>v.client_uuid===receipt.clientId));
  assert.deepEqual(first.missing_details,['Family name']);
  assert.equal((await review(receipt)).status,400);
  assert.equal((await review(receipt,{status:'rejected',note:'Add the family name'})).status,303);
  const fixed={...receipt,family:'Private example family',baseVersion:(await row(receipt)).version,mutationId:crypto.randomUUID(),photos:[]};
  assert.equal((await send(fixed)).status,200);assert.deepEqual((await row(receipt)).missing_details,[]);
  assert.equal((await row(receipt)).field_entry_id,first.field_entry_id);
  assert.equal((await review(receipt,{feeClass:'Uniform',amount:'100',reference:'S-1'})).status,303);
  assert.equal((await metrics())[0],initial[0]);
  assert.equal((await review(receipt,{feeClass:'School fee',amount:'100',reference:'S-1'})).status,303);
  assert.equal((await metrics())[0],initial[0]+1);
  const duplicate=create('school_payment',{...receipt,clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),family:'Example',photos:[{id:crypto.randomUUID(),kind:'paper',data:jpeg}]});
  assert.equal((await send(duplicate)).status,200);
  assert.equal((await review(duplicate,{feeClass:'School fee',amount:'100',reference:'s-1'})).status,409);
  const options=await (await request('/api/field/context',{cookie:field.cookie})).json();assert.ok(options.schools.includes('Sample Primary'));
  const publicResult=await (await request('/impact')).text();
  assert.doesNotMatch(publicResult,/Private purchase note|Private example family|Synthetic local site|Sample Primary/);
  const filtered=await (await request('/impact?province=Malaita')).text();
  assert.match(filtered,/Malaita field reports/);
  assert.match(filtered,/2 published reports/);
  assert.match(filtered,/<dt>Water installations<\/dt><dd>1<\/dd>/);
  assert.match(filtered,/Reviewed tank installation/);
  assert.doesNotMatch(filtered,/Verified public visit/);
  const unfiltered=await (await request('/impact?province=Unknown')).text();
  assert.match(unfiltered,/Verified public visit/);
  assert.match(await (await request('/accountability')).text(),/data-print/);
  const {rows:[paper]}=await db.query('SELECT photo_id FROM photo WHERE field_entry_id=$1',[first.field_entry_id]);
  assert.equal((await request('/admin/consent/'+paper.photo_id,{method:'POST',cookie:admin.cookie,form:{action:'withdraw'}})).status,400);
  assert.equal((await request('/media/'+paper.photo_id)).status,404);
  const another=create('water_check',{newProject:{...site,id:crypto.randomUUID()},note:'Running'});
  await send(another);
  const ids=[(await row(another)).project_id,(await row(install)).project_id].sort((a,b)=>a-b);
  assert.equal((await request('/admin/field-projects/reconcile',{method:'POST',cookie:admin.cookie,form:{first:ids[0],second:ids[1],choice:'merge'}})).status,303);
  assert.equal((await row(another)).project_id,(await row(install)).project_id);
  const food=create('food_distribution',{note:'Supplies delivered'});assert.equal((await send(food)).status,200);assert.equal((await row(food)).filed,true);assert.equal((await row(food)).public_verified,false);
});

test('signed stories and monthly alternatives retain their own evidence',async()=>{
  const send=(kind,extra)=>request('/api/field/sync',{cookie:field.cookie,method:'POST',body:{captureVersion:2,clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),staffId:field.id,village:'Test place',day:'2026-12-01',photos:[],kind,...extra}});
  const permission={storyText:'Synthetic text-only story',signed:true,signature,people:[{name:'Adult test',signature}],consentDay:'2026-12-02'};
  assert.equal((await send('story',{storyConsent:permission,note:'Synthetic text-only story'})).status,200);
  const {rows:[story]}=await db.query("SELECT story_id,signature FROM story WHERE body='Synthetic text-only story'");
  assert.ok(story.signature);assert.equal((await db.query('SELECT 1 FROM story_consent WHERE story_id=$1',[story.story_id])).rowCount,1);
  const {rows:[biz]}=await db.query('SELECT business_id FROM business LIMIT 1');
  const fields={business:biz.business_id,employees:2,hours:17,revenue:199,day:'2031-01-01'};
  assert.equal((await send('business_metrics',fields)).status,200);
  const response=await send('business_metrics',{...fields,revenue:206,photos:[{kind:'internal',id:crypto.randomUUID(),data:jpeg}]});
  assert.equal(response.status,409);
  const conflict=(await response.json()).conflictId;
  const {rows:[alt]}=await db.query('SELECT alternative_id FROM entry_conflict WHERE conflict_id=$1',[conflict]);
  assert.equal((await db.query('SELECT 1 FROM photo WHERE field_entry_id=$1',[alt.alternative_id])).rowCount,1);
  assert.equal((await request('/admin/conflicts/'+conflict,{method:'POST',cookie:admin.cookie,form:{choice:'field'}})).status,303);
  const {rows:[selected]}=await db.query('SELECT superseded,monthly_revenue FROM field_entry WHERE field_entry_id=$1',[alt.alternative_id]);
  assert.equal(selected.superseded,false);assert.equal(Number(selected.monthly_revenue),206);
});

test('home video follows page revisions and compact print downloads resolve',async()=>{
  const page='/admin/content/home';
  const form={slug:'home',title:'Local home',body:'Local introduction',videoUrl:'https://youtu.be/abcdefghijk'};
  const post=(path,values)=>request(path,{cookie:admin.cookie,method:'POST',form:values});
  const home=async()=>(await request('/')).text();
  assert.equal((await post(page+'/preview',{...form,videoUrl:'https://example.org/video'})).status,400);
  const draft=await post(page+'/preview',form);
  assert.match(await draft.text(),/data-video-player="https:\/\/www.youtube-nocookie.com\/embed\/abcdefghijk"/);
  assert.equal((await post('/admin/content',form)).status,303);
  assert.doesNotMatch(await home(),/data-video-player/);
  assert.equal((await post('/admin/content',{...form,action:'publish'})).status,303);
  assert.match(await home(),/data-video-player/);
  assert.equal((await post('/admin/content',{slug:'home',title:'Older editor',body:'Existing client',action:'publish'})).status,303);
  assert.match(await home(),/data-video-player/);
  assert.equal((await post('/admin/content',{...form,action:'publish',videoUrl:''})).status,303);
  assert.doesNotMatch(await home(),/data-video-player/);
  const brand=await (await request('/brand')).text();
  for(const variant of ['color','black','white']){
    const path='/assets/srca-logo-icon-'+variant+'-print.pdf';
    assert.ok(brand.includes(path));
    assert.equal((await request(path)).headers.get('content-type'),'application/pdf');
  }
});

test('routine CRM profile edits preserve identity, consent and concurrent corrections',async()=>{
  const {rows:[contact]}=await db.query('SELECT c.*,i.inquiry_id FROM contact c JOIN inquiry i USING(contact_id) ORDER BY i.inquiry_id LIMIT 1');
  const path='/admin/crm/'+contact.inquiry_id;
  const html=await (await request(path,{cookie:admin.cookie})).text();
  const form={action:'profile',first:'Updated',last:'Contact',phone:'12345',country:'Solomon Islands',
    organization:'Local partner',role:'Liaison',state:'',contactVersion:html.match(/name="contactVersion" value="(\d+)"/)[1]};
  const save=cookie=>request(path,{method:'POST',cookie,form});
  assert.equal((await save(viewer.cookie)).status,403);
  assert.equal((await save(admin.cookie)).status,303);
  assert.equal((await save(admin.cookie)).status,409);
  const {rows:[saved]}=await db.query('SELECT * FROM contact WHERE contact_id=$1',[contact.contact_id]);
  assert.equal(saved.phone,'12345');
  assert.equal(saved.email,contact.email);
  assert.equal(saved.newsletter_opt_in,contact.newsletter_opt_in);
});

test('a private photo-only field story is complete and can stay private',async()=>{
  const {rows:[project]}=await db.query('SELECT project_id FROM project ORDER BY project_id LIMIT 1');
  const clientId=crypto.randomUUID();
  const response=await request('/api/field/sync',{cookie:field.cookie,method:'POST',body:{
    captureVersion:2,clientId,mutationId:crypto.randomUUID(),staffId:field.id,kind:'story',
    project:project.project_id,day:'2026-12-03',village:'Practice place',photos:[{kind:'internal',id:crypto.randomUUID(),data:jpeg}]
  }});
  assert.equal(response.status,200);
  const {rows:[entry]}=await db.query('SELECT missing_details,public_verified FROM field_entry WHERE client_uuid=$1',[clientId]);
  assert.deepEqual(entry.missing_details,[]);
  assert.equal(entry.public_verified,false);
});
