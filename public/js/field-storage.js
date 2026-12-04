const as64 = (bytes) => btoa(String.fromCharCode(...bytes));
const bytes64 = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

export async function openNotebook(staffId) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('srca-field-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('entries', { keyPath: 'mutationId' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const vaultName = 'srca-device-vault:' + staffId;
  const stored = () => JSON.parse(localStorage.getItem(vaultName) || 'null');
  // Legacy notebooks read numeric staff IDs as ready-to-send visits. Drafts stay in their own namespace.
  const draftOwner = 'draft:' + staffId;
  let key, vaultIv;
  function store(operation, mode = 'readonly') {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('entries', mode);
      const request = operation(transaction.objectStore('entries'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  }
  function withVaultLock(operation){
    return navigator.locks ? navigator.locks.request(vaultName,operation) : operation();
  }
  async function writeRow(row, { draft = false, expectedRevision } = {}) {
    if(!vaultIv || stored()?.iv!==vaultIv)throw Error('The phone passcode changed in another tab. Reopen the notebook before saving.');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(row))
    );
    const envelope = { staffId: draft ? draftOwner : staffId, mutationId: row.mutationId, iv, data };
    if (draft) envelope.revision = expectedRevision + 1;
    if (expectedRevision === undefined) {
      await store(entries => entries.put(envelope), 'readwrite');
    } else {
      await updateDraft(row.mutationId, expectedRevision, entries => entries.put(envelope));
    }
  }
  function updateDraft(id, expectedRevision, update) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('entries', 'readwrite');
      const entries = transaction.objectStore('entries');
      const request = entries.get(id);
      request.onsuccess = () => {
        const stored = request.result;
        if (stored ? stored.staffId !== draftOwner || stored.revision !== expectedRevision : expectedRevision !== 0) {
          transaction.abort();
          reject(Object.assign(Error('This draft changed in another tab.'), { draftConflict: true }));
          return;
        }
        update(entries);
      };
      transaction.oncomplete = resolve;
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  }
  const algorithm = {name:'AES-GCM',length:256};
  const uses = ['encrypt','decrypt'];
  async function derive(passcode,salt) {
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(passcode),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,algorithm,true,uses);
  }
  async function readKey(meta,passcode) {
    const candidate=await derive(passcode,bytes64(meta.salt));
    const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes64(meta.iv)},candidate,bytes64(meta.wrapped||meta.check));
    if(meta.wrapped)return crypto.subtle.importKey('raw',decrypted,algorithm,true,uses);
    if(new TextDecoder().decode(decrypted)!=='SRCA field v1')throw Error('Invalid passphrase');
    return candidate;
  }
  async function unlock(passcode,{version,online=false,previousPasscode}={}) {
    async function open(){
      const meta=stored();
      if(!online && meta?.version!==version)throw Error('Connect to finish updating the passcode on this phone.');
      if(meta && meta.version===version) {
        key=await readKey(meta,passcode);
      } else {
        if(!online || !version)throw Error('Connect to set up this phone.');
        // Preserve the existing data key when there are unsent visits, including legacy queues.
        const entries=await store(records=>records.getAll());
        const hasLockedVisits=meta && entries.some(row=>(row.staffId===staffId || row.staffId===draftOwner) && row.iv);
        let dataKey;
        if(hasLockedVisits){
          try{dataKey=await readKey(meta,previousPasscode || passcode);}
          catch{throw Object.assign(Error('Enter the previous passcode for the saved visits on this phone.'),{needsPrevious:true});}
        }else dataKey=await crypto.subtle.generateKey(algorithm,true,uses);
        const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
        const wrapper=await derive(passcode,salt);
        const wrapped=await crypto.subtle.encrypt({name:'AES-GCM',iv},wrapper,await crypto.subtle.exportKey('raw',dataKey));
        localStorage.setItem(vaultName,JSON.stringify({version,salt:as64(salt),iv:as64(iv),wrapped:as64(new Uint8Array(wrapped))}));
        key=dataKey;
      }
      vaultIv=stored().iv;
      for(const row of await store(records=>records.getAll()))if(row.staffId===staffId && !row.iv)await writeRow(row);
    }
    await withVaultLock(async()=>{
      const attemptKey=vaultName+':attempts';
      const attempts=JSON.parse(localStorage.getItem(attemptKey)||'null');
      const failures=attempts?.until>Date.now()?attempts.count:0;
      if(!online && failures>=8)throw Error('Too many passcode attempts. Try again in 15 minutes.');
      try{
        await open();
        localStorage.removeItem(attemptKey);
      }catch(err){
        if(!online && err.name==='OperationError'){
          localStorage.setItem(attemptKey,JSON.stringify({count:failures+1,until:Date.now()+15*60*1000}));
        }
        throw err;
      }
    });
  }
  async function rows(owner = staffId) {
    const entries = await store((records) => records.getAll());
    return Promise.all(
      entries
        .filter((row) => row.staffId === owner)
        .map(async (row) => {
          const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, key, row.data);
          const value = JSON.parse(new TextDecoder().decode(data));
          if (owner === draftOwner) value.revision = row.revision;
          return value;
        })
    );
  }
  return {
    exists: () => Boolean(stored()),
    unlock,
    rows: () => rows(),
    drafts: () => rows(draftOwner),
    saveDraft: (row, expectedRevision) => withVaultLock(() => writeRow(row, { draft: true, expectedRevision })),
    deleteDraft: (id, revision) => withVaultLock(() => updateDraft(id, revision, entries => entries.delete(id))),
    save: (row, expectedRevision) => withVaultLock(() => writeRow(row, { expectedRevision })),
    remove: (id) => store((entries) => entries.delete(id), 'readwrite')
  };
}

export async function sendVisit(row, notebook) {
  const confirmation = await fetch('/api/field/mutations/' + row.mutationId);
  if (!confirmation.ok) throw Error(String(confirmation.status));
  const previous = await confirmation.json();
  if (previous.status === 'saved' || previous.status === 'resolved') {
    await notebook.remove(row.mutationId);
    return true;
  }
  if (row.conflict || previous.status === 'conflict') {
    if (!row.conflict) await notebook.save({ ...row, conflict: true });
    return;
  }
  const photos = [];
  for (const { data, ...photo } of row.photos) {
    const uri = '/api/field/uploads/' + row.mutationId + '/' + photo.id;
    const response = await fetch(uri);
    if (!response.ok) throw Error(String(response.status));
    const completed = new Set(await response.json());
    const base64 = data.split(',')[1],
      size = 65536,
      parts = Math.ceil(base64.length / size);
    for (let part = 0; part < parts; part++) {
      if (completed.has(part)) continue;
      const uploaded = await fetch(uri + '/' + part, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chunk: base64.slice(part * size, (part + 1) * size) })
      });
      if (!uploaded.ok) throw Error(String(uploaded.status));
    }
    photos.push({ ...photo, parts });
  }
  const response = await fetch('/api/field/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...row, photos })
  });
  const result = await response.json();
  if (response.status === 409 && result.status === 'conflict')
    return notebook.save({ ...row, conflict: true });
  if (!response.ok || result.status !== 'saved') {
    const recordIssue = [400, 409, 422].includes(response.status);
    throw Object.assign(
      Error(recordIssue ? result.error || 'This visit needs attention.' : String(response.status)),
      { recordIssue }
    );
  }
  await notebook.remove(row.mutationId);
  return true;
}
