const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cleanData } = require('./clean');

const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'service-usage.json'), 'utf8'));

test('repairs a mislabeled orphan when another canonical service row is present', () => {
  const day = '2026-10-19';
  const fixture = [
    ...source.filter((row) => row.date !== day),
    ...source.filter((row) => row.date === day),
    { date: day, service: 'Payments-API', region: 'ap-south-1', requests: 588035, errors: 100, p95_ms: 46, cost_usd: 50 },
  ];
  const result = cleanData(fixture);
  assert.equal(result.report.reassignedRows, 1);
  assert.ok(result.rows.some((row) => row.date === day && row.service === 'web-gateway' && row.requests === 588035));
  assert.ok(result.rows.some((row) => row.date === day && row.service === 'payments-api'));
  assert.equal(result.report.unresolvedRows.length, 0);
});

test('cleans the real dataset to 240 rows and eight canonical services', () => {
  const result = cleanData(source);
  assert.equal(result.rows.length, 240);
  assert.equal(new Set(result.rows.map((row) => row.service)).size, 8);
  assert.equal(result.report.reassignedRows, 1);
  assert.ok(result.rows.some((row) => row.service === 'media-resize' && row.date === '2026-10-05' && row.p95_ms === null));
  assert.ok(result.rows.some((row) => row.service === 'search' && row.date === '2026-10-09' && row.cost_usd < 0));
});
