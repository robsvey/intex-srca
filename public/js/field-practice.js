// Practice data lives only in this document. No staff records, storage or API calls.
export function practiceNotebook() {
  const waiting = new Map(), drafts = new Map(),
    sent = [];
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
      sent.unshift({
        day: row.day,
        entry_type: row.kind,
        review_status: 'pending',
        target: row.school || row.newProject?.name,
        village: row.village,
        filed: ['food_distribution', 'water_repair', 'water_check', 'visit'].includes(row.kind)
      });
    },
    history: () => sent
  };
}
