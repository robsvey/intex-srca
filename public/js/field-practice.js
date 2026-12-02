// Practice data lives only in this document. No staff records, storage or API calls.
export function practiceNotebook() {
  const waiting = new Map(),
    sent = [];
  const context = {
    staff: { id: 0 },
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
    save: (row) => waiting.set(row.mutationId, row),
    send(row) {
      if (!waiting.delete(row.mutationId)) return;
      sent.unshift({ day: row.day, entry_type: row.kind, review_status: 'pending' });
    },
    history: () => sent
  };
}
