(async()=>{
  const $=s=>document.querySelector(s),form=$('#entry'),notice=$('#connection');
  const database=await new Promise((resolve,reject)=>{const q=indexedDB.open('srca-field-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('entries',{keyPath:'mutationId'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
  function store(operation,mode='readonly'){
    return new Promise((resolve,reject)=>{const t=database.transaction('entries',mode),q=operation(t.objectStore('entries'));t.oncomplete=()=>resolve(q.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});
  }
  let ctx,geo={},signed=false,syncing=false,authenticated=false;
  function translate(lang){document.querySelectorAll('[data-pijin]').forEach(n=>{n.dataset.english||=n.textContent;n.textContent=lang==='pis'?n.dataset.pijin:n.dataset.english;});}
  $('#language').onclick=()=>{const next=localStorage.getItem('srca-field-language')==='pis'?'en':'pis';localStorage.setItem('srca-field-language',next);translate(next);};
  translate(localStorage.getItem('srca-field-language'));
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/field/sw.js',{scope:'/field'}).catch(()=>{notice.textContent='Offline installation is unavailable in this browser.';});
  try{
    const response=await fetch('/api/field/context',{headers:{Accept:'application/json'}});
    if(response.status===401||response.status===403){localStorage.removeItem('srca-field-context');location.replace('/login?next=/field');return;}
    if(!response.ok)throw Error();
    ctx=await response.json();authenticated=true;localStorage.setItem('srca-field-context',JSON.stringify(ctx));
  }catch{ctx=JSON.parse(localStorage.getItem('srca-field-context')||'null');}
  if(!ctx){notice.textContent='Sign in once while connected to set up offline recording on this device.';return;}
  const vaultName='srca-device-vault:'+ctx.staff.id,lock=$('#device-lock');
  const as64=bytes=>btoa(String.fromCharCode(...bytes));
  const bytes64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  let secretKey;
  async function encrypt(row){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},secretKey,new TextEncoder().encode(JSON.stringify(row)));
    return {staffId:row.staffId,mutationId:row.mutationId,iv,data};
  }
  async function decrypt(row){
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},secretKey,row.data);
    return JSON.parse(new TextDecoder().decode(data));
  }
  const stored=JSON.parse(localStorage.getItem(vaultName)||'null');
  if(!stored&&!authenticated){notice.textContent='Connect and sign in once to protect this device before collecting field evidence.';return;}
  lock.hidden=false;$('#lock-title').textContent=stored?'Unlock this field notebook':'Protect this field notebook';
  $('#lock-hint').textContent=stored?'Use your device passphrase to open saved visits.':'Choose at least eight characters. This passphrase encrypts unsynced visits and photos on this device.';
  await new Promise(resolve=>{lock.onsubmit=async event=>{
    event.preventDefault();const submit=lock.querySelector('button');submit.disabled=true;
    try{
      const salt=stored?bytes64(stored.salt):crypto.getRandomValues(new Uint8Array(16));
      const input=await crypto.subtle.importKey('raw',new TextEncoder().encode(lock.elements.pin.value),'PBKDF2',false,['deriveKey']);
      const candidate=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},input,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      if(stored){const value=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes64(stored.iv)},candidate,bytes64(stored.check));if(new TextDecoder().decode(value)!=='SRCA field v1')throw Error();}
      else{const iv=crypto.getRandomValues(new Uint8Array(12)),check=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},candidate,new TextEncoder().encode('SRCA field v1')));localStorage.setItem(vaultName,JSON.stringify({salt:as64(salt),iv:as64(iv),check:as64(check)}));}
      secretKey=candidate;
      for(const row of (await store(s=>s.getAll())).filter(r=>r.staffId===ctx.staff.id&&!r.iv)){
        const secured=await encrypt(row);await store(s=>s.put(secured),'readwrite');
      }
      lock.reset();lock.hidden=true;$('#lock-now').hidden=false;resolve();
    }catch{notice.textContent='The notebook could not unlock. Check the device passphrase.';}
    finally{submit.disabled=false;}
  };});
  $('#lock-now').onclick=()=>location.reload();
  const owned=async()=>Promise.all((await store(s=>s.getAll())).filter(r=>r.staffId===ctx.staff.id).map(decrypt));
  async function refresh(){
    const rows=await owned();
    $('#queue-status').textContent=rows.length+' stored on this device · '+Math.ceil(new Blob([JSON.stringify(rows)]).size/1024)+' KB'+(rows.some(r=>r.conflict)?' · Some visits need office review.':'');
    notice.textContent=(navigator.onLine?'Online':'Offline')+' · '+ctx.staff.name;
  }
  async function history(){
    try{const response=await fetch('/api/field/history');if(!response.ok)return;const rows=await response.json();
      $('#history').replaceChildren(...rows.map(r=>{const li=document.createElement('li');li.textContent=r.day+' · '+r.entry_type.replaceAll('_',' ')+' · '+r.review_status+(r.review_note?' · '+r.review_note:'');return li;}));
    }catch{}
  }
  async function sync(){
    if(syncing||!navigator.onLine)return;
    syncing=true;let message;
    try{
      for(const row of await owned()){
        const confirmation=await fetch('/api/field/mutations/'+row.mutationId);
        if(confirmation.status===401){message='Sign in again to sync your saved visits.';break;}
        if(!confirmation.ok)throw Error('Connection unavailable.');
        const previous=await confirmation.json();
        if(previous.status==='saved'||previous.status==='resolved'){await store(s=>s.delete(row.mutationId),'readwrite');continue;}
        if(row.conflict||previous.status==='conflict')continue;
        const metadata=[];
        for(const photo of row.photos){
          const uri='/api/field/uploads/'+row.mutationId+'/'+photo.id;
          const partsResponse=await fetch(uri);
          if(!partsResponse.ok)throw Error('Sign in to resume your uploads.');
          const completed=new Set(await partsResponse.json());
          const base64=photo.data.split(',')[1], size=65536, count=Math.ceil(base64.length/size);
          for(let i=0;i<count;i++){
            if(completed.has(i))continue;
            const uploaded=await fetch(uri+'/'+i,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({chunk:base64.slice(i*size,(i+1)*size)})});
            if(!uploaded.ok)throw Error('Photo upload paused. Retry when connected.');
          }
          const {data,...details}=photo;
          metadata.push({...details,parts:count});
        }
        const response=await fetch('/api/field/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...row,photos:metadata})});
        if(response.status===401){message='Your visits are saved. Sign in again to sync.';break;}
        const result=await response.json();
        if(response.status===409){row.conflict=true;const secured=await encrypt(row);await store(s=>s.put(secured),'readwrite');continue;}
        if(!response.ok){message=result.error||'Sync is pending. Your visit is still saved.';break;}
        await store(s=>s.delete(row.mutationId),'readwrite');
      }
    }catch{message='Your visits are still saved on this device. Reconnect to sync.';}
    finally{syncing=false;await refresh();if(message)notice.textContent=message;await history();}
  }
  for(const [key,list] of [['project',ctx.projects],['business',ctx.businesses]]){
    const group=document.createElement('optgroup');group.label=key==='project'?'Projects':'Businesses';
    list.forEach(i=>group.append(new Option(i.name,key+':'+i.id)));
    form.elements.target.append(group);
  }
  function date(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
  form.elements.day.value=date();form.hidden=false;
  if(!ctx.projects.length&&!ctx.businesses.length){
    $('#program-help').hidden=false;
    form.querySelector('[type=submit]').disabled=true;
  }
  $('#gps').onclick=()=>navigator.geolocation?.getCurrentPosition(p=>{geo={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy};$('#location').textContent='GPS captured · ±'+Math.round(geo.accuracy)+' m';},()=>{$('#location').textContent='GPS unavailable. Enter the village instead.';},{timeout:12000,enableHighAccuracy:true});
  form.elements.use.onchange=()=>$('#consent').hidden=form.elements.use.value!=='public';
  const canvas=$('#signature'),pen=canvas.getContext('2d');
  function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pen.beginPath();pen.moveTo(...point(e));};
  canvas.onpointermove=e=>{if(!canvas.hasPointerCapture(e.pointerId))return;pen.lineTo(...point(e));pen.stroke();signed=true;};
  canvas.onpointerup=e=>canvas.releasePointerCapture(e.pointerId);
  $('#clear-signature').onclick=()=>{pen.clearRect(0,0,canvas.width,canvas.height);signed=false;};
  async function compress(file){
    const bitmap=await createImageBitmap(file);const ratio=Math.min(1,1100/Math.max(bitmap.width,bitmap.height));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*ratio));c.height=Math.max(1,Math.round(bitmap.height*ratio));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
    const data=c.toDataURL('image/jpeg',.66);if(data.length>510000)throw Error('Choose a smaller photo.');return data;
  }
  form.onsubmit=async event=>{
    event.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
    try{
      const b=Object.fromEntries(new FormData(form)),[target,value]=String(b.target).split(':');
      if(!value)throw Error('Choose a project or business.');
      if(!geo.latitude&&geo.latitude!==0&&!b.village.trim())throw Error('Enter a village or capture GPS.');
      const photos=[],files=[...form.elements.images.files];
      if(files.length>3)throw Error('Select up to three images.');
      const people=String(b.subjects||'').split('\n').filter(s=>s.trim()).map(s=>{const [name,guardian]=s.split('|').map(x=>x.trim());return {name,minor:!!guardian,guardian};});
      if(files.length&&b.use==='public'&&(!signed||!b.signed||!people.length))throw Error('Record consent and a signature for public-use photos.');
      for(const file of files)photos.push({id:crypto.randomUUID(),kind:b.use,data:await compress(file),signed:!!b.signed,storyPermission:!!b.storyPermission,people,signature:b.use==='public'?canvas.toDataURL('image/png'):null});
      const record={clientId:crypto.randomUUID(),mutationId:crypto.randomUUID(),staffId:ctx.staff.id,pillar:target==='project'?ctx.projects.find(p=>p.id===Number(value)).pillar_id:ctx.pillars.find(p=>p.name==='Job Creation').id,
        [target]:value,kind:b.kind,day:b.day,village:b.village,note:b.note,people:b.people,employees:b.employees,hours:b.hours,revenue:b.revenue,cost:b.cost,exchange:b.exchange,photos,...geo};
      if(record.kind==='business_metrics'&&(target!=='business'||[b.employees,b.hours,b.revenue,b.cost].some(v=>v==='')))throw Error('Select a business and enter employees, hours, revenue and cost.');
      if(['school_payment','food_distribution'].includes(record.kind)&&b.people==='')throw Error('Enter people served.');
      const secured=await encrypt(record);await store(s=>s.add(secured),'readwrite');form.reset();form.elements.day.value=date();geo={};$('#location').textContent='';$('#clear-signature').click();$('#consent').hidden=true;
      await refresh();await sync();
    }catch(err){notice.textContent=err.message;}finally{button.disabled=false;}
  };
  $('#sync').onclick=sync;window.addEventListener('online',sync);window.addEventListener('offline',refresh);
  await refresh();await sync();
})().catch(()=>{document.querySelector('#connection').textContent='Device storage is unavailable. Try another browser or free up space.';});
