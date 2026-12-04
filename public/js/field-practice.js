// Practice data lives only in this document. No staff records, storage or API calls.
export function practiceNotebook() {
  const waiting = new Map(), drafts = new Map(),
    sent = new Map();
  const context = {
    staff: { id: 0 },
    schools: [],
    pillars: [
      { id: 1, name: 'Education' },
      { id: 2, name: 'Basic Human Needs' },
      { id: 3, name: 'Job Creation' }
    ],
    projects: [
      { id: 1, pillar_id: 1, name: 'School fees · Skul fi' },
      { id: 2, pillar_id: 2, name: 'Water tanks · Tangki wata' },
      { id: 3, pillar_id: 2, name: 'Food support · Kaikai' }
    ],
    businesses: [{ id: 1, name: 'Village shop · Stoa blong vilij' }]
  };
  return {
    context,
    rows: () => Array.from(waiting.values()),
    drafts: () => Array.from(drafts.values()),
    saveDraft: (row, revision) => drafts.set(row.mutationId, { ...row, revision: revision + 1 }),
    deleteDraft: (id) => drafts.delete(id),
    save(row) {
      drafts.delete(row.mutationId);
      waiting.set(row.mutationId, row);
    },
    send(row) {
      if (!waiting.delete(row.mutationId)) return;
      if (row.school && !context.schools.includes(row.school)) context.schools.push(row.school);
      if (row.newProject && !context.projects.some((p) => p.field_uuid === row.newProject.id))
        context.projects.push({
          id: context.projects.length + 1,
          field_uuid: row.newProject.id,
          name: row.newProject.name,
          village: row.newProject.village,
          pillar_id: 2
        });
      const previous = sent.get(row.clientId);
      const photos = row.photos || [];
      const receiptCount = (previous?.receipt_count || 0) + photos.filter(photo => photo.kind === 'paper').length;
      const school = row.kind === 'school_payment';
      const missing = [];
      if (school) {
        if (!row.school) missing.push('School name');
        if (!row.family) missing.push('Family name');
        if (!row.village && row.latitude == null) missing.push('Location');
        if (!receiptCount) missing.push('Receipt photo');
      }
      const project = context.projects.find(item => String(item.id) === String(row.project));
      const business = context.businesses.find(item => String(item.id) === String(row.business));
      const record = {
        client_uuid: row.clientId,
        version: (previous?.version || 0) + 1,
        day: row.day,
        entry_type: row.kind,
        review_status: school ? (missing.length ? 'rejected' : 'approved') : 'pending',
        missing_details: missing,
        target: row.school || row.newProject?.name || project?.name || business?.name || row.businessHint,
        village: row.village,
        latitude: row.latitude,
        longitude: row.longitude,
        gps_accuracy: row.accuracy,
        school_name: row.school,
        family_name: row.family,
        purchase_note: row.purchase,
        people_served: row.people,
        photo_count: (previous?.photo_count || 0) + photos.length,
        receipt_count: receiptCount,
        filed: ['food_distribution', 'water_repair', 'water_check', 'visit'].includes(row.kind)
      };
      // Updating the same visit keeps corrections together and moves its review to the top.
      sent.delete(row.clientId);
      sent.set(row.clientId, record);
    },
    history: () => Array.from(sent.values()).reverse()
  };
}

// Generate an illustrative receipt locally so the exercise also works without a camera.
export function sampleReceipt(t) {
  const paper = document.createElement('canvas');
  paper.width = 400;
  paper.height = 450;
  const pen = paper.getContext('2d');
  pen.fillStyle = '#fffef9';
  pen.fillRect(0, 0, paper.width, paper.height);
  pen.fillStyle = '#173b32';
  pen.font = 'bold 29px sans-serif';
  pen.fillText(t('Practice receipt', 'Risit blong praktis'), 28, 58);
  pen.font = '22px sans-serif';
  pen.fillText(t('Sample School', 'Skul blong praktis'), 28, 112);
  pen.fillText(t('Registration fee', 'Skul fi'), 28, 169);
  pen.fillRect(28, 204, 342, 2);
  pen.fillText('SBD 20.00', 28, 249);
  pen.font = '17px sans-serif';
  pen.fillText(t('Training example only', 'Blong praktis nomoa'), 28, 380);
  return paper.toDataURL('image/jpeg', .8);
}
