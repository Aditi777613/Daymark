const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cleanData } = require('./clean');
const { findWorsening } = require('./insights');

// Builds `days` of rows for one service with a simple error-rate / p95 pattern.
function series(service, days, errorFor, p95For) {
  return Array.from({ length: days }, (_, i) => ({
    date: `2026-10-${String(i + 1).padStart(2, '0')}`,
    service,
    region: 'ap-south-1',
    requests: 1000,
    errors: errorFor(i),
    p95_ms: p95For(i),
    cost_usd: 1,
  }));
}

test('flags only the service whose error rate and p95 jumped', () => {
  const rows = [
    ...series('steady', 14, () => 10, () => 100),
    ...series('worse', 14, (i) => (i < 7 ? 10 : 40), (i) => (i < 7 ? 100 : 400)),
  ];
  const { alerts } = findWorsening(rows);
  assert.deepEqual(alerts.map((a) => a.service), ['worse']);
  assert.equal(alerts[0].errorWorse, true);
  assert.equal(alerts[0].latencyWorse, true);
});

test('missing p95 values are ignored, not treated as zero', () => {
  const rows = series('svc', 14, () => 10, (i) => (i % 2 ? null : 100));
  assert.deepEqual(findWorsening(rows).alerts, []);
});

test('skips the comparison when fewer than 14 days are selected', () => {
  const result = findWorsening(series('svc', 10, () => 10, () => 100));
  assert.equal(result.skipped, true);
  assert.deepEqual(result.alerts, []);
});

test('on the real data, search is the only service flagged', () => {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'service-usage.json'), 'utf8'));
  const { alerts } = findWorsening(cleanData(source).rows);
  assert.deepEqual(alerts.map((a) => a.service), ['search']);
});