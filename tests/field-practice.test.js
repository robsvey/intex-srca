const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

test('practice returns an incomplete receipt and accepts a correction to the same visit with the original evidence', async () => {
  // The browser serves this standalone file as an ES module inside the CommonJS server package.
  const source = await fs.readFile(path.join(__dirname, '../public/js/field-practice.js'));
  const { practiceNotebook } = await import('data:text/javascript;base64,' + source.toString('base64'));
  const book = practiceNotebook();
  const receipt = {
    mutationId: 'first-save', clientId: 'receipt', kind: 'school_payment', day: '2026-12-03',
    school: 'Sample school', village: 'Example village', family: '', photos: [{ kind: 'paper' }]
  };

  book.save(receipt);
  assert.equal(book.history().length, 0);
  book.send(receipt);
  assert.deepEqual(book.history()[0].missing_details, ['Family name']);
  assert.equal(book.history()[0].review_status, 'rejected');

  const correction = { ...receipt, mutationId: 'second-save', family: 'Practice family', photos: [] };
  book.save(correction);
  book.send(correction);
  book.send(correction);
  const [approved] = book.history();
  assert.equal(book.rows().length, 0);
  assert.equal(book.history().length, 1);
  assert.equal(approved.client_uuid, receipt.clientId);
  assert.equal(approved.family_name, 'Practice family');
  assert.equal(approved.photo_count, 1);
  assert.equal(approved.version, 2);
  assert.equal(approved.review_status, 'approved');
  assert.deepEqual(approved.missing_details, []);
  assert.equal(practiceNotebook().history().length, 0);
});
