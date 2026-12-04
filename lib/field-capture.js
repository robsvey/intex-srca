// Server side of saving a field visit. The field app (PWA) sends visits here when the phone gets internet back,
// and the staff review queue in routes/admin.js reads what this saves. It uses the same field_entry table.
const crypto = require('node:crypto');
const { db, transaction, text, uuid, id, fail, audit } = require('./common');
const { storeEvidence } = require('./field-evidence');
const media = require('./media');

// Readable names for each kind of field visit.
const labels = {
  school_payment: 'School receipt',
  installation: 'Water installation',
  water_check: 'Water check',
  water_repair: 'Water repair',
  water_update: 'Water update',
  water_visit: 'Water visit',
  food_distribution: 'Food delivery',
  visit: 'Project visit',
  home_repair: 'Home repair',
  business_metrics: 'Business update',
  story: 'Field story'
};
function program(kind) {
  if (kind === 'school_payment') return 'Education';
  if (kind === 'business_metrics') return 'Job Creation';
  return 'Basic Human Needs';
}
// fieldContext() loads the lists the field app needs (projects, schools, businesses) so it works offline.
async function fieldContext() {
  const [schools, stations] = await Promise.all([
    db.query('SELECT name FROM field_school ORDER BY name'),
    db.query(
      'SELECT DISTINCT project_id,station FROM field_entry WHERE project_id IS NOT NULL AND station IS NOT NULL AND NOT superseded ORDER BY project_id,station'
    )
  ]);
  return { schools: schools.rows.map((s) => s.name), stations: stations.rows };
}
// fieldHistory() lists the visits this officer already sent in.
async function fieldHistory(staff) {
  const { rows } = await db.query(
    `SELECT f.client_uuid,f.entry_type,f.entry_date::text AS day,f.review_status,f.review_note,f.version,
    f.missing_details,f.filed,f.capture_version,f.village,f.school_name,f.family_name,f.purchase_note,f.station,
    f.note,f.pillar_id,f.project_id,f.business_id,f.business_hint,f.people_served,f.employees,f.hours_worked,f.monthly_revenue,f.operating_cost,
    f.latitude,f.longitude,f.gps_accuracy,coalesce(f.school_name,p.project_name,b.business_name,f.business_hint) target,
    (SELECT count(*)::int FROM field_entry_evidence WHERE field_entry_id=f.field_entry_id) photo_count
    FROM field_entry f LEFT JOIN project p USING(project_id) LEFT JOIN business b USING(business_id)
    WHERE f.recorded_by=$1 AND NOT f.superseded ORDER BY f.synced_at DESC LIMIT 100`,
    [staff]
  );
  return rows;
}
// If the officer added a new project in the field, create it in the project table (or reuse it if it was already sent).
async function resolveProject(c, b, pillar, village, lat, lon) {
  let project = b.project ? id(b.project) : null;
  if (b.newProject) {
    const key = uuid(b.newProject.id),
      name = text(b.newProject.name, 150),
      place = text(b.newProject.village, 120, false);
    const {
      rows: [row]
    } = await c.query(
      `INSERT INTO project(field_uuid,pillar_id,project_name,village,province,latitude,longitude,description)
      VALUES($1,$2,$3,$4,'',$5,$6,'') ON CONFLICT(field_uuid) DO UPDATE SET field_uuid=excluded.field_uuid
      RETURNING project_id`,
      [key, pillar, name, place || village, lat, lon]
    );
    project = row.project_id;
  }
  if (!project) return null;
  const {
    rows: [row]
  } = await c.query(
    'SELECT coalesce(merged_into,project_id) id FROM project WHERE project_id=$1 AND pillar_id=$2 FOR SHARE',
    [project, pillar]
  );
  if (!row) fail(400, 'Choose a project in this program.');
  return row.id;
}
// missingFields() lists details the officer still needs to fill in. Staff can't approve a report until the list is empty.
function missingFields(kind, data, photos) {
  const missing = [];
  if (!data.pillar_id) missing.push('Program');
  if (!data.village && data.latitude == null) missing.push('Location');
  if (kind === 'school_payment') {
    if (!data.school_name) missing.push('School name');
    if (!data.family_name) missing.push('Family name');
    if (!photos) missing.push('Receipt photo');
  } else if (kind === 'business_metrics') {
    if (!data.business_id) missing.push('Business match');
    for (const [key, label] of [
      ['employees', 'Employees'],
      ['hours_worked', 'Hours worked'],
      ['monthly_revenue', 'Monthly revenue']
    ]) {
      if (data[key] == null) missing.push(label);
    }
  } else if (kind === 'installation' || kind.startsWith('water_')) {
    if (!data.project_id) missing.push('Water project');
    if (kind === 'water_visit') missing.push('Water activity');
  } else if (!photos && !data.note) missing.push('Photo or note');
  return missing;
}
// captureVisit() saves one visit, all inside a transaction. Every visit starts as "pending" until staff review it.
async function captureVisit(b, staff, number, coordinate) {
  if (
    !Object.hasOwn(labels, b.kind) ||
    !/^\d{4}-\d\d-\d\d$/.test(b.day) ||
    !Number.isFinite(Date.parse(b.day)) ||
    new Date(b.day).toISOString().slice(0, 10) !== b.day
  )
    fail(400, 'Choose a valid visit and date.');
  if (
    b.newProject &&
    ![
      'installation',
      'water_check',
      'water_repair',
      'water_update',
      'water_visit',
      'visit',
      'home_repair',
      'story'
    ].includes(b.kind)
  )
    fail(400, 'Choose a project visit to add a project.');
  if (!Array.isArray(b.photos) || b.photos.length > 3) fail(400, 'Attach up to three photos.');

  const client = uuid(b.clientId),
    mutation = uuid(b.mutationId),
    // mutationId is a random id the phone makes for each save. If the phone retries after losing signal,
    // we see the same id and return the first answer instead of saving the visit twice.
    cleanup = [];
  const response = await transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [client]);
    const {
      rows: [retry]
    } = await c.query('SELECT staff_id,response FROM field_sync_request WHERE mutation_id=$1', [mutation]);
    if (retry) {
      if (retry.staff_id !== staff) fail(403, 'This visit belongs to another officer.');
      return retry.response;
    }
    const {
      rows: [original]
    } = await c.query('SELECT * FROM field_entry WHERE client_uuid=$1 FOR UPDATE', [client]);
    if (original && (original.recorded_by !== staff || original.superseded))
      fail(409, 'This visit cannot be changed.');
    const conflictVersion = original && Number(b.baseVersion) !== original.version;
    if (
      original &&
      !conflictVersion &&
      (original.review_status === 'approved' || (original.review_status !== 'rejected' && !original.missing_details.length))
    )
      fail(409, 'The office has already reviewed this version.');
    const village = text(b.village, 120, false),
      lat = coordinate(b.latitude, 90),
      lon = coordinate(b.longitude, 180);
    if ((lat == null) !== (lon == null)) fail(400, 'Check the location.');
    const pillarName = program(b.kind);
    const {
      rows: [pillar]
    } = await c.query('SELECT pillar_id FROM pillar WHERE pillar_name=$1', [pillarName]);
    let pillarId = pillar.pillar_id;
    if (b.kind === 'story' && !b.project) {
      pillarId = b.program ? id(b.program) : null;
      if (pillarId && !(await c.query('SELECT 1 FROM pillar WHERE pillar_id=$1', [pillarId])).rowCount)
        fail(400, 'Choose a program.');
      if (b.newProject && !pillarId) fail(400, 'Choose the program for this new project.');
    }
    if (b.project && !b.newProject && ['visit', 'home_repair', 'story'].includes(b.kind)) {
      const {
        rows: [target]
      } = await c.query('SELECT pillar_id FROM project WHERE project_id=$1', [id(b.project)]);
      if (target) pillarId = target.pillar_id;
    }
    const project = await resolveProject(c, b, pillarId, village, lat, lon);
    const business = b.kind === 'business_metrics' && b.business ? id(b.business) : null;
    let month;
    if (business) {
      if (!(await c.query('SELECT 1 FROM business WHERE business_id=$1', [business])).rowCount)
        fail(400, 'Unknown business.');
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        'business-month:' + business + ':' + b.day.slice(0, 7)
      ]);
      ({
        rows: [month]
      } = await c.query(
        `SELECT * FROM field_entry WHERE business_id=$1 AND entry_type='business_metrics'
        AND date_trunc('month',entry_date)=date_trunc('month',$2::date) AND client_uuid<>$3 AND NOT superseded
        ORDER BY field_entry_id LIMIT 1 FOR UPDATE`,
        [business, b.day, client]
      ));
    }
    const school = b.kind === 'school_payment' ? text(b.school, 150, false) : null;
    let schoolId = null;
    if (school) {
      const {
        rows: [row]
      } = await c.query(
        'INSERT INTO field_school(name) VALUES($1) ON CONFLICT(lower(name)) DO UPDATE SET name=field_school.name RETURNING school_id',
        [school]
      );
      schoolId = row.school_id;
    }
    const conflict = conflictVersion ? original : month;
    const correction = original && !conflict;
    const inheritReceipt = conflictVersion && original.entry_type === 'school_payment' &&
      b.kind === 'school_payment' && !b.photos.some((photo) => photo.kind === 'paper');
    const data = {
      pillar_id: pillarId,
      project_id: project,
      business_id: business,
      entry_type: b.kind,
      entry_date: b.day,
      village,
      latitude: lat,
      longitude: lon,
      gps_accuracy: number(b.accuracy, 1000000),
      people_served: number(b.people, 100000, true),
      employees: number(b.employees, 100000, true),
      hours_worked: number(b.hours, 999999),
      monthly_revenue: number(b.revenue, 999999999),
      operating_cost: number(b.cost, 999999999),
      note: text(b.note, 3000, false),
      school_id: schoolId,
      school_name: school,
      family_name: text(b.family, 120, false),
      purchase_note: text(b.purchase, 1000, false),
      station: text(b.station, 120, false),
      business_hint: text(b.businessHint, 150, false)
    };
    const {
      rows: [priorPhotos]
    } = await c.query(
      `SELECT count(*) FILTER (WHERE $2::text<>'school_payment' OR original_kind='paper')::int n,
       bool_or(original_kind='public' AND withdrawn_at IS NULL) shareable,
       EXISTS(SELECT 1 FROM story WHERE field_entry_id=$1 AND withdrawn_at IS NULL) has_story
       FROM field_entry_evidence e JOIN photo p USING(photo_id) WHERE e.field_entry_id=$1`,
      [correction || inheritReceipt ? original.field_entry_id : null, b.kind]
    );
    const missing = missingFields(
      b.kind,
      data,
      priorPhotos.n +
        (b.kind === 'school_payment' ? b.photos.filter((p) => p.kind === 'paper').length : b.photos.length)
    );
    const sensitive =
      ['installation', 'school_payment', 'business_metrics'].includes(b.kind) ||
      priorPhotos.shareable ||
      priorPhotos.has_story ||
      b.storyConsent ||
      b.photos.some((p) => p.kind === 'public');
    const filed = !sensitive && !missing.length;
    Object.assign(data, {
      missing_details: missing,
      filed,
      review_status: filed ? 'approved' : 'pending',
      public_verified: false,
      reviewed_at: null,
      reviewed_by: null,
      fee_class: null,
      payment_sbd: null,
      payment_reference: null
    });
    const keys = Object.keys(data),
      values = Object.values(data);
    let entry;
    if (correction) {
      // Keep a copy of the old version before an edit.
      await c.query('INSERT INTO field_revision(entry_id,previous_record) VALUES($1,$2)', [
        original.field_entry_id,
        original
      ]);
      ({
        rows: [entry]
      } = await c.query(
        'UPDATE field_entry SET ' +
          keys.map((k, i) => k + '=$' + (i + 1)).join(',') +
          ',capture_version=2,version=version+1,synced_at=now(),review_note=NULL WHERE field_entry_id=$' +
          (keys.length + 1) +
          ' RETURNING *',
        [...values, original.field_entry_id]
      ));
    } else {
      const insert = {
        ...data,
        client_uuid: conflictVersion ? crypto.randomUUID() : client,
        recorded_by: staff,
        capture_version: 2,
        superseded: Boolean(conflict)
      };
      ({
        rows: [entry]
      } = await c.query(
        'INSERT INTO field_entry(' +
          Object.keys(insert).join(',') +
          ') VALUES(' +
          Object.keys(insert)
            .map((_, i) => '$' + (i + 1))
            .join(',') +
          ') RETURNING *',
        Object.values(insert)
      ));
    }
    if (inheritReceipt) {
      await c.query(
        `INSERT INTO receipt_evidence_reference(field_entry_id,photo_id)
         SELECT $1,p.photo_id FROM field_entry_evidence e JOIN photo p USING(photo_id)
         WHERE e.field_entry_id=$2 AND p.original_kind='paper'`,
        [entry.field_entry_id, original.field_entry_id]
      );
    }
    await storeEvidence(c, { ...b, clientId: entry.client_uuid }, entry, data.note, staff, cleanup);
    if (correction && data.note !== original.note) {
      await c.query(
        "UPDATE story SET status='withdrawn',withdrawn_at=now() WHERE field_entry_id=$1 AND body IS DISTINCT FROM $2 AND withdrawn_at IS NULL",
        [entry.field_entry_id, data.note]
      );
    }
    await c.query('DELETE FROM field_upload_part WHERE staff_id=$1 AND mutation_id=$2', [staff, mutation]);
    let result = { status: 'saved', version: entry.version };
    if (conflict) {
      const {
        rows: [row]
      } = await c.query(
        // If the office changed the report while the officer was offline, save both versions as a conflict for staff to pick.
        `INSERT INTO entry_conflict(field_entry_id,submitted_by,base_version,submitted_data,alternative_id)
        VALUES($1,$2,$3,$4,$5) RETURNING conflict_id`,
        [
          conflict.field_entry_id,
          staff,
          conflict.version,
          {
            note: data.note,
            people: data.people_served,
            employees: data.employees,
            hours: data.hours_worked,
            revenue: data.monthly_revenue,
            cost: data.operating_cost
          },
          entry.field_entry_id
        ]
      );
      result = { status: 'conflict', version: conflict.version, conflictId: row.conflict_id };
    }
    await c.query('INSERT INTO field_sync_request VALUES($1,$2,$3,$4)', [
      mutation,
      staff,
      entry.field_entry_id,
      result
    ]);
    await audit(c, staff, correction ? 'correct' : 'sync', 'field_entry', entry.field_entry_id);
    return result;
  });
  await media.discard(cleanup).catch(() => console.error('Deferred field upload cleanup'));
  return response;
}
// The nine Solomon Islands provinces, used on the impact map and in forms.
const provinces = [
  'Central',
  'Choiseul',
  'Guadalcanal',
  'Isabel',
  'Makira-Ulawa',
  'Malaita',
  'Rennell and Bellona',
  'Temotu',
  'Western'
];
module.exports = { provinces, captureVisit, fieldContext, fieldHistory, labels };
