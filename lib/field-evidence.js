const sharp = require('sharp');
const media = require('./media');
const { fail, text, uuid } = require('./common');
async function image(data, format, max) {
  if (
    typeof data !== 'string' ||
    data.length > max * 1.4 ||
    !data.startsWith('data:image/' + format + ';base64,')
  )
    fail(400, 'Use a compressed photo or signature.');
  const raw = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  if (raw.length > max || !raw.length) fail(400, 'The image is too large or empty.');
  try {
    const pipeline = sharp(raw, { limitInputPixels: 12000000 });
    if ((await pipeline.metadata()).format !== format) fail(400, 'Invalid image.');
    return format === 'png'
      ? await pipeline.resize({ width: 500, withoutEnlargement: true }).png().toBuffer()
      : await pipeline
          .rotate()
          .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 75 })
          .toBuffer();
  } catch {
    fail(400, 'The image could not be read.');
  }
}

async function storeEvidence(c, b, entry, visitNote, staffId, cleanup) {
  const { clientId, mutationId: mutation } = b;
  let storyId = null;
  for (const pic of b.photos) {
    const photoId = uuid(pic.id),
      kind = pic.kind;
    if (!['internal', 'paper', 'public'].includes(kind))
      fail(400, 'Choose the intended use of each photograph.');
    let imageData = pic.data;
    if (pic.parts) {
      const { rows: parts } = await c.query(
        'SELECT part,payload FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2 AND photo_uuid=$3 ORDER BY part',
        [staffId, mutation, photoId]
      );
      if (
        !Number.isInteger(pic.parts) ||
        pic.parts > 12 ||
        parts.length !== pic.parts ||
        parts.some((r, i) => r.part !== i)
      )
        fail(422, 'The photo upload is incomplete. Resume sync.');
      const buffers = await Promise.all(
        parts.map((r) => media.loadPart(staffId, mutation, photoId, r.part, r.payload))
      );
      for (const part of parts) {
        const key = media.stagedKey(staffId, mutation, photoId, part.part, part.payload);
        if (key) cleanup.push(key);
      }
      imageData = 'data:image/jpeg;base64,' + Buffer.concat(buffers).toString('base64');
    }
    const bytes = await image(imageData, 'jpeg', 390000);
    if (
      kind === 'public' &&
      (pic.signed !== true || !Array.isArray(pic.people) || !pic.people.length || pic.people.length > 15)
    )
      fail(400, 'Record consent for each person before requesting publication.');
    const signature = kind === 'public' ? await image(pic.signature, 'png', 80000) : null;
    const savedPhoto = await media.savePhoto(clientId, photoId, bytes);
    const {
      rows: [photo]
    } = await c.query(
      'INSERT INTO photo(field_entry_id,file_key,file_size_kb,client_uuid,original_kind,mime_type,image_bytes,signature,caption) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING photo_id',
      [
        entry.field_entry_id,
        savedPhoto.key,
        Math.ceil(savedPhoto.size / 1024),
        photoId,
        kind,
        savedPhoto.type,
        savedPhoto.bytes,
        signature,
        text(pic.caption, 255, false)
      ]
    );
    if (
      b.captureVersion !== 2 &&
      kind === 'public' &&
      pic.storyPermission === true &&
      b.kind === 'story' &&
      !storyId
    ) {
      const draft = await c.query(
        "INSERT INTO story(field_entry_id,title,body,signed_text) VALUES($1,'Field story draft',$2,$2) RETURNING story_id",
        [entry.field_entry_id, visitNote || '']
      );
      storyId = draft.rows[0].story_id;
    }
    if (kind === 'public')
      for (const person of pic.people) {
        const {
          rows: [p]
        } = await c.query(
          'INSERT INTO consent_person(full_name,is_minor,guardian_name,signature) VALUES($1,$2,$3,$4) RETURNING person_id',
          [
            text(person.name, 100),
            !!person.minor,
            text(person.guardian, 100, !!person.minor),
            b.captureVersion === 2 ? await image(person.signature, 'png', 80000) : null
          ]
        );
        await c.query('INSERT INTO photo_consent(photo_id,person_id,consent_given_at) VALUES($1,$2,$3)', [
          photo.photo_id,
          p.person_id,
          pic.consentDay || b.day
        ]);
        if (storyId && pic.storyPermission === true)
          await c.query('INSERT INTO story_consent(story_id,person_id,consent_given_at) VALUES($1,$2,$3)', [
            storyId,
            p.person_id,
            b.day
          ]);
      }
  }

  if (b.storyConsent && b.kind !== 'school_payment' && b.captureVersion === 2) {
    const consent = b.storyConsent;
    if (
      !visitNote ||
      consent.storyText !== visitNote ||
      consent.signed !== true ||
      !Array.isArray(consent.people) ||
      !consent.people.length ||
      consent.people.length > 15
    )
      fail(400, 'Add the story, names and signed permission.');
    const signature = await image(consent.signature, 'png', 80000);
    const {
      rows: [story]
    } = await c.query(
      "INSERT INTO story(field_entry_id,title,body,signed_text,signature) VALUES($1,'Field story draft',$2,$2,$3) RETURNING story_id",
      [entry.field_entry_id, visitNote, signature]
    );
    for (const person of consent.people) {
      const {
        rows: [p]
      } = await c.query(
        'INSERT INTO consent_person(full_name,is_minor,guardian_name,signature) VALUES($1,$2,$3,$4) RETURNING person_id',
        [
          text(person.name, 100),
          !!person.minor,
          text(person.guardian, 100, !!person.minor),
          b.captureVersion === 2 ? await image(person.signature, 'png', 80000) : null
        ]
      );
      await c.query('INSERT INTO story_consent(story_id,person_id,consent_given_at) VALUES($1,$2,$3)', [
        story.story_id,
        p.person_id,
        consent.consentDay || b.day
      ]);
    }
  }
}
module.exports = { storeEvidence };
