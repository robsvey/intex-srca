const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const bcrypt=require('bcryptjs');
const password=crypto.randomBytes(20).toString('hex');
// Run the application through its normal entry point with an independent verifier.
process.env.SITE_PASSWORD_HASH=bcrypt.hashSync(password,4);
const app=require('../index');
const gate=require('../lib/site-access');
let server,base,cookie;
function request(path,options={}) {
  return fetch(base+path,{redirect:'manual',...options});
}
function submit(value,next='/'){
  return request('/site-access',{method:'POST',headers:{Origin:base},body:new URLSearchParams({password:value,next})});
}
before(async()=>{
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await require('../db/db').end();});

test('anonymous requests cannot reach public pages, private workspaces, assets or mutations',async()=>{
  for(const path of ['/','/work/water','/admin/operations','/field','/field/offline','/css/styles.css','/assets/school.webp','/field/sw.js','/login','/milestone/example','/media/1','/api/field/context']){
    const res=await request(path);
    assert.equal(res.status,401,path);
    assert.equal(res.headers.get('x-srca-site-access'),'locked',path);
    assert.match(res.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await request('/health')).status,200);
  const data=await request('/inquiries',{method:'POST',headers:{Origin:base,Accept:'application/json'}});
  assert.equal(data.status,401);
  assert.deepEqual(await data.json(),{error:'Enter the site password to continue.'});
  assert.equal((await submit('wrong')).status,401);
  assert.equal((await request('/site-access',{method:'POST',headers:{Origin:'https://other.invalid'},body:new URLSearchParams({password})})).status,403);
});
test('unlock resumes the original local link and preserves individual staff authorization',async()=>{
  const next='/contact?type=Donor&from=water';
  const res=await submit(password,next);
  assert.equal(res.status,303);
  assert.equal(res.headers.get('location'),next);
  const header=res.headers.getSetCookie()[0];
  assert.match(header,/HttpOnly/);assert.match(header,/SameSite=Lax/);
  cookie=header.split(';')[0];
  const headers={Cookie:cookie};
  assert.equal((await request(next,{headers})).status,200);
  assert.equal((await request('/assets/school-small.webp',{headers})).status,200);
  const admin=await request('/admin',{headers});
  assert.match(admin.headers.get('location'),/^\/login\?/);
  assert.equal(admin.status,302);
  const offline=await request('/field/offline',{headers});
  assert.ok(Number(offline.headers.get('X-SRCA-Access-Until'))>Date.now());
  const changed=cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a');
  assert.equal((await request('/',{headers:{Cookie:changed}})).status,401);
  for(const external of ['//other.invalid','/a/..//other.invalid','/\\other.invalid']){
    assert.equal((await submit(password,external)).headers.get('location'),'/');
  }
});
test('production fails closed without a verifier and rotating the verifier expires old grants',async()=>{
  const express=require('express');
  const rotated=bcrypt.hashSync(password,4);
  for(const [hash,expected] of [[undefined,503],[rotated,401]]){
    const instance=express();
    instance.set('view engine','ejs');
    instance.use(gate({hash,secret:process.env.SESSION_SECRET,production:true}));
    instance.get('/',(_req,res)=>res.send('Private content'));
    const s=await new Promise(resolve=>{const handle=instance.listen(0,'127.0.0.1',()=>resolve(handle));});
    try{
      const old=cookie.replace('srca.access=','__Host-srca.access=');
      const res=await fetch('http://127.0.0.1:'+s.address().port,{headers:{Cookie:old}});
      assert.equal(res.status,expected);
    }finally{s.closeAllConnections();await new Promise(r=>s.close(r));}
  }
});
test('the opt-in presentation setting admits a fresh donor and preserves application permissions',async()=>{
  process.env.PUBLIC_PRESENTATION_ENABLED='true';
  delete require.cache[require.resolve('../index')];
  const application=require('../index');
  delete process.env.PUBLIC_PRESENTATION_ENABLED;
  const instance=await new Promise(resolve=>{const handle=application.listen(0,'127.0.0.1',()=>resolve(handle));});
  const origin='http://127.0.0.1:'+instance.address().port;
  try{
    const fresh=(path,options)=>fetch(origin+path,{redirect:'manual',...options});
    assert.equal((await fresh('/')).status,200);
    assert.equal((await fresh('/field/offline')).headers.get('x-srca-offline-mode'),'device');
    assert.equal((await fresh('/admin')).status,302);assert.equal((await fresh('/field')).status,302);
    assert.equal((await fresh('/admin/media/1')).status,302);
    assert.equal((await fresh('/admin/targets',{method:'POST',headers:{Origin:origin}})).status,401);
  }finally{instance.closeAllConnections();await new Promise(r=>instance.close(r));}
});
