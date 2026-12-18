# Daymark

A one-page operations dashboard over 30 days (2026-10-01 to 2026-10-30) of usage data for eight services. It's meant to be the page an operations lead opens first each morning: what changed, what's getting worse, and what the numbers can't be trusted on.

## Run it

```bash
npm start      # http://localhost:3000
npm test       # 6 tests
```

Node 18+, no dependencies to install. (Windows PowerShell may block `npm`; use `npm.cmd start` or run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once.)

## What the page shows

- **Alert banner, computed not hardcoded.** For each service it compares the last 7 days with the 7 before, on error rate and mean p95, and flags anything at least 1.5x worse. On this data only `search` trips it: error rate 0.84% → 2.70%, p95 331 → 1,059 ms. Every other service moves by about 10% or less.
- **Three KPIs:** requests, error rate (request-weighted, with the weekly trend), and recorded spend.
- **Filters:** service and date range. With fewer than 14 days selected the trend comparison is skipped and says so, instead of comparing unequal windows.
- **Service table:** flagged services first, then by error rate. Missing latency shows as "Missing".
- **Data notes:** a plain-language line listing every change the cleaner made, so nothing is altered silently.

## Layout

| File | Role |
|---|---|
| `clean.js` | `cleanData(rows)` returns `{rows, report}`: validate, dedupe, repair mislabeled rows |
| `insights.js` | `findWorsening(rows)`: the 7-day vs prior-7-day comparison |
| `server.js` | `GET /api/usage?service=&from=&to=` returns rows, services, cleaning report and insights |
| `index.html` | The page (vanilla JS, no build step) |
| `clean.test.js`, `insights.test.js` | Tests, including ones that run against the real data file |

## Rough edges in the data and what I did

| Problem | Handling |
|---|---|
| `payments-api` on 10-12 appears twice (exact duplicate) | Deduplicated on `(date, service)` |
| A row labelled `Payments-API` on 10-19 has 588k requests and 46 ms p95, which is `web-gateway`'s profile. `web-gateway` has no row that day and `payments-api` already has one | **Not** case-folded, because that would create a second payments row. Reassigned to the one service missing that day, only when exactly one service is missing, exactly one orphan row exists, and its volume is within 0.5x-2x of that service's median. Otherwise it's excluded and reported as unresolved |
| `p95_ms` is null (media-resize 10-05, auth-api 10-15) | Kept as missing; shown as "Missing" and left out of averages, never treated as 0 |
| Negative `cost_usd` (search, 10-09) | Row kept for traffic and errors; the cost is left out of spend |

Result: 241 source rows become 240, which is 8 services x 30 days with nothing double-counted.

## Tests

- Mislabeled-row repair, including the case where the real service already has a row that day
- The real dataset cleans to exactly 240 rows, 8 services, 1 reassignment
- Worsening detection flags only the service that got worse
- Missing p95 isn't treated as zero
- Short date ranges skip the comparison
- On the real data, only `search` is flagged

## Limits and what I'd change

- The 1.5x threshold and 7-day window are constants in `insights.js`. I chose them by checking the real data, where `search` is 3.2x and the rest are within about 10%. With more history I'd use a per-service baseline instead of one global factor.
- The repair rule is deliberately narrow. If two rows were mislabeled on the same day it would refuse to guess and report them as unresolved.
- Cleaning runs at startup. With a database I'd run it at ingest and store the audit report with the data.