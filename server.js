const http = require('http');
const fs = require('fs');
const path = require('path');
const { cleanData } = require('./clean');
const { findWorsening } = require('./insights');

const PORT = process.env.PORT || 3000;

// Clean once at startup; every request reads the cleaned rows.
const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'service-usage.json'), 'utf8'));
const { rows: cleanRows, report } = cleanData(source);
const services = [...new Set(cleanRows.map((r) => r.service))].sort();

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}

// GET /api/usage?service=&from=&to=  (dates are YYYY-MM-DD, inclusive)
function usage(params) {
  const service = params.get('service');
  const from = params.get('from');
  const to = params.get('to');
  const rows = cleanRows.filter(
    (r) => (!service || r.service === service) && (!from || r.date >= from) && (!to || r.date <= to)
  );
  return { rows, services, report, insights: findWorsening(rows) };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/usage') {
    return send(res, 200, 'application/json', JSON.stringify(usage(url.searchParams)));
  }
  if (url.pathname === '/') {
    return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  send(res, 404, 'application/json', '{"error":"not found"}');
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Dashboard at http://localhost:${PORT}`));
}

module.exports = { usage };