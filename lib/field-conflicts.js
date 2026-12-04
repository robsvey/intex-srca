const crypto = require('node:crypto');

const receiptFields = [
  ['school_name', 'School'], ['family_name', 'Family (private)'], ['purchase_note', 'Purchase details (private)'],
  ['people_served', 'Students covered'], ['fee_class', 'Verified purchase type'],
  ['payment_sbd', 'Verified amount (SBD)'], ['payment_reference', 'Payment reference']
];
const visitFields = [
  ['entry_type', 'Visit type'], ['entry_date', 'Visit date'], ['village', 'Village or place'],
  ['latitude', 'Latitude'], ['longitude', 'Longitude'], ['station', 'Station'],
  ['people_served', 'People served'], ['employees', 'Employees'], ['hours_worked', 'Hours worked'],
  ['monthly_revenue', 'Revenue (SBD)'], ['operating_cost', 'Operating cost (SBD)'], ['note', 'Visit note']
];

async function loadConflicts(client, conflictId = null) {
  const { rows } = await client.query(
    `SELECT x.*,to_jsonb(f) AS current,to_jsonb(a) AS alternative,
       ARRAY(SELECT e.photo_id FROM field_entry_evidence e JOIN photo p USING(photo_id)
             WHERE e.field_entry_id=f.field_entry_id AND p.original_kind='paper' ORDER BY e.photo_id) AS office_receipts,
       ARRAY(SELECT e.photo_id FROM field_entry_evidence e JOIN photo p USING(photo_id)
             WHERE e.field_entry_id=a.field_entry_id AND p.original_kind='paper' ORDER BY e.photo_id) AS field_receipts
     FROM entry_conflict x JOIN field_entry f USING(field_entry_id)
     LEFT JOIN field_entry a ON a.field_entry_id=x.alternative_id
     WHERE NOT x.resolved AND ($1::int IS NULL OR x.conflict_id=$1) ORDER BY x.created_at`, [conflictId]
  );
  return rows.map((c) => {
    const old = c.current;
    const submitted = c.submitted_data;
    const next = c.alternative || { ...old, note: submitted.note, people_served: submitted.people,
      employees: submitted.employees, hours_worked: submitted.hours, monthly_revenue: submitted.revenue,
      operating_cost: submitted.cost };
    c.receipt = old.entry_type === 'school_payment' && next.entry_type === 'school_payment' && !!c.alternative_id;
    const fields = c.receipt
      ? [...receiptFields, ...visitFields.filter(([key]) => ['entry_date','village','latitude','longitude','note'].includes(key))]
      : visitFields;
    c.differences = fields.filter(([key]) => (old[key] ?? '') !== (next[key] ?? ''))
      .map(([key, label]) => ({ label, current: old[key], field: next[key] }));
    c.sameEvidence = c.office_receipts.join(',') === c.field_receipts.join(',');
    // Bind the decision to the actual versions and private receipt sets displayed to this reviewer.
    c.reviewToken = crypto.createHash('sha256').update(JSON.stringify([
      c.field_entry_id, old.version, c.alternative_id, next.version, c.office_receipts, c.field_receipts
    ])).digest('hex');
    return c;
  });
}

module.exports = { loadConflicts };
