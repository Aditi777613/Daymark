function cleanData(data) {
  // Validate the date, service label, and request/error counts.
  const valid = data.filter((row) =>
    row &&
    /^\d{4}-\d\d-\d\d$/.test(row.date) &&
    typeof row.service === 'string' &&
    Number.isFinite(row.requests) &&
    Number.isFinite(row.errors) &&
    row.requests >= 0 &&
    row.errors >= 0 &&
    row.errors <= row.requests
  );

  // Dedupe before classifying services so repeated records do not distort counts.
  const deduped = [];
  const seen = new Set();
  let duplicateRows = 0;
  for (const row of valid) {
    const key = `${row.date}\0${row.service}`;
    if (seen.has(key)) {
      duplicateRows += 1;
      continue;
    }
    seen.add(key);
    deduped.push(row);
  }

  // Define canonical services as labels represented by at least 20 rows.
  const serviceCounts = new Map();
  for (const row of deduped) {
    serviceCounts.set(row.service, (serviceCounts.get(row.service) || 0) + 1);
  }
  const canonicalServices = new Set(
    [...serviceCounts].filter(([, count]) => count >= 20).map(([service]) => service)
  );

  // Calculate canonical request medians for the orphan-to-missing match.
  const medians = new Map();
  for (const service of canonicalServices) {
    const values = deduped
      .filter((row) => row.service === service)
      .map((row) => row.requests)
      .sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    medians.set(service, values.length % 2
      ? values[middle]
      : (values[middle - 1] + values[middle]) / 2);
  }

  // Repair only dates with exactly one missing canonical service and one orphan.
  const byDate = new Map();
  for (const row of deduped) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);
  }
  const rows = [];
  const unresolvedRows = [];
  let reassignedRows = 0;
  for (const [date, dateRows] of byDate) {
    const presentCanonical = new Set(
      dateRows.filter((row) => canonicalServices.has(row.service)).map((row) => row.service)
    );
    const missing = [...canonicalServices].filter((service) => !presentCanonical.has(service));
    const orphans = dateRows.filter((row) => !canonicalServices.has(row.service));

    if (missing.length === 1 && orphans.length === 1) {
      const orphan = orphans[0];
      const median = medians.get(missing[0]);
      if (orphan.requests >= median * 0.5 && orphan.requests <= median * 2) {
        rows.push({ ...orphan, service: missing[0] });
        reassignedRows += 1;
        rows.push(...dateRows.filter((row) => canonicalServices.has(row.service)));
        continue;
      }
    }

    rows.push(...dateRows.filter((row) => canonicalServices.has(row.service)));
    unresolvedRows.push(...orphans);
  }

  // Return usable rows with a concise audit report for excluded data.
  return {
    rows,
    report: {
      sourceRows: data.length,
      invalidRows: data.length - valid.length,
      reassignedRows,
      duplicateRows,
      unresolvedRows,
      outputRows: rows.length,
      missingP95: rows.filter((row) => !Number.isFinite(row.p95_ms)).length,
      negativeCost: rows.filter((row) => Number.isFinite(row.cost_usd) && row.cost_usd < 0).length,
    },
  };
}

module.exports = { cleanData };
