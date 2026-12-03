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
  let key;
  function store(operation, mode = 'readonly') {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('entries', mode);
      const request = operation(transaction.objectStore('entries'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  }
  async function save(row) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(row))
    );
    await store((entries) => entries.put({ staffId, mutationId: row.mutationId, iv, data }), 'readwrite');
  }
  async function unlock(passphrase) {
    const previous = stored();
    const salt = previous ? bytes64(previous.salt) : crypto.getRandomValues(new Uint8Array(16));
    const input = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const candidate = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
      input,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    if (previous) {
      const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes64(previous.iv) },
        candidate,
        bytes64(previous.check)
      );
      if (new TextDecoder().decode(data) !== 'SRCA field v1') throw Error('Invalid passphrase');
    } else {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const check = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        candidate,
        new TextEncoder().encode('SRCA field v1')
      );
      localStorage.setItem(
        vaultName,
        JSON.stringify({ salt: as64(salt), iv: as64(iv), check: as64(new Uint8Array(check)) })
      );
    }
    key = candidate;
    for (const row of await store((entries) => entries.getAll())) {
      if (row.staffId === staffId && !row.iv) await save(row);
    }
  }
  async function rows() {
    const entries = await store((records) => records.getAll());
    return Promise.all(
      entries
        .filter((row) => row.staffId === staffId)
        .map(async (row) => {
          const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, key, row.data);
          return JSON.parse(new TextDecoder().decode(data));
        })
    );
  }
  return {
    exists: () => Boolean(stored()),
    unlock,
    rows,
    save,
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
