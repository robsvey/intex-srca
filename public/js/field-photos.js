async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.72, 0.55, 0.38]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= 510000) return data;
    }
    throw Error();
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function photoControls(form, t, translate, icon, error, changed) {
  const find = (s) => document.querySelector(s);
  const dialog = find('#permission'),
    canvas = find('#signature'),
    pen = canvas.getContext('2d');
  let photos = [],
    story = null,
    item = null,
    people = [],
    drawing = false,
    signed = false,
    busy = false,
    generation = 0;
  let removed = [], photoOrder = [], restored = null;
  const viewer = find('#photo-viewer'), frame = find('#viewer-frame'), viewerImage = find('#viewer-image');
  const zoomButton = find('#viewer-zoom');
  function zoom(on) {
    frame.classList.toggle('zoomed', on);
    zoomButton.setAttribute('aria-pressed', String(on));
    zoomButton.textContent = on ? t('Fit photo', 'Soem ful foto') : t('Zoom in', 'Mekem foto big');
    frame.scrollTo(0, 0);
  }
  zoomButton.onclick = () => zoom(!frame.classList.contains('zoomed'));
  find('#viewer-close').onclick = () => viewer.close();
  viewer.addEventListener('close', () => viewerImage.removeAttribute('src'));
  function preview(photo, number) {
    const button = document.createElement('button');
    const image = document.createElement('img');
    const label = document.createElement('span');
    const title = photo.kind === 'paper' ? t('Receipt', 'Risit') : t('Photo', 'Foto');
    button.type = 'button';
    button.className = 'photo-preview';
    button.setAttribute('aria-haspopup', 'dialog');
    image.src = photo.data;
    image.alt = '';
    label.textContent = t('View ', 'Lukim ') + title.toLowerCase() + ' ' + number;
    button.append(image, label);
    button.onclick = () => {
      find('#viewer-title').textContent = title + ' ' + number;
      viewerImage.src = photo.data;
      viewerImage.alt = title + ' ' + number;
      frame.setAttribute('aria-label', title);
      frame.style.setProperty('--photo-width', image.naturalWidth + 'px');
      zoom(false);
      viewer.showModal();
    };
    return button;
  }
  function change() {
    render();
    changed();
  }
  function clear() {
    find('#typed-signature').value = '';
    pen.clearRect(0, 0, canvas.width, canvas.height);
    signed = false;
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * canvas.width) / r.width,
      ((e.clientY - r.top) * canvas.height) / r.height
    ];
  }
  canvas.onpointerdown = (e) => {
    if (find('#typed-signature').value) clear();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    pen.lineWidth = 3;
    pen.beginPath();
    pen.moveTo(...point(e));
  };
  canvas.onpointermove = (e) => {
    if (drawing) {
      pen.lineTo(...point(e));
      pen.stroke();
      signed = true;
    }
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    drawing = false;
  };
  find('#typed-signature').oninput = (event) => {
    const signature = event.target.value.trim();
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.font = '22px sans-serif';
    pen.fillText(signature, 8, canvas.height / 2, canvas.width - 16);
    signed = Boolean(signature);
  };
  find('#clear-signature').onclick = clear;
  find('#minor').onchange = () => (find('#guardian-field').hidden = !find('#minor').checked);
  function blankSigner() {
    for (const key of ['subject-name', 'guardian']) find('#' + key).value = '';
    find('#grant').checked = find('#minor').checked = false;
    find('#guardian-field').hidden = true;
    find('#signed-list').textContent = people.map((p) => p.name).join(', ');
    find('#permission-error').textContent = '';
    clear();
  }
  function permission(photo) {
    item = photo;
    people = [...(photo?.people || (!photo ? story?.people : null) || [])];
    blankSigner();
    find('#consent-preview').hidden = !photo;
    find('#consent-preview').src = photo?.data || '';
    find('#remove-photo').hidden = !photo;
    find('#consent-scope').textContent = photo
      ? t('Share this photo publicly?', 'Serem disfala foto long pablik?')
      : t('Share this story publicly?', 'Serem disfala stori long pablik?');
    find('#consent-story').hidden = Boolean(photo);
    find('#consent-story').textContent = photo ? '' : form.elements.note.value.trim();
    dialog.showModal();
  }
  function collectSigner() {
    const name = find('#subject-name').value.trim(),
      minor = find('#minor').checked,
      guardian = find('#guardian').value.trim();
    const typed = find('#typed-signature').value.trim().toLowerCase();
    if (typed && typed !== (minor ? guardian : name).toLowerCase()) {
      find('#permission-error').textContent = t('Type the signer’s full name.', 'Raetem ful nem blong man o woman wea saen.');
      find('#typed-signature').focus();
      return false;
    }
    if (!name || !signed || !find('#grant').checked || (minor && !guardian) || people.length >= 15) {
      find('#permission-error').textContent = t(
        'Add the name, permission and signature for each person or guardian.',
        'Putim nem, pamis an saen blong evriwan o gadien.'
      );
      return false;
    }
    people.push({ name, minor, guardian: minor ? guardian : '', signature: canvas.toDataURL('image/png') });
    return true;
  }
  find('#next-signer').onclick = () => {
    if (collectSigner()) blankSigner();
  };
  find('#save-permission').onclick = () => {
    if ((!people.length || find('#subject-name').value || signed) && !collectSigner()) return;
    const day = new Date();
    const grant = {
      people: [...people],
      signature: people[0].signature,
      signed: true,
      consentDay: new Date(day - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    };
    if (item) Object.assign(item, grant, { kind: 'public' });
    else story = { ...grant, storyText: form.elements.note.value.trim() };
    dialog.close();
    change();
  };
  find('#skip-sharing').onclick = () => {
    if (item) {
      const { id, data } = item;
      Object.keys(item).forEach((k) => delete item[k]);
      Object.assign(item, { id, data, kind: 'internal' });
    } else story = null;
    dialog.close();
    change();
  };
  function addPhoto(kind, data) {
    const photo = { id: crypto.randomUUID(), data, kind };
    restored = null;
    photos.push(photo);
    photoOrder.push(photo.id);
    change();
    return photo;
  }
  function photoName(photo, number) {
    const label = photo.kind === 'paper' ? t('Receipt', 'Risit') : t('Photo', 'Foto');
    return label + ' ' + number;
  }
  function removePhoto(photo) {
    if (!photos.includes(photo)) return;
    const number = photoOrder.indexOf(photo.id) + 1;
    photos = photos.filter(current => current !== photo);
    removed.push({ photo, number });
    restored = null;
    change();
    find('#photo-recovery').lastElementChild?.querySelector('button')?.focus();
  }
  function renderRecovery() {
    const list = find('#photo-recovery');
    list.hidden = !removed.length;
    const full = photos.length >= 3;
    const confirmation = restored ? photoName(restored.photo, restored.number) + t(' restored.', ' i kambak.') : '';
    const instructions = !removed.length ? '' : full
      ? t('Remove a photo to make room before restoring one.', 'Tekemaot wanfala foto fo mekem spes fo putim nara foto bak.')
      : t('Removed from this visit. You can restore these photos before leaving.', 'Iu tekemaot olketa foto. Iu save putim bak bifoa iu lusim disfala visit.');
    find('#photo-removal').textContent = [confirmation, instructions].filter(Boolean).join(' ');
    list.replaceChildren(...removed.map(({ photo, number }) => {
      const row = document.createElement('li'), button = document.createElement('button');
      const name = photoName(photo, number);
      button.type = 'button';
      button.className = 'outline';
      button.textContent = t('Undo removal of ', 'Putim bak ') + name.toLowerCase();
      button.disabled = full;
      const visit = generation;
      button.onclick = () => {
        if (generation !== visit || photos.length >= 3 || !removed.some(entry => entry.photo === photo)) return;
        removed = removed.filter(entry => entry.photo !== photo);
        restored = { photo, number };
        photos.push(photo);
        photos.sort((a, b) => photoOrder.indexOf(a.id) - photoOrder.indexOf(b.id));
        change();
        find('#previews').children[photos.indexOf(photo)]?.querySelector('button')?.focus();
      };
      row.append(button);
      return row;
    }));
  }
  find('#remove-photo').onclick = () => {
    dialog.close();
    removePhoto(item);
  };
  function render() {
    renderRecovery();
    find('#extra-photo').hidden =
      form.elements.kind.value !== 'school_payment' || !photos.some((p) => p.kind === 'paper');
    find('#previews').replaceChildren(
      ...photos.map((photo) => {
        const number = photoOrder.indexOf(photo.id) + 1;
        const row = document.createElement('li');
        row.append(preview(photo, number));
        if (photo.kind !== 'paper') {
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.className = 'quiet';
          edit.textContent =
            photo.kind === 'public'
              ? t('Signed permission', 'Pamis wetem saen')
              : t('Office only', 'Ofis nomoa');
          edit.onclick = () => permission(photo);
          row.append(edit);
        }
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.setAttribute('aria-label', t('Remove ', 'Tekemaot ') + photoName(photo, number).toLowerCase());
        remove.append(icon('close'));
        remove.onclick = () => removePhoto(photo);
        row.append(remove);
        return row;
      })
    );
    find('#story-sign').textContent = story
      ? t('Story permission recorded', 'Pamis blong stori i sev')
      : t('Record story permission', 'Pamis fo serem stori');
  }
  for (const input of [form.elements.camera, form.elements.images, form.elements.portrait]) {
    input.onchange = async () => {
      const file = input.files[0],
        current = generation;
      input.value = '';
      if (!file || busy) return;
      if (photos.length >= 3) return error(t('Up to three photos per visit.', 'Tri foto nomoa.'));
      busy = true;
      try {
        const data = await compress(file);
        if (current !== generation) return;
        const receipt = form.elements.kind.value === 'school_payment' && input !== form.elements.portrait;
        const photo = addPhoto(receipt ? 'paper' : 'internal', data);
        if (!receipt) permission(photo);
      } catch {
        error(t('Could not open that photo.', 'Disfala foto no open.'));
      } finally {
        busy = false;
      }
    };
  }
  find('#story-sign').onclick = () => {
    if (!form.elements.note.value.trim())
      return error(
        t('Write the story before recording permission.', 'Raetem stori fastaem.'),
        form.elements.note
      );
    permission(null);
  };
  form.elements.note.addEventListener('input', () => {
    if (story && story.storyText !== form.elements.note.value.trim()) {
      story = null;
      change();
    }
  });
  return {
    render,
    preview,
    addReceipt(data) {
      if (busy) return error(t('Wait for the photo.', 'Weit fo foto.'));
      if (photos.length >= 3) return error(t('Up to three photos per visit.', 'Tri foto nomoa.'));
      addPhoto('paper', data);
    },
    processing: () => busy,
    items: () => photos,
    restore(snapshot) {
      generation++;
      photos = snapshot.photos || [];
      removed = [];
      restored = null;
      photoOrder = photos.map(photo => photo.id);
      story = snapshot.story || null;
      render();
    },
    collect() {
      if (busy) throw Error(t('Wait for the photo.', 'Weit fo foto.'));
      return photos;
    },
    storyConsent: () => story,
    reset() {
      generation++;
      photos = [];
      removed = [];
      restored = null;
      photoOrder = [];
      story = null;
      render();
    }
  };
}
