const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const bcrypt=require('bcryptjs');
const sharp=require('sharp');
const mail=require('../lib/mail');
const originalSend=mail.send;
let lastCode;
const testPin='0563';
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
async function account(role,suffix=''){
  const address=role+suffix+'@sr-ca.example';
  const hash=await bcrypt.hash(password,4);
  const {rows:[staff]}=await db.query('INSERT INTO staff(role_id,first_name,last_name,email,password_hash,field_passcode_hash,passcode_version) SELECT role_id,$1::varchar,$2,$3,$4,$5,1 FROM staff_role WHERE role_name=$1::varchar RETURNING staff_id',[role,'Tester',address,hash,await bcrypt.hash(testPin,4)]);
  const start=await request('/login',{method:'POST',form:{email:address,password,next:'/admin'}});
  const pending=start.headers.get('set-cookie').split(';')[0];
  const auth=await request('/login/verify',{method:'POST',cookie:pending,form:{code:lastCode}});
  assert.equal(auth.status,303);
  return {id:staff.staff_id,cookie:auth.headers.get('set-cookie').split(';')[0]};
}
before(async()=>{
  assert.equal(process.env.DB_NAME,'srca_test');
  mail.send=async(_address,_subject,body)=>{lastCode=body.match(/\b\d{6}\b/)?.[0];};
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  base='http://127.0.0.1:'+server.address().port;
  admin=await account('admin');field=await account('field');viewer=await account('viewer');
  const pixels=sharp({create:{width:30,height:30,channels:3,background:'green'}});
  jpeg='data:image/jpeg;base64,'+(await pixels.clone().jpeg().toBuffer()).toString('base64');
  signature='data:image/png;base64,'+(await pixels.clone().png().toBuffer()).toString('base64');
});
after(async()=>{mail.send=originalSend;server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));await db.end();});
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
  for(const path of ['/admin','/admin/crm','/admin/field','/admin/content','/admin/consent','/admin/university','/admin/operations']){
    assert.equal((await request(path,{cookie:admin.cookie})).status,200,path);
  }
  assert.equal((await request('/admin/export/crm',{cookie:viewer.cookie})).status,403);
});
test('office password sign-in always asks for an email code and offers recovery',async()=>{
  assert.match(await (await request('/login')).text(),/Forgot password/);
  const start=await request('/login',{method:'POST',form:{email:'admin@sr-ca.example',password,next:'/admin'}});
  assert.match(await start.text(),/Email code/);
  assert.equal((await request('/admin',{cookie:start.headers.get('set-cookie').split(';')[0]})).status,302);
  assert.equal((await request('/login',{method:'POST',form:{email:'admin@sr-ca.example',password:'incorrect'}})).status,401);
  await db.query('DELETE FROM staff_email_challenge WHERE staff_id=$1',[admin.id]);
});
test('team access invites a viewer, consumes a link once, and recovers the password',async()=>{
  const path='/admin/operations/team-access', address='invitee@srca.example';
  const form={first:'Team',last:'Review',email:address,role:'viewer'};
  const post=(url,form,cookie)=>request(url,{method:'POST',form,cookie});
  assert.equal((await post(path,form,viewer.cookie)).status,403);
  assert.equal((await post(path,{...form,role:'admin'},admin.cookie)).status,400);
  assert.equal((await post(path,form,admin.cookie)).status,303);
  assert.equal((await post(path,form,admin.cookie)).status,409);
  const {rows:[u]}=await db.query('SELECT * FROM staff WHERE email=$1',[address]);
  assert.equal(u.invitation_pending,true);
  const {mailBody}=require('../lib/staff-access');
  const key=async(kind)=>{
    const {rows:[job]}=await db.query('SELECT * FROM mail_outbox WHERE recipient=$1 AND kind=$2 ORDER BY id DESC LIMIT 1',[address,'staff-'+kind]);
    assert.equal(job.body,'');
    return new URL((await mailBody(db,job)).split('\n').pop()).searchParams.get('key');
  };
  const old=await key('invite');
  const resend=path+'/'+u.staff_id+'/resend';
  assert.equal((await post(resend,{},admin.cookie)).status,429);
  await db.query("UPDATE staff_access_link SET issued_at=now()-interval '5 minutes' WHERE staff_id=$1",[u.staff_id]);
  assert.equal((await post(resend,{},admin.cookie)).status,303);
  assert.equal((await request('/login/invite?key='+old)).status,410);
  const invite=await key('invite');
  assert.equal((await request('/login/invite?key='+invite)).status,200);
  assert.equal((await post('/login/invite',{key:invite,password,pin:testPin})).status,200);
  assert.equal((await post('/login/invite',{key:invite,password,pin:testPin})).status,410);
  const f=await request('/login/field',{method:'POST',body:{email:address,pin:testPin}});
  assert.equal((await f.json()).step,'email');
  const verify=await request('/login/verify',{method:'POST',body:{code:lastCode},cookie:f.headers.get('set-cookie').split(';')[0]});
  const session=verify.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/api/field/context',{cookie:session})).status,200);
  assert.equal((await request('/admin/crm',{cookie:session})).status,403);
  const unknown=await post('/login/forgot',{email:'unknown@srca.example'});
  assert.equal(await unknown.text(),await (await post('/login/forgot',{email:address})).text());
  const reset=await key('reset');
  assert.equal((await post('/login/invite',{key:reset,password,pin:testPin})).status,410);
  const replacement='a different office passphrase';
  assert.equal((await post('/login/reset',{key:reset,password:replacement})).status,200);
  assert.equal((await post('/login/reset',{key:reset,password})).status,410);
  assert.equal((await request('/api/field/context',{cookie:session})).status,401);
  assert.equal((await post('/login',{email:address,password})).status,401);
  assert.match(await (await post('/login',{email:address,password:replacement})).text(),/Email code/);
  assert.equal((await request('/admin/annotations',{cookie:admin.cookie})).status,404);
});
test('field officers can use assigned or generated passcodes and follow the administrator email policy',async()=>{
  const path='/admin/operations/team-access';
  const post=(url,form,cookie=admin.cookie)=>request(url,{method:'POST',form,cookie});
  const address='assigned-officer@srca.example';
  const details={first:'Field',last:'Tester',role:'field',email:address,pin:testPin};
  for(const pin of ['123','12345','12345678','1a23'])
    assert.equal((await post(path,{...details,pin})).status,400);
  assert.equal((await post(path,details)).status,303);
  const generated=await post(path,{...details,email:'second-officer@srca.example',pin:''});
  assert.match(await generated.text(),/class="secret">[0-9]{4}</);
  const signin=()=>request('/login/field',{method:'POST',body:{email:address,pin:testPin}});
  let start=await signin();
  assert.equal((await start.json()).destination,'/field');
  const cookie=start.headers.get('set-cookie').split(';')[0];
  let ctx=await (await request('/api/field/context',{cookie})).json();
  assert.equal(ctx.staff.requireEmail,false);
  assert.equal((await request('/admin',{cookie})).status,403);
  const policy='/admin/operations/field-verification';
  assert.equal((await post(policy,{requireEmail:'on'},viewer.cookie)).status,403);
  assert.equal((await post(policy,{requireEmail:'on'})).status,303);
  assert.equal((await request('/api/field/context',{cookie})).status,401);
  start=await signin();
  assert.equal((await start.json()).step,'email');
  const passed=await request('/login/verify',{method:'POST',cookie:start.headers.get('set-cookie').split(';')[0],body:{code:lastCode}});
  const verified=passed.headers.get('set-cookie').split(';')[0];
  assert.equal((await passed.json()).destination,'/field');
  ctx=await (await request('/api/field/context',{cookie:verified})).json();
  assert.ok(ctx.staff.requireEmail && ctx.staff.offlineUntil>Date.now());
  assert.equal((await post(path+'/'+ctx.staff.id+'/field',{verification:'off',pin:'0370'})).status,303);
  assert.equal((await request('/api/field/context',{cookie:verified})).status,401);
  assert.equal((await signin()).status,401);
  const changed=await request('/login/field',{method:'POST',body:{email:address,pin:'0370'}});
  assert.equal((await changed.json()).destination,'/field');
  assert.equal((await post(policy,{})).status,303);
});
test('eight-digit field sign-in switches to four only after required email verification',async()=>{
  const email='legacy-pin@srca.example', old='84920173';
  const {rows:[user]}=await db.query(`INSERT INTO staff(role_id,first_name,last_name,email,password_hash,field_passcode_hash,passcode_version,field_email_override)
    SELECT role_id,'Legacy','Officer',$1,'!',$2,1,true FROM staff_role WHERE role_name='field' RETURNING staff_id`,[email,await bcrypt.hash(old,4)]);
  const login=(pin,extra={})=>request('/login/field',{method:'POST',body:{email,pin,...extra}});
  assert.equal((await (await login(old)).json()).step,'replace-pin');
  assert.equal((await login(old,{replacement:old})).status,400);
  const start=await login(old,{replacement:testPin});
  assert.equal((await start.json()).step,'email');
  assert.equal((await login(testPin)).status,401);
  const check=await request('/login/verify',{method:'POST',cookie:start.headers.get('set-cookie').split(';')[0],body:{code:lastCode}});
  assert.equal((await check.json()).destination,'/field');
  assert.equal((await login(old)).status,401);
  const row=(await db.query('SELECT passcode_version,field_passcode_hash FROM staff WHERE staff_id=$1',[user.staff_id])).rows[0];
  assert.equal(row.passcode_version,2);assert.ok(await bcrypt.compare(testPin,row.field_passcode_hash));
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
test('inquiry owners can work the office inbox and duplicate reply approvals preserve delivery history',async()=>{
  const {rows:[contact]}=await db.query('SELECT contact_id FROM contact LIMIT 1');
  const {rows:[item]}=await db.query(`INSERT INTO inquiry(contact_id,owner_staff_id,inquiry_type,message,consent_to_contact,source_page)
    VALUES($1,$2,'Donor','Local reply test',true,'/contact') RETURNING inquiry_id`,[contact.contact_id,field.id]);
  const path='/admin/crm/'+item.inquiry_id;
  const post=(form,route=path)=>request(route,{method:'POST',cookie:admin.cookie,form});
  const read=async()=> (await request(path,{cookie:admin.cookie})).text();
  const detail=await read();
  assert.match(detail,/Reassignment needed/);
  const owners=[...detail.matchAll(/<select name="owner">([\s\S]*?)<\/select>/g)];
  assert.equal(owners.length,2);
  for(const [,options] of owners){
    assert.ok(options.includes('admin Tester'));
    assert.doesNotMatch(options,/field Tester|viewer Tester/);
  }
  const update={action:'update',type:'Donor',stage:'New'};
  assert.equal((await post({...update,owner:field.id})).status,400);
  assert.equal((await post({type:'Donor',priority:'routine',owner:viewer.id},path+'/review-triage')).status,400);
  assert.equal((await post({...update,owner:admin.id})).status,303);
  assert.doesNotMatch(await read(),/Reassignment needed/);
  const wasEnabled=mail.enabled;
  mail.enabled=()=>true;
  try{
    const initial={action:'send',draft:'First approved reply'};
    assert.equal((await post(initial)).status,303);
    assert.match(await read(),/Reply queued for delivery/);
    assert.equal((await post(initial)).status,303);
    assert.match(await read(),/The initial reply is already queued/);
    assert.equal((await post({...initial,draft:'Later edits'})).status,303);
    assert.match(await read(),/Your edits were saved as a draft/);
    assert.equal((await post(initial)).status,303);
    assert.match(await read(),/The initial reply is already queued/);
    const {rows:jobs}=await db.query("SELECT id,body FROM mail_outbox WHERE inquiry_id=$1 AND kind='reply'",[item.inquiry_id]);
    assert.equal(jobs.length,1);
    assert.match(jobs[0].body,/First approved reply/);
    assert.doesNotMatch(jobs[0].body,/Later edits/);
    const {rows:[draft]}=await db.query('SELECT draft_reply,draft_approved_by FROM inquiry WHERE inquiry_id=$1',[item.inquiry_id]);
    assert.deepEqual(draft,{draft_reply:'Later edits',draft_approved_by:null});
    await db.query('UPDATE mail_outbox SET sent_at=now() WHERE id=$1',[jobs[0].id]);
    assert.equal((await post({...initial,draft:'Updated again'})).status,303);
    assert.match(await read(),/The initial reply has already been sent/);
  }finally{mail.enabled=wasEnabled;}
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
  const storyForm={version:'0',action:'publish',title:'Approved story headline',body:'Public story copy.'};
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:storyForm})).status,409);
  assert.equal((await request('/media/'+photo)).status,404);
  assert.equal((await request('/admin/field/'+record.id,{method:'POST',cookie:admin.cookie,form:{status:'approved',version:record.version,publish:'yes',summary:'Verified public visit'}})).status,303);
  const readApproved=async()=>(await db.query('SELECT client_uuid,version,note,review_status,public_verified FROM field_entry WHERE field_entry_id=$1',[record.id])).rows[0];
  const approved=await readApproved();
  for(const baseVersion of [approved.version,approved.version-1]){
    const retry=await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:{staffId:field.id,clientId:approved.client_uuid,
      mutationId:crypto.randomUUID(),baseVersion,kind:'story',day:'2026-12-01',village:'Test village',project:p.project_id,pillar:p.pillar_id,note:'A queued correction',photos:[]}});
    assert.equal(retry.status,409);
  }
  assert.deepEqual(await readApproved(),approved);
  assert.equal((await request('/media/'+photo)).status,404);
  assert.ok((await fieldQueue('public')).includes(decisionForm));
  assert.ok(!(await fieldQueue('pending')).includes(decisionForm));
  const register=await (await request('/admin/consent',{cookie:admin.cookie})).text();
  assert.match(register,/Verify and publish photo/);
  // An older form that expected verification to stay private cannot publish the image.
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'verify'}})).status,409);
  assert.equal((await request('/media/'+photo)).status,404);
  const publishPhoto=await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'verify-and-publish'}});
  assert.equal(publishPhoto.status,303);
  assert.equal(publishPhoto.headers.get('Location'),'/admin/field?entry='+record.id);
  assert.equal((await request('/media/'+photo)).status,200);
  const chosen='field-photo-'+photo;
  const photoForm={slug:'about',title:'About the association',body:'Public website introduction',fieldsEditor:'1','field.founders.photo-lindley-founders':chosen,action:'publish'};
  assert.equal((await request('/admin/content',{method:'POST',cookie:admin.cookie,form:photoForm})).status,303);
  assert.ok((await (await request('/about')).text()).includes('src="/media/'+photo+'"'));
  const evidenceUrl='/admin/field?entry='+record.id;
  const publicEvidence=await (await request(evidenceUrl,{cookie:viewer.cookie})).text();
  assert.match(publicEvidence,/Public on this report/);
  assert.match(publicEvidence,/Photo for public use/);
  const missingConsent=await (await request('/admin/consent?q=unknown-permission-fixture',{cookie:viewer.cookie})).text();
  assert.match(missingConsent,/No photo permissions match “unknown-permission-fixture”/);
  assert.match(missingConsent,/No story permissions match “unknown-permission-fixture”/);
  assert.doesNotMatch(missingConsent,/No photos submitted/);
  assert.match(missingConsent,/href="\/admin\/consent">Clear search/);
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:storyForm})).status,409);
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:{...storyForm,action:'draft'}})).status,303);
  const {rows:[revision]}=await db.query('SELECT id FROM editorial_revision WHERE story_id=$1 ORDER BY id DESC LIMIT 1',[story.story_id]);
  storyForm.version=revision.id;
  const {rows:[signer]}=await db.query('SELECT person_id FROM story_consent WHERE story_id=$1',[story.story_id]);
  const permissions='/field/story-permissions';
  const sign=(cookie,revisionId,extra={})=>request(permissions,{method:'POST',cookie,form:{revision:revisionId,person:signer.person_id,signature:'Test guardian',grant:'yes',...extra}});
  const other=await account('field','-second');
  assert.doesNotMatch(await (await request(permissions,{cookie:other.cookie})).text(),/Approved story headline/);
  assert.equal((await sign(other.cookie,revision.id)).status,409);
  assert.equal((await sign(field.cookie,revision.id,{person:signer.person_id+100000})).status,409);
  assert.equal((await sign(field.cookie,revision.id,{signature:'Wrong signer'})).status,400);
  assert.equal((await sign(field.cookie,revision.id,{grant:''})).status,400);
  storyForm.body='The revised story for this exact signature.';
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:{...storyForm,action:'draft'}})).status,303);
  assert.equal((await sign(field.cookie,revision.id)).status,409);
  const {rows:[latest]}=await db.query('SELECT id FROM editorial_revision WHERE story_id=$1 ORDER BY id DESC LIMIT 1',[story.story_id]);
  storyForm.version=latest.id;
  const notebook=await request(permissions,{cookie:field.cookie});assert.equal(notebook.status,200);
  assert.match(notebook.headers.get('cache-control'),/no-store/);
  const page=await notebook.text();
  assert.match(page,/class="field-bar"/);assert.match(page,/data-lang="pis"/);assert.match(page,/Guardian for/);
  assert.ok(page.includes(storyForm.body));assert.doesNotMatch(page,/Donate|Public story copy|cookie-notice/);
  assert.equal((await sign(field.cookie,latest.id)).status,303);
  assert.equal((await sign(field.cookie,latest.id)).status,409);
  const receipt=await (await request('/admin/editorial/story/'+story.story_id,{cookie:admin.cookie})).text();
  assert.match(receipt,/Signed by Test guardian/);assert.ok(receipt.includes(storyForm.body));
  assert.equal((await request(storyPath,{method:'POST',cookie:admin.cookie,form:storyForm})).status,303);
  const publicPage=await (await request('/impact')).text();
  assert.match(publicPage,/Verified public visit/);assert.match(publicPage,/Approved story headline/);assert.ok(publicPage.includes(storyForm.body));
  const draft=await request('/admin/operations/donor-update',{method:'POST',cookie:admin.cookie,form:{start:'2026-12-01',end:'2026-12-31'}});
  assert.equal(draft.status,200);
  const draftHtml=await draft.text();
  assert.ok(draftHtml.includes('href="/impact?report='+record.id+'#report-map"'));
  assert.ok(draftHtml.includes(storyForm.body));
  assert.match(await (await request('/impact?report='+record.id)).text(),/showing-report/);
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'withdraw'}})).status,303);
  assert.ok(!(await (await request('/about')).text()).includes('src="/media/'+photo+'"'));
  assert.equal((await request('/admin/content/about/preview',{method:'POST',cookie:admin.cookie,form:photoForm})).status,400);
  assert.doesNotMatch(await (await request('/impact')).text(),/Approved story headline/);
  assert.equal((await sign(field.cookie,latest.id)).status,409);
  const withdrawnEvidence=await (await request(evidenceUrl,{cookie:viewer.cookie})).text();
  assert.match(withdrawnEvidence,/Withdrawn \d{1,2} \w+ \d{4}/);
  assert.ok(!withdrawnEvidence.includes('href="/admin/media/'+photo+'"'));
  assert.equal((await request('/admin/media/'+photo,{cookie:admin.cookie})).status,404);
  const activity=await (await request('/admin/operations',{cookie:viewer.cookie})).text();
  assert.ok(activity.includes('Withdrew photo'));
  assert.ok(activity.includes('href="'+evidenceUrl+'#evidence-'+record.id+'-'+photo+'"'));
  assert.ok(activity.includes('Approved and published field report'));
  assert.ok(!activity.includes('href="/admin/operations#teammate-'));
  assert.ok(!activity.includes('href="/admin/editorial/story/'));
  assert.ok(activity.includes('href="/admin/permission/story/'+story.story_id+'"'));
  const signedPhotoPermission=await (await request('/admin/permission/photo/'+photo,{cookie:viewer.cookie})).text();
  assert.match(signedPhotoPermission,/Withdrawn \d{4}-\d{2}-\d{2}/);
  assert.equal((await request('/admin/media/'+photo,{cookie:admin.cookie})).status,404);
  assert.equal((await request('/media/'+photo)).status,404);
});
test('CMS publication persists across sessions',async()=>{
  assert.equal((await request('/admin/content',{method:'POST',cookie:admin.cookie,form:{slug:'about',title:'A new headline',body:'Approved editorial copy.'}})).status,303);
  const {rows:[draft]}=await db.query('SELECT page_version_id id FROM page_version ORDER BY page_version_id DESC LIMIT 1');
  assert.doesNotMatch(await (await request('/about')).text(),/A new headline/);
  assert.equal((await request('/admin/content/'+draft.id+'/publish',{method:'POST',cookie:admin.cookie,form:{}})).status,303);
  assert.match(await (await request('/about')).text(),/A new headline/);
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
  assert.equal((await post(path+'/preview',{...form,link:'https://example.com'})).status,200);
  assert.equal((await post(path+'/preview',{...form,link:'file:///private'})).status,400);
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
test('audit links distinguish historical reviews from decisions and protect team access',async()=>{
  const {rows:[f]}=await db.query('SELECT field_entry_id id FROM field_entry ORDER BY field_entry_id LIMIT 1');
  await db.query(`INSERT INTO audit_log(staff_id,action,table_name,record_id) VALUES
    ($1,'review','field_entry',$2),($1,'create staff account','staff',$3)`,[admin.id,f.id,field.id]);
  const read=async(role)=> (await request('/admin/operations',{cookie:role.cookie})).text();
  const adminLog=await read(admin),viewerLog=await read(viewer);
  for(const log of [adminLog,viewerLog]){
    assert.match(log,/Reviewed field report/);
    assert.ok(log.includes('href="/admin/field?entry='+f.id+'"'));
  }
  assert.ok(adminLog.includes('href="/admin/operations#teammate-'+field.id+'"'));
  assert.ok(adminLog.includes('id="teammate-'+field.id+'"'));
  assert.ok(!viewerLog.includes('href="/admin/operations#teammate-'+field.id+'"'));
});
test('university milestone access is private and records a disbursement only once',async()=>{
  const {rows:[i]}=await db.query('SELECT inquiry_id FROM inquiry ORDER BY inquiry_id LIMIT 1');
  const {rows:[c]}=await db.query("INSERT INTO university_call(title,body,open) VALUES('Test call','Test brief',true) RETURNING id");
  const {rows:[a]}=await db.query('INSERT INTO university_application(call_id,inquiry_id) VALUES($1,$2) RETURNING id',[c.id,i.inquiry_id]);
  const decision=await request('/admin/university/'+a.id,{method:'POST',cookie:admin.cookie,form:{decision:'Approved',fit:80,feasibility:85,impact:90}});
  const token=(await decision.text()).match(/href="(\/milestone\/[\w-]+)"/)[1];assert.ok(token);
  const post=(path,form)=>request(path,{method:'POST',cookie:admin.cookie,form});
  assert.equal((await post('/admin/university/'+a.id+'/plan',{title:'Site visit',due:'2027-02-01',amount:50})).status,303);
  assert.equal((await request('/admin/university',{cookie:admin.cookie})).status,200);
  const {rows:[plan]}=await db.query('SELECT id FROM milestone_plan WHERE application_id=$1',[a.id]);
  const formData={plan:plan.id,body:'Synthetic milestone report',ack:'yes'};
  assert.equal((await request(token)).status,200);
  assert.equal((await request(token,{method:'POST',form:{...formData,ack:''}})).status,400);
  assert.equal((await request(token,{method:'POST',form:formData})).status,200);
  assert.equal((await request(token,{method:'POST',form:formData})).status,409);
  const {rows:[r]}=await db.query('SELECT id FROM milestone_report WHERE application_id=$1',[a.id]);
  assert.equal((await post('/admin/milestones/'+r.id,{status:'Changes requested'})).status,400);
  const feedback='Include the school visit date.';
  assert.equal((await post('/admin/milestones/'+r.id,{status:'Changes requested',note:feedback})).status,303);
  const revisePage=await (await request(token)).text();
  assert.ok(revisePage.includes(feedback));
  assert.match(revisePage,/>Synthetic milestone report<\/textarea>/);
  const revisionForm={report:r.id,reviewVersion:revisePage.match(/name="reviewVersion" value="([^"]+)"/)[1],body:'Revised evidence',ack:'yes'};
  assert.equal((await request(token,{method:'POST',form:revisionForm})).status,200);
  assert.equal((await request(token,{method:'POST',form:revisionForm})).status,409);
  const officePage=await (await request('/admin/university',{cookie:admin.cookie})).text();
  assert.ok(officePage.includes('Previous submission'));
  assert.ok(officePage.includes(feedback));
  assert.equal((await request('/admin/milestones/'+r.id,{method:'POST',cookie:admin.cookie,form:{status:'Accepted'}})).status,303);
  const path='/admin/milestones/'+r.id+'/funding',form={amount:45,reference:'Test ledger reference'};
  assert.equal((await post(path,form)).status,409);
  assert.equal((await post('/admin/milestones/'+r.id+'/approve-release',{})).status,303);
  assert.equal((await post(path,{...form,amount:51})).status,409);
  assert.equal((await post(path,form)).status,303);
  assert.equal((await post(path,form)).status,409);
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
  const students=async()=>{const r=require('../lib/records');return r.publicResults(await r.published()).education.value??0;};
  const beforeStudents=await students();
  const site={id:crypto.randomUUID(),name:'Synthetic local site',village:'Synthetic village'};
  const install=create('installation',{newProject:site});
  const repair=create('water_repair',{newProject:site,note:'Replaced tap'});
  for(const v of [install,repair,install])assert.equal((await send(v)).status,200);
  assert.equal((await row(install)).project_id,(await row(repair)).project_id);
  assert.equal((await row(repair)).filed,true);
  const installId=(await row(install)).field_entry_id;
  const mapUrl='/impact?report='+installId;
  assert.equal((await request(mapUrl)).status,404);
  const decision=await review(install,{province:'Malaita',summary:'Reviewed tank installation'});
  assert.equal(decision.status,303);
  assert.equal(decision.headers.get('location'),'/admin/field?entry='+installId);
  const checked=await (await request(decision.headers.get('location'),{cookie:admin.cookie})).text();
  assert.ok(checked.includes('href="'+mapUrl+'#report-map"'));
  const focused=await (await request(mapUrl)).text();
  assert.match(focused,/class="v-pin report-pin [^"]*"[^>]+aria-label="Malaita:/);
  assert.match(focused,/data-donor-summary>Reviewed tank installation</);
  assert.doesNotMatch(focused,/Synthetic local site|Synthetic village/);
  const second=create('installation',{newProject:site});
  assert.equal((await send(second)).status,200);assert.equal((await review(second,{province:'Malaita'})).status,303);
  assert.equal((await metrics())[1],initial[1]+1);
  const receipt=create('school_payment',{school:'Sample Primary',people:4,purchase:'Private purchase note',photos:[{id:crypto.randomUUID(),kind:'paper',data:jpeg}]});
  assert.equal((await send(receipt)).status,200);
  const first=await row(receipt);
  const history=await request('/api/field/history',{cookie:field.cookie});assert.equal(history.status,200);assert.ok((await history.json()).some(v=>v.client_uuid===receipt.clientId));
  assert.deepEqual(first.missing_details,['Family name']);
  assert.equal((await review(receipt)).status,400);
  assert.equal((await review(receipt,{status:'rejected',note:'Add the family name'})).status,303);
  for(const queue of ['rejected','missing']){
    const list=await (await request('/admin/field?queue='+queue,{cookie:admin.cookie})).text();
    assert.ok(list.includes('id="report-'+first.field_entry_id+'"'),queue);
  }
  const fixed={...receipt,family:'Private example family',baseVersion:(await row(receipt)).version,mutationId:crypto.randomUUID(),photos:[]};
  assert.equal((await send(fixed)).status,200);assert.deepEqual((await row(receipt)).missing_details,[]);
  assert.equal((await row(receipt)).field_entry_id,first.field_entry_id);
  const draftReview=await review(receipt,{amount:'75.00',note:'Keep this officer note',summary:'Keep this summary'});
  assert.equal(draftReview.status,400);
  const retryForm=await draftReview.text();
  assert.match(retryForm,/name="feeClass" aria-invalid="true" aria-describedby="review-error" autofocus/);
  assert.match(retryForm,/Choose the purchase type shown on the receipt/);
  assert.match(retryForm,/>Keep this officer note<\/textarea>/);
  assert.match(retryForm,/>Keep this summary<\/textarea>/);
  assert.match(retryForm,/value="75.00"/);
  assert.equal((await row(receipt)).review_status,'pending');
  assert.equal((await review(receipt,{feeClass:'Uniform',amount:'100',reference:'S-1'})).status,303);
  assert.equal((await metrics())[0],initial[0]);
  assert.equal((await review(receipt,{feeClass:'School fee',amount:'100',reference:'S-1'})).status,303);
  assert.equal((await metrics())[0],initial[0]+1);
  assert.equal(await students(),beforeStudents+4);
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
  const form={slug:'home',title:'Local home',body:'Local introduction',sectionEditor:'1',heroPhoto:'rainwater',heading:'From the Honiara office',sectionBody:'Update from our team.',photo:'',link:'',linkText:'',videoUrl:'https://youtu.be/abcdefghijk'};
  const post=(path,values)=>request(path,{cookie:admin.cookie,method:'POST',form:values});
  const home=async()=>(await request('/')).text();
  assert.equal((await post(page+'/preview',{...form,videoUrl:'https://example.org/video'})).status,400);
  const draft=await post(page+'/preview',form);
  const preview=await draft.text();
  assert.match(preview,/<source[^>]*srcset="\/assets\/rainwater-small.webp"/);
  assert.match(preview,/From the Honiara office/);
  assert.match(preview,/data-video-player="https:\/\/www.youtube-nocookie.com\/embed\/abcdefghijk"/);
  assert.equal((await post('/admin/content',form)).status,303);
  assert.doesNotMatch(await home(),/data-video-player/);
  assert.equal((await post('/admin/content',{...form,action:'publish'})).status,303);
  const publishedHome=await home();
  assert.match(publishedHome,/data-video-player/);
  assert.match(publishedHome,/<source[^>]*srcset="\/assets\/rainwater-small.webp"/);
  assert.match(publishedHome,/From the Honiara office/);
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

test('a verified document and partner can be published and withdrawn by the office',async()=>{
  assert.equal((await request('/admin/directory',{cookie:admin.cookie})).status,200);
  async function submit(fields,role=admin){
    const data=new FormData();
    for(const [key,val] of Object.entries(fields))data.append(key,val);
    return fetch(base+'/admin/directory',{method:'POST',redirect:'manual',headers:{Origin:base,Cookie:role.cookie},body:data});
  }
  const file=new Blob([require('node:fs').readFileSync('public/reports/srca-company-profile.pdf')],{type:'application/pdf'});
  for(const [kind,title] of [['Document','Rehearsal company profile'],['Partner','Practice partner']]){
    const fields={kind,title,action:'publish',permitted:'yes',...(kind==='Document'?{date:'2026-12-03',file}:{website:'https://example.org'})};
    assert.equal((await submit(fields,viewer)).status,403);
    assert.equal((await submit(fields)).status,303);
    const {rows:[item]}=await db.query('SELECT id,version FROM public_directory_item WHERE title=$1',[title]);
    const page=kind==='Document'?'/accountability':'/about';
    assert.ok((await (await request(page)).text()).includes(title));
    if(kind==='Document')assert.equal((await request('/documents/'+item.id)).status,200);
    assert.equal((await submit({...fields,...item,action:'withdraw'})).status,303);
    assert.equal((await submit({...fields,...item})).status,409);
    assert.ok(!(await (await request(page)).text()).includes(title));
    if(kind==='Document')assert.equal((await request('/documents/'+item.id)).status,404);
  }
});
test('business drafts stay private, reject stale edits, and can be restored',async()=>{
  const {rows:[b]}=await db.query('SELECT business_id FROM business ORDER BY business_id LIMIT 1');
  const path='/admin/editorial/business/'+b.business_id;
  const current=async()=>(await db.query('SELECT id FROM editorial_revision WHERE business_id=$1 ORDER BY id DESC LIMIT 1',[b.business_id])).rows[0]?.id||0;
  const save=(form)=>request(path,{method:'POST',cookie:admin.cookie,form});
  assert.equal((await request(path,{cookie:admin.cookie})).status,200);
  const v=await current();
  assert.equal((await save({action:'publish',body:'Verified demo profile',name:'Reviewed business',province:'Malaita',started:'2025-06-02',version:v})).status,303);
  const published=await current();
  assert.equal((await save({action:'draft',body:'Private change',name:'Unpublished business',province:'Western',started:'2025-07-02',version:published})).status,303);
  assert.equal((await save({action:'publish',body:'Concurrent change',version:published})).status,409);
  const page=await (await request('/businesses/'+b.business_id)).text();
  assert.match(page,/Reviewed business/);assert.match(page,/02\/06\/2025/);assert.match(page,/Malaita/);
  assert.match(page,/Verified demo profile/);assert.doesNotMatch(page,/Private change|Unpublished business/);
  assert.equal((await save({action:'restore',revision:published,version:await current()})).status,303);
  assert.equal((await save({action:'withdraw',version:await current()})).status,303);
  assert.equal((await request('/businesses/'+b.business_id)).status,404);
});
test('email two-step sign-in covers roles, cooldown, expiry, guessing limit, replay and sender outage',async()=>{
  const mail=require('../lib/mail'),challenge=require('../lib/email-challenge'),previous=mail.send;
  const staff=await account('editor');
  let code;
  mail.send=async(recipient,subject,body)=>{assert.match(recipient,/@sr-ca.example$/);code=body.match(/\b\d{6}\b/)[0];};
  try{
    for(const [role,person] of [['editor',staff],['field',field],['admin',admin],['viewer',viewer]]){
      const r=await request('/login',{method:'POST',form:{email:role+'@sr-ca.example',password,next:'/admin'}});
      assert.equal(r.status,200);assert.match(await r.text(),/Email code/);
      const cookie=r.headers.get('set-cookie').split(';')[0];
      assert.equal((await request('/login/resend',{method:'POST',cookie,form:{}})).status,429);
      assert.equal((await request('/login/verify',{method:'POST',cookie,form:{code}})).status,303);
      assert.equal((await db.query('SELECT 1 FROM staff_email_challenge WHERE staff_id=$1',[person.id])).rowCount,0);
    }
    await challenge.issue(admin.id,'practice');
    const oldCode=code;
    await db.query("UPDATE staff_email_challenge SET issued_at=now()-interval '2 minutes' WHERE staff_id=$1",[admin.id]);
    await challenge.issue(admin.id,'replacement');
    await assert.rejects(challenge.verify(admin.id,'practice',oldCode),{status:401});
    for(let n=0;n<5;n++)await assert.rejects(challenge.verify(admin.id,'replacement','bad'),{status:401});
    await assert.rejects(challenge.verify(admin.id,'replacement',code),{status:401});
    await db.query('DELETE FROM staff_email_challenge WHERE staff_id=$1',[admin.id]);
    await challenge.issue(admin.id,'expired');
    await db.query("UPDATE staff_email_challenge SET expires_at=now()-interval '1 minute' WHERE staff_id=$1",[admin.id]);
    await assert.rejects(challenge.verify(admin.id,'expired',code),{status:401});
    mail.send=async()=>{throw Error('test outage');};
    await assert.rejects(challenge.issue(field.id,'outage'),{status:503});
    assert.equal((await db.query('SELECT 1 FROM staff_email_challenge WHERE staff_id=$1',[field.id])).rowCount,0);
  }finally{mail.send=previous;}
});
test('mentoring, verified email changes, repeat opt-in and triage corrections reach staff',async()=>{
  const ids=(await db.query("SELECT (SELECT pillar_id FROM pillar LIMIT 1) AS pillar,(SELECT support_type_id FROM support_type WHERE support_type_name='Mentoring') AS support")).rows[0];
  const form={...ids,type:'Business',first:'Practice',last:'Mentor',email:'practice.mentor@example.org',organization:'Demo business',role:'Mentor',country:'Solomon Islands',locationVersion:1,state:'Malaita',message:'I can mentor people.',consent:'yes',newsletter:'yes',requestId:crypto.randomUUID()};
  const send=f=>request('/inquiries',{method:'POST',form:f});
  assert.equal((await send({...form,role:''})).status,400);
  assert.equal((await send(form)).status,303);
  assert.equal((await send(form)).status,303);
  const second={...form,requestId:crypto.randomUUID(),first:'Changed',newsletter:''};
  assert.equal((await send(second)).status,303);
  const {rows:records}=await db.query('SELECT i.*,c.email,c.newsletter_opt_in FROM inquiry i JOIN contact c USING(contact_id) WHERE c.email=$1 ORDER BY inquiry_id',[form.email]);
  assert.equal(records.length,2);assert.equal(records[1].submitted_profile.first_name,'Changed');
  assert.equal(records[1].owner_staff_id,records[0].owner_staff_id);assert.equal(records[1].newsletter_opt_in,true);
  const n=records[0].inquiry_id,path='/admin/crm/'+n;
  const ack=(await db.query("SELECT body FROM mail_outbox WHERE inquiry_id=$1 AND kind='ack'",[n])).rows[0].body;
  const unsub=new URL(ack.match(/https?:\/\/\S+/)[0]).pathname;
  assert.equal((await request(unsub)).status,200);
  assert.equal((await request(unsub,{method:'POST',form:{}})).status,200);
  assert.equal((await db.query('SELECT newsletter_opt_in FROM contact WHERE contact_id=$1',[records[0].contact_id])).rows[0].newsletter_opt_in,false);
  await require('../lib/assistant').triage(n);
  const review=await request(path+'/review-triage',{cookie:admin.cookie,method:'POST',form:{type:'Other',pillar:ids.pillar,priority:'strategic',spam:'yes',owner:admin.id}});
  assert.equal(review.status,303);
  assert.ok((await db.query('SELECT proposed,reviewed FROM triage_review WHERE inquiry_id=$1',[n])).rows[0].reviewed.spam);
  const exportFile=await request('/admin/export/crm',{cookie:admin.cookie});
  assert.match(await exportFile.text(),/Mentoring/);
  assert.equal((await request(path+'/change-email',{cookie:admin.cookie,method:'POST',form:{email:'confirmed@example.org'}})).status,303);
  const message=(await db.query("SELECT body FROM mail_outbox WHERE recipient='confirmed@example.org' AND kind='verification'")).rows[0];
  const verify=new URL(message.body.match(/https?:\/\/\S+/)[0]).pathname;
  assert.equal((await request(verify)).status,200);
  assert.equal((await request(verify,{method:'POST',form:{}})).status,200);
  assert.equal((await request(verify,{method:'POST',form:{}})).status,410);
  assert.equal((await db.query('SELECT email FROM contact WHERE contact_id=$1',[records[0].contact_id])).rows[0].email,'confirmed@example.org');
});
test('Honiara follow-up falls due on the fifth weekday and only the first human reply counts',async()=>{
  const {rows:[days]}=await db.query("SELECT srca_business_days('2026-12-04 14:00+11','2026-12-06 20:00+11') weekend,srca_business_days('2026-12-04 14:00+11','2026-12-10 23:59+11') early,srca_business_days('2026-12-04 14:00+11','2026-12-11 00:00+11') due");
  assert.deepEqual(days,{weekend:0,early:4,due:5});
  const {rows:[item]}=await db.query("SELECT inquiry_id FROM inquiry WHERE first_response_at IS NULL ORDER BY inquiry_id LIMIT 1");
  const n=item.inquiry_id,path='/admin/crm/'+n;
  assert.equal((await request(path,{method:'POST',cookie:admin.cookie,form:{action:'update',stage:'Contacted',type:'Donor',owner:admin.id}})).status,303);
  const responded=async()=>(await db.query('SELECT first_response_at FROM inquiry WHERE inquiry_id=$1',[n])).rows[0].first_response_at;
  assert.equal(await responded(),null);
  const mail=require('../lib/mail'),original=mail.send;
  await db.query("UPDATE mail_outbox SET next_attempt=now()+interval '2 days'");
  await db.query("DELETE FROM mail_outbox WHERE inquiry_id=$1 AND kind='reply'",[n]);
  await db.query("INSERT INTO mail_outbox(inquiry_id,recipient,subject,body,kind) VALUES ($1,'fixture@example.org','Test','Test','reply')",[n]);
  process.env.MAIL_FROM='local@example.org';process.env.MAIL_DELIVERY_ENABLED='true';
  try{
    mail.send=async()=>{throw Error('local test');};await mail.deliver();assert.equal(await responded(),null);
    await db.query("UPDATE mail_outbox SET next_attempt=now() WHERE inquiry_id=$1 AND kind='reply'",[n]);
    mail.send=async()=>{};await mail.deliver();assert.ok(await responded());
  }finally{mail.send=original;delete process.env.MAIL_FROM;delete process.env.MAIL_DELIVERY_ENABLED;}
});
test('a university can apply to an open call and submit a general proposal after it closes',async()=>{
  const post=(path,form,cookie)=>request(path,{method:'POST',cookie,form});
  const title='Coastal workforce rehearsal';
  assert.equal((await post('/admin/university',{title,body:'Synthetic project brief',open:'yes'},admin.cookie)).status,303);
  const {rows:[c]}=await db.query('SELECT id FROM university_call WHERE title=$1',[title]);
  assert.match(await (await request('/university')).text(),/Coastal workforce rehearsal/);
  const {rows:[choices]}=await db.query("SELECT (SELECT pillar_id FROM pillar LIMIT 1) pillar,(SELECT support_type_id FROM support_type WHERE support_type_name='Student project') support");
  const form={...choices,first:'Sample',last:'Professor',type:'University',country:'Ireland',state:'Does not apply',locationVersion:'1',role:'Supervisor',university:'Course University',program:'Water management',message:'Classroom proposal',consent:'yes',email:'course-team@example.org',call:c.id,requestId:crypto.randomUUID()};
  assert.equal((await post('/inquiries',form)).status,303);
  assert.equal((await post('/admin/university/'+c.id+'/call-status',{open:'no'},admin.cookie)).status,303);
  assert.doesNotMatch(await (await request('/university')).text(),/Coastal workforce rehearsal/);
  assert.equal((await post('/inquiries',{...form,requestId:crypto.randomUUID()})).status,400);
  assert.equal((await post('/inquiries',{...form,call:'',requestId:crypto.randomUUID()})).status,303);
});
test('monthly coverage retains unknown, zero, loss and profitable months',async()=>{
  const {rows:[b]}=await db.query('SELECT business_id FROM business ORDER BY business_id LIMIT 1');
  await db.query('UPDATE business SET published=true WHERE business_id=$1',[b.business_id]);
  let month=1;
  for(const cost of [undefined,0,200,50]){
    const day='2033-0'+month+++'-01',clientId=crypto.randomUUID();
    const r=await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:{captureVersion:2,clientId,mutationId:crypto.randomUUID(),staffId:field.id,kind:'business_metrics',business:b.business_id,day,village:'Office test',employees:1,hours:10,revenue:100,cost,photos:[]}});
    assert.equal(r.status,200);
    const {rows:[entry]}=await db.query('SELECT field_entry_id,operating_cost FROM field_entry WHERE client_uuid=$1',[clientId]);
    assert.equal(entry.operating_cost===null?null:Number(entry.operating_cost),cost??null);
    await db.query("UPDATE field_entry SET public_verified=true,review_status='approved' WHERE field_entry_id=$1",[entry.field_entry_id]);
  }
  const publicCopy=await (await request('/businesses/'+b.business_id)).text();
  assert.match(publicCopy,/50% of operating costs/);assert.match(publicCopy,/200% of operating costs/);
  assert.doesNotMatch(publicCopy,/NaN|Infinity/);
});

test('public totals count known student and station headcounts and keep missing counts separate',()=>{
  const {publicResults,provinceResults}=require('../lib/records');
  const fee={kind:'school_payment',capture_version:2,fee_class:'School fee',province:'Western',day:'2026-12-01'};
  const tank={...fee,kind:'installation',project_id:3,station_key:'a'};
  const rows=[{...fee,people_served:7},{...fee,people_served:null},{...fee,kind:'education_purchase',people_served:4},
    {...tank,people_served:22},{...tank,day:'2026-10-01',people_served:15}];
  const totals=publicResults(rows);
  assert.equal(totals.education.value,7);assert.equal(totals.education.missing,1);
  assert.equal(totals.water.value,1);assert.equal(totals.reach.value,22);
  assert.equal(totals.jobs.value,null);assert.equal(provinceResults(rows)[0].totals[0],7);
  assert.equal(publicResults([{...fee,people_served:0}]).education.value,0);
});

test('Ask SR&C downloads one public answer catalog and retires free-text submissions',async()=>{
  const catalog=await request('/api/ask-srca');
  assert.equal(catalog.status,200);
  const guide=await catalog.json();
  assert.match(guide.results.answer,/Students covered/);
  assert.equal(guide.history.href,'/about');
  assert.match(guide.export.href,/public-site.html/);
  assert.equal((await request('/api/ask-srca',{method:'POST',body:{question:'Synthetic question from an old client'}})).status,410);
  const snapshot=await request('/downloads/public-site.html');
  assert.equal(snapshot.status,200);assert.match(snapshot.headers.get('content-disposition'),/attachment/);
  const html=await snapshot.text();
  assert.match(html,/id="page-accountability"/);assert.match(html,/id="page-education"/);
  assert.match(html,/Results from published field reports/);
  assert.doesNotMatch(html,/<script|<form|mark-page|\/admin\/crm|Private purchase note|Private example family/);
  for(const [path,cookie] of [['/',null],['/admin',admin.cookie],['/field',field.cookie]]){
    const page=await (await request(path,{cookie})).text();
    assert.doesNotMatch(page,/Annotate this page|js\/annotations.js/);
    assert.equal(page.includes('id="ask-dialog"'),path==='/');
  }
});

test('concurrent receipt revisions compare actual changes and keep one private evidence record', async () => {
  const officePost = (path, form) => request(path, { method:'POST', cookie:admin.cookie, form });
  const send = (body) => request('/api/field/sync', { method:'POST', cookie:field.cookie, body });
  const paper = () => ({ id:crypto.randomUUID(), kind:'paper', data:jpeg });
  const permissionsPhoto = { id:crypto.randomUUID(), kind:'public', data:jpeg, signed:true, signature,
    people:[{name:'Synthetic adult',signature}] };
  for (const choice of ['shared','current','replacement']) {
    const original = { clientId:crypto.randomUUID(), mutationId:crypto.randomUUID(), staffId:field.id, captureVersion:2,
      kind:'school_payment', day:'2026-12-02', school:'Comparison Primary', family:'Synthetic family', people:1,
      purchase:'Exercise book', village:'Practice village', photos:[paper(),...(choice==='shared'?[permissionsPhoto]:[])] };
    assert.equal((await send(original)).status,200);
    const {rows:[first]} = await db.query('SELECT * FROM field_entry WHERE client_uuid=$1',[original.clientId]);
    const id = first.field_entry_id;
    const {rows:[receipt]} = await db.query("SELECT photo_id FROM photo WHERE field_entry_id=$1 AND original_kind='paper'",[id]);
    const officeReview = (version,note) => officePost('/admin/field/'+id,{version,status:'rejected',note});
    assert.equal((await officeReview(first.version,'Describe the purchase')).status,303);
    const baseVersion = first.version+1;
    assert.equal((await officeReview(baseVersion,'Add the quantity purchased')).status,303);
    const correction = {...original, mutationId:crypto.randomUUID(), baseVersion, purchase:'Two exercise books',
      photos:choice==='shared'?[]:[paper()]};
    const response=await send(correction);assert.equal(response.status,409);
    const {conflictId}=await response.json();assert.ok(conflictId);
    assert.equal((await (await send(correction)).json()).conflictId,conflictId);
    const path='/admin/conflicts/'+conflictId;
    const {rows:[conflict]} = await db.query('SELECT alternative_id FROM entry_conflict WHERE conflict_id=$1',[conflictId]);
    const alt=conflict.alternative_id;
    const comparison=async()=> {
      const page=await request('/admin/field',{cookie:admin.cookie});assert.equal(page.status,200);
      const html=(await page.text()).split('id="conflicts"')[1].split('</section>')[0];
      assert.match(html,/Purchase details \(private\)/);assert.match(html,/Exercise book/);assert.match(html,/Two exercise books/);
      assert.doesNotMatch(html,/Revenue \(SBD\)|No note/);
      assert.ok(html.includes('href="/admin/media/'+receipt.photo_id+'"'));
      return {html,token:html.split('action="'+path+'"')[1].match(/name="reviewToken" value="([^"]+)"/)[1]};
    };
    let {html,token}=await comparison();assert.match(html,/Add the quantity purchased/);
    if(choice==='shared'){
      assert.match(html,/Either choice keeps the same private receipt evidence/);
      assert.equal((await officeReview(baseVersion+1,'Updated office feedback')).status,303);
      assert.equal((await officePost(path,{choice:'field',reviewToken:token})).status,409);
      ({token}=await comparison());
      const portrait=(await db.query('SELECT photo_id FROM photo WHERE client_uuid=$1',[permissionsPhoto.id])).rows[0];
      assert.equal((await officePost('/admin/consent/'+portrait.photo_id,{action:'withdraw'})).status,303);
      assert.equal((await request('/admin/media/'+portrait.photo_id,{cookie:admin.cookie})).status,404);
      assert.equal((await request('/media/'+portrait.photo_id)).status,404);
    }else{
      assert.match(html,/checked the receipt photos/);
      assert.equal((await officePost(path,{choice:'field',reviewToken:token})).status,400);
    }
    const form={choice:choice==='current'?'current':'field',reviewToken:token,evidence:choice==='replacement'?'field':''};
    assert.equal((await officePost(path,form)).status,303);
    assert.equal((await officePost(path,form)).status,409);
    const active=choice==='current'?id:alt;
    const {rows:entries}=await db.query('SELECT * FROM field_entry WHERE field_entry_id=ANY($1) AND NOT superseded',[[id,alt]]);
    assert.equal(entries.length,1);assert.equal(entries[0].field_entry_id,active);
    assert.equal(entries[0].purchase_note,choice==='current'?'Exercise book':'Two exercise books');
    assert.deepEqual(entries[0].missing_details,[]);
    const {rows:photos}=await db.query('SELECT field_entry_id,photo_id FROM field_entry_evidence WHERE field_entry_id=ANY($1) ORDER BY field_entry_id',[[id,alt]]);
    assert.equal(photos.length,2);assert.equal(photos[0].photo_id,receipt.photo_id);
    assert.equal(photos[0].photo_id===photos[1].photo_id,choice==='shared');
    assert.equal((await request('/admin/media/'+receipt.photo_id,{cookie:admin.cookie})).status,200);
    const history=await (await request('/api/field/history',{cookie:field.cookie})).json();
    assert.equal(history.filter(r=>r.client_uuid===entries[0].client_uuid&&r.photo_count===1).length,1);
    const approval={version:entries[0].version,status:'approved',feeClass:'School fee',amount:'10',reference:'synthetic-'+choice,publish:'yes',province:'Malaita'};
    assert.equal((await officePost('/admin/field/'+active,approval)).status,303);
    for(const row of photos)assert.equal((await request('/media/'+row.photo_id)).status,404);
    const {rows:[totals]}=await db.query("SELECT count(*)::int n,sum(payment_sbd)::int amount FROM field_entry WHERE field_entry_id=ANY($1) AND NOT superseded AND review_status='approved' AND public_verified",[[id,alt]]);
    assert.deepEqual(totals,{n:1,amount:10});
    if(choice==='shared'){
      await db.query('UPDATE photo SET withdrawn_at=now() WHERE photo_id=$1',[receipt.photo_id]);
      for(const recordId of [id,alt]){
        const copy=await (await request('/admin/field?entry='+recordId,{cookie:viewer.cookie})).text();
        assert.match(copy,/Private paper receipt/);
        assert.match(copy,/Withdrawn \d{1,2} \w+ \d{4}/);
        assert.ok(!copy.includes('href="/admin/media/'+receipt.photo_id+'"'));
        if(recordId===alt)assert.ok(copy.includes('Carried over from report #'+id));
      }
      const next=await officePost('/admin/field/'+active,{...approval,version:approval.version+1});
      assert.equal(next.status,400);
      assert.match(await next.text(),/receipt photo is unavailable/);
    }
  }
});

test('field report search survives paging, opening a result and changing its queue',async()=>{
  await db.query(`INSERT INTO field_entry(client_uuid,recorded_by,capture_version,entry_type,entry_date,village,school_name)
    SELECT gen_random_uuid(),$1,2,'school_payment','2026-04-17','Search test village','Test 50%_School'
    FROM generate_series(1,26)`,[field.id]);
  const get=async path=>{
    const res=await request(path,{cookie:admin.cookie});
    assert.equal(res.status,200);
    return res.text();
  };
  const list='/admin/field?queue=pending&q=50%25_';
  const first=await get(list);
  const second=await get(list+'&page=2');
  const ids=html=>Array.from(html.matchAll(/id="report-(\d+)"/g),m=>m[1]);
  assert.equal(ids(first).length,25);
  assert.equal(ids(second).length,1);
  const [report]=ids(second);
  assert.ok(!ids(first).includes(report));
  assert.ok(first.includes('rel="next" href="/admin/field?queue=pending&amp;q=50%25_&amp;page=2"'));
  for(const query of ['sEaRcH test village','2026-04-17','17 Apr 2026','%_school','#'+report,report]){
    const found=ids(await get('/admin/field?q='+encodeURIComponent(query)));
    assert.ok(found.length,query);
    if(query===report || query==='#'+report)assert.deepEqual(found,[report]);
  }
  const empty=await get('/admin/field?queue=pending&q=absent%25');
  assert.match(empty,/No reports match “absent%”/);
  assert.match(empty,/href="\/admin\/field\?queue=pending">Clear search/);
  const detail='/admin/field?entry='+report+'&queue=pending&q=50%25_&page=2';
  assert.ok(second.includes('href="'+detail.replaceAll('&','&amp;')+'"'));
  const context={q:'50%_',queue:'pending',page:'2'};
  const save=(form)=>request('/admin/field/'+report,{method:'POST',cookie:admin.cookie,form:{version:'1',...context,...form}});
  const invalid=await save({status:'approved',note:'Preserve me'});
  assert.equal(invalid.status,400);
  assert.match(await invalid.text(),/Preserve me/);
  const decision=await save({status:'rejected',note:'Choose a purchase type.'});
  assert.equal(decision.status,303);
  assert.equal(decision.headers.get('location'),detail);
  const reviewed=await get(detail);
  assert.deepEqual(ids(reviewed),[report]);
  assert.match(reviewed,/href="\/admin\/field\?queue=pending&amp;q=50%25_&amp;page=2">← Back to search results/);
  assert.deepEqual(ids(await get(list+'&page=2')),[]);
});

test('every donor page previews, drafts and publishes its built-in sections; shared content reaches secondary pages and the guide',async()=>{
  const cms=require('../lib/page-content');
  const keys={home:'home.give-where-it-s',work:'delivery.overview',education:'delivery-education.process',
    water:'delivery-water.process',jobs:'delivery-jobs.process',impact:'map.impact-map',about:'founders.our-founders',
    accountability:'glance.at-a-glance',businesses:'businesses.enterprise-profiles',partner:'audiences.donor-title',
    contact:'form.your-interests',university:'university.open-projects',privacy:'privacy.your-choices',brand:'brand.logo-downloads',
    shared:'footer.honiara-solomon-islands'};
  assert.deepEqual(Object.keys(cms.editorPaths).sort(),Object.keys(keys).sort());
  await db.query('UPDATE business SET published=true WHERE business_id=(SELECT min(business_id) FROM business)');
  const post=(path,form,cookie=admin.cookie)=>request(path,{method:'POST',cookie,form});
  const read=async(path,cookie)=>{const response=await request(path,{cookie});assert.equal(response.status,200,path);return response.text();};
  for(const [slug,key] of Object.entries(keys)){
    const editor='/admin/content/'+slug,visible=cms.editorPaths[slug],marker='Reviewed public wording for '+slug;
    const staffPage=await read(editor,admin.cookie);
    assert.ok(staffPage.includes('name="field.'+key+'"'),slug);
    const form={slug,title:'Editorial check',body:'Public introduction',fieldsEditor:'1',['field.'+key]:marker};
    if(slug==='shared')form['field.guideAnswers.history-answer']='Reviewed public history answer';
    assert.equal((await post(editor+'/preview',{...form,'field.totals.students':'999999'})).status,400);
    const preview=await post(editor+'/preview',form);
    assert.equal(preview.status,200,slug);
    assert.ok((await preview.text()).includes(marker),'preview '+slug);
    assert.equal((await post('/admin/content',form,viewer.cookie)).status,403);
    assert.equal((await post('/admin/content',{...form,action:'draft'})).status,303);
    assert.ok(!(await read(visible)).includes(marker),'draft '+slug);
    assert.ok((await read(editor+'/preview',admin.cookie)).includes(marker),'saved preview '+slug);
    assert.equal((await post('/admin/content',{...form,action:'publish'})).status,303);
    assert.ok((await read(visible)).includes(marker),'publish '+slug);
  }
  for(const path of ['/work','/contact','/thanks','/privacy'])assert.ok((await read(path)).includes('Reviewed public wording for shared'),path);
  const catalog=await (await request('/api/ask-srca')).json();
  assert.equal(catalog.history.answer,'Reviewed public history answer');
  assert.equal((await post('/admin/content',{slug:'privacy',title:'Updated from an older form',body:'Introduction only',action:'publish'})).status,303);
  assert.ok((await read('/privacy')).includes('Reviewed public wording for privacy'));
});

test('university call details can be edited without losing applications or a concurrent change',async()=>{
  const {rows:[call]}=await db.query("INSERT INTO university_call(title,body,open) VALUES('Original test call','Original description',true) RETURNING id,xmin::text AS revision");
  const path='/admin/university/'+call.id+'/content',form={title:'Revised public call',body:'Revised public description',revision:call.revision};
  assert.equal((await request(path,{method:'POST',form,cookie:viewer.cookie})).status,403);
  assert.equal((await request(path,{method:'POST',form,cookie:admin.cookie})).status,303);
  assert.equal((await request(path,{method:'POST',form,cookie:admin.cookie})).status,409);
  const page=await (await request('/university')).text();
  assert.match(page,/Revised public call/);assert.match(page,/Revised public description/);
});

test('an older notebook can correct its own returned legacy visit, while approved visits and current-format records are locked',async()=>{
  const {rows:[project]}=await db.query('SELECT project_id,pillar_id FROM project ORDER BY project_id LIMIT 1');
  const body={staffId:field.id,clientId:crypto.randomUUID(),kind:'visit',day:'2026-12-03',village:'Synthetic village',
    project:project.project_id,pillar:project.pillar_id,note:'Original visit',photos:[]};
  const sync=(change={})=>request('/api/field/sync',{method:'POST',cookie:field.cookie,body:{...body,mutationId:crypto.randomUUID(),...change}});
  assert.equal((await sync()).status,200);
  await db.query("UPDATE field_entry SET review_status='rejected' WHERE client_uuid=$1",[body.clientId]);
  assert.equal((await sync({baseVersion:1,note:'Corrected visit'})).status,200);
  for(const [format,status] of [[1,'approved'],[2,'rejected']]){
    await db.query('UPDATE field_entry SET capture_version=$2,review_status=$3 WHERE client_uuid=$1',[body.clientId,format,status]);
    assert.equal((await sync({baseVersion:2,note:'Another queued edit'})).status,409);
    const record=(await db.query('SELECT note,version,review_status FROM field_entry WHERE client_uuid=$1',[body.clientId])).rows[0];
    assert.deepEqual(record,{note:'Corrected visit',version:2,review_status:status});
  }
});
