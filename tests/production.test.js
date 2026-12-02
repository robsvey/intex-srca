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
  assert.match(await (await request('/impact')).text(),/No field reports have been cleared/);
  for(const path of ['/admin','/field'])assert.equal((await request(path)).status,302);
  assert.equal((await request('/db-check')).status,404);
  assert.equal((await request('/admin',{cookie:field.cookie})).status,403);
  for(const path of ['/admin','/admin/crm','/admin/field','/admin/content','/admin/consent','/admin/university','/admin/operations','/admin/annotations']){
    assert.equal((await request(path,{cookie:admin.cookie})).status,200,path);
  }
  assert.equal((await request('/admin/export/crm',{cookie:viewer.cookie})).status,403);
});
test('inquiries deduplicate on retry and generate human-editable CRM work',async()=>{
  const {rows:[pillar]}=await db.query('SELECT pillar_id FROM pillar LIMIT 1');
  const {rows:[support]}=await db.query('SELECT support_type_id FROM support_type LIMIT 1');
  const form={first:'QA',last:'Donor',email:'qc@example.net',country:'Solomon Islands',type:'Donor',giving:'Prefer to discuss',
    message:'Interested in school fee support',pillar:pillar.pillar_id,support:support.support_type_id,consent:'yes',requestId:crypto.randomUUID()};
  for(let i=0;i<2;i++)assert.equal((await request('/inquiries',{method:'POST',form})).status,303);
  const result=await db.query('SELECT inquiry_id FROM inquiry WHERE client_uuid=$1',[form.requestId]);assert.equal(result.rowCount,1);
  const id=result.rows[0].inquiry_id;
  assert.equal((await request('/admin/crm/'+id,{cookie:admin.cookie})).status,200);
  assert.equal((await request('/admin/crm/'+id,{method:'POST',cookie:admin.cookie,form:{action:'note',note:'Follow up next week'}})).status,303);
  assert.match(await (await request('/admin/crm/'+id,{cookie:admin.cookie})).text(),/Follow up next week/);
});
test('ten visits with photos survive replay and publish only with separate reviews',async()=>{
  const {rows:[p]}=await db.query('SELECT project_id,pillar_id FROM project LIMIT 1');
  for(let i=0;i<10;i++){
    const data={clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),staffId:field.id,kind:'visit',day:'2026-12-01',village:'Testing locality',
      project:p.project_id,pillar:p.pillar_id,note:'Internal integration test',photos:[{id:crypto.randomUUID(),data:jpeg,kind:'public',signed:true,signature,people:[{name:'Test person',minor:true,guardian:'Test guardian'}]}]};
    for(let n=0;n<2;n++){const r=await request('/api/field/sync',{method:'POST',cookie:field.cookie,body:data});assert.equal(r.status,200,await r.text());}
  }
  const counted=await db.query('SELECT count(*)::int n FROM photo p JOIN field_entry f USING(field_entry_id) WHERE recorded_by=$1',[field.id]);assert.equal(counted.rows[0].n,10);
  const {rows:[record]}=await db.query('SELECT f.field_entry_id id,f.version,p.photo_id FROM field_entry f JOIN photo p USING(field_entry_id) WHERE f.recorded_by=$1 LIMIT 1',[field.id]);photo=record.photo_id;
  assert.equal((await request('/media/'+photo)).status,404);
  assert.equal((await request('/admin/field/'+record.id,{method:'POST',cookie:admin.cookie,form:{status:'approved',version:record.version,publish:'yes',summary:'Verified public visit'}})).status,303);
  assert.equal((await request('/media/'+photo)).status,404);
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'verify'}})).status,303);
  assert.equal((await request('/media/'+photo)).status,200);
  assert.match(await (await request('/impact')).text(),/Verified public visit/);
  assert.equal((await request('/admin/consent/'+photo,{method:'POST',cookie:admin.cookie,form:{action:'withdraw'}})).status,303);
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
