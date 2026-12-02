async function withImage(file, action) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = source;
    });
    return action(image);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function photoControls(form, t, translate, icon, error) {
  const find = (selector) => form.querySelector(selector);
  const canvas = find('#signature'),
    pen = canvas.getContext('2d');
  const list = find('#people-list'),
    use = form.elements.use;
  let photos = [],
    signed = false,
    generation = 0,
    busy = false;
  function person() {
    const row = document.querySelector('#person-template').content.firstElementChild.cloneNode(true);
    translate(row);
    const minor = row.querySelector('.minor');
    minor.onchange = () => {
      row.querySelector('.guardian-field').hidden = !minor.checked;
    };
    row.querySelector('button').onclick = () => {
      row.remove();
      find('#add-person').disabled = false;
      find('#add-person').focus();
    };
    list.append(row);
    find('#add-person').disabled = list.children.length >= 15;
    return row;
  }
  function render() {
    find('#previews').replaceChildren(
      ...photos.map((photo, index) => {
        const row = document.createElement('li'),
          preview = document.createElement('img'),
          remove = document.createElement('button');
        preview.src = photo.data;
        preview.alt = t('Photo ', 'Foto ') + (index + 1);
        remove.type = 'button';
        remove.setAttribute('aria-label', t('Remove photo ', 'Tekemaot foto ') + (index + 1));
        remove.append(icon('close'));
        remove.onclick = () => {
          photos.splice(index, 1);
          render();
          (find('#previews button') || form.elements.images).focus();
        };
        row.append(preview, remove);
        return row;
      })
    );
    find('#photo-options').hidden = photos.length === 0;
    find('#consent').hidden = !photos.length || use.value !== 'public';
    find('#story-permission').hidden = form.elements.kind.value !== 'story';
    find('#photo-count').textContent = photos.length ? photos.length + t(' of 3 photos', ' long 3 foto') : '';
    if (!find('#consent').hidden && !list.children.length) person();
  }
  async function add(input) {
    const files = Array.from(input.files),
      current = generation;
    input.value = '';
    if (busy || !files.length) return;
    if (files.length + photos.length > 3)
      return error(t('Choose up to 3 photos.', 'Iu save susim 3 foto nomoa.'), input);
    busy = true;
    form.elements.images.disabled = form.elements.camera.disabled = true;
    try {
      const batch = [];
      for (const file of files) {
        const data = await withImage(file, (image) => {
          const ratio = Math.min(1, 1100 / Math.max(image.width, image.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(image.width * ratio));
          c.height = Math.max(1, Math.round(image.height * ratio));
          c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
          for (const quality of [0.66, 0.52, 0.38]) {
            const data = c.toDataURL('image/jpeg', quality);
            if (data.length <= 510000) return data;
          }
          throw Error();
        });
        batch.push({ id: crypto.randomUUID(), data });
      }
      if (current === generation) {
        photos.push(...batch);
        error('');
        render();
      }
    } catch {
      error(t('This photo could not open. Try a smaller photo.', 'Disfala foto no open. Traem smol foto.'));
    } finally {
      busy = false;
      form.elements.images.disabled = form.elements.camera.disabled = false;
    }
  }
  for (const input of [form.elements.camera, form.elements.images]) input.onchange = () => add(input);
  find('#add-person').onclick = () => person().querySelector('input').focus();
  use.onchange = render;
  function point(event) {
    const box = canvas.getBoundingClientRect();
    return [
      ((event.clientX - box.left) * canvas.width) / box.width,
      ((event.clientY - box.top) * canvas.height) / box.height
    ];
  }
  canvas.onpointerdown = (event) => {
    canvas.setPointerCapture(event.pointerId);
    pen.lineWidth = 2;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(...point(event));
  };
  canvas.onpointermove = (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) {
      pen.lineTo(...point(event));
      pen.stroke();
      signed = true;
    }
  };
  canvas.onpointerup = (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  function clear() {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    signed = false;
    find('#signature-file').value = '';
  }
  find('#clear-signature').onclick = clear;
  find('#signature-file').onchange = async (event) => {
    const file = event.target.files[0],
      current = generation;
    if (!file || busy) return;
    busy = true;
    try {
      await withImage(file, (image) => {
        if (current !== generation) return;
        clear();
        const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
        pen.drawImage(image, 0, 0, image.width * scale, image.height * scale);
        signed = true;
      });
    } catch {
      error(t('Choose a clear signature photo.', 'Susim klia foto blong saen.'));
    } finally {
      busy = false;
    }
  };
  function collect() {
    if (busy) throw Error(t('Wait for the photo to finish.', 'Weit smol fo foto.'));
    if (use.value !== 'public' || !photos.length)
      return photos.map((photo) => ({ ...photo, kind: use.value }));
    const people = [];
    for (const row of list.children) {
      const name = row.querySelector('.person-name'),
        minor = row.querySelector('.minor').checked,
        guardian = row.querySelector('.guardian');
      if (!name.value.trim() || (minor && !guardian.value.trim())) {
        (!name.value.trim() ? name : guardian).focus();
        throw Error(
          t(
            'Enter each name and the guardian for each child.',
            'Raetem nem blong evriwan an gadien blong evri pikinini.'
          )
        );
      }
      people.push({ name: name.value.trim(), minor, guardian: minor ? guardian.value.trim() : '' });
    }
    if (!people.length || !form.elements.signed.checked || !signed)
      throw Error(
        t('Add each person, tick permission and add a signature.', 'Adem evriwan, tikim pamis an putim saen.')
      );
    let signature = canvas.toDataURL('image/png');
    if (signature.length > 106660) {
      const smaller = document.createElement('canvas');
      smaller.width = 230;
      smaller.height = 60;
      smaller.getContext('2d').drawImage(canvas, 0, 0, 230, 60);
      signature = smaller.toDataURL('image/png');
    }
    return photos.map((photo) => ({
      ...photo,
      kind: 'public',
      people,
      signed: true,
      signature,
      storyPermission: form.elements.kind.value === 'story' && form.elements.storyPermission.checked
    }));
  }
  function reset() {
    generation++;
    photos = [];
    list.replaceChildren();
    clear();
    render();
  }
  return { collect, render, reset };
}
