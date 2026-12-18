// Finds services that got worse: last N days vs the N days before that.
// Works on already-cleaned rows, so null p95 values are simply skipped.

const WINDOW_DAYS = 7;
const WORSE_FACTOR = 1.5; // flag when a metric is at least 1.5x its previous value

function errorRate(rows) {
  const requests = rows.reduce((sum, r) => sum + r.requests, 0);
  const errors = rows.reduce((sum, r) => sum + r.errors, 0);
  return requests > 0 ? errors / requests : null;
}

function meanP95(rows) {
  const values = rows.map((r) => r.p95_ms).filter(Number.isFinite);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

// Splits the selected data into "recent" and "prior" windows by distinct dates.
// Returns null when there are not enough days to compare fairly.
function splitWindows(rows, windowDays = WINDOW_DAYS) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (dates.length < windowDays * 2) return null;
  const recent = new Set(dates.slice(-windowDays));
  const prior = new Set(dates.slice(-windowDays * 2, -windowDays));
  return {
    recent: rows.filter((r) => recent.has(r.date)),
    prior: rows.filter((r) => prior.has(r.date)),
    recentFrom: dates[dates.length - windowDays],
    priorFrom: dates[dates.length - windowDays * 2],
  };
}

function findWorsening(rows, { windowDays = WINDOW_DAYS, factor = WORSE_FACTOR } = {}) {
  const windows = splitWindows(rows, windowDays);
  if (!windows) return { skipped: true, alerts: [], overall: null };

  const services = [...new Set(rows.map((r) => r.service))].sort();
  const alerts = [];

  for (const service of services) {
    const recent = windows.recent.filter((r) => r.service === service);
    const prior = windows.prior.filter((r) => r.service === service);
    const errNow = errorRate(recent);
    const errBefore = errorRate(prior);
    const p95Now = meanP95(recent);
    const p95Before = meanP95(prior);

    const errorWorse = errNow !== null && errBefore > 0 && errNow >= errBefore * factor;
    const latencyWorse = p95Now !== null && p95Before > 0 && p95Now >= p95Before * factor;

    if (errorWorse || latencyWorse) {
      alerts.push({
        service,
        errorWorse,
        latencyWorse,
        errorRate: { before: errBefore, now: errNow },
        p95: { before: p95Before, now: p95Now },
      });
    }
  }

  return {
    skipped: false,
    alerts,
    overall: {
      errorRate: { before: errorRate(windows.prior), now: errorRate(windows.recent) },
      recentFrom: windows.recentFrom,
      priorFrom: windows.priorFrom,
    },
  };
}

module.exports = { findWorsening, errorRate, meanP95, splitWindows, WINDOW_DAYS, WORSE_FACTOR };