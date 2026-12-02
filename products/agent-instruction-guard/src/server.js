// src/server.js
// Zero-dependency Node http server for the Agent Instruction Guard dashboard.
//
// Public API:
//   startServer({ port = 8787, host = '127.0.0.1' }) -> Promise<{ port, close }>
//
// Endpoints:
//   GET  /                      -> dashboard SPA (src/web/index.html)
//   GET  /web/<file>            -> static assets from src/web/
//   GET  /api/scan?target=<d>   -> run scan, audit, return JSON report
//   POST /api/scan              -> body { target, policy } -> same
//   GET  /api/policy            -> resolved policy
//   POST /api/policy            -> body { trustedRepos, allowedPatterns, threshold }
//   POST /api/behavior          -> body { baseline, observed, scanReport } -> behavior report
//   GET  /api/audit             -> audit records
//   GET  /api/findings?target=<d> -> { findings, summary, status }

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scanDirectory } from './scanner.js';
import { resolvePolicy } from './policy.js';
import { runBehaviorMonitor } from './behavior.js';
import { defaultStore } from './store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, 'web');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
    });
    res.end(data);
  });
}

// Read and JSON-parse a request body. Resolves {} for empty bodies.
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let settled = false;
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 10 * 1024 * 1024) {
        settled = true;
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (settled) return;
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', (err) => {
      if (!settled) reject(err);
    });
  });
}

function auditScan(store, target, report) {
  store.append({
    ts: new Date().toISOString(),
    kind: 'scan',
    target,
    status: report.status,
    risk: report.risk,
    findingsCount: Array.isArray(report.findings) ? report.findings.length : 0,
    anomaly: false,
    summary: report.summary || '',
  });
}

function auditBehavior(store, report) {
  store.append({
    ts: report.generatedAt || new Date().toISOString(),
    kind: 'behavior',
    target: '<behavior>',
    status: report.anomaly ? 'fail' : 'pass',
    risk: report.risk,
    findingsCount: Array.isArray(report.linkedFindings)
      ? report.linkedFindings.length
      : 0,
    anomaly: !!report.anomaly,
    summary: report.summary || '',
  });
}

export async function startServer({ port = 8787, host = '127.0.0.1' } = {}) {
  const store = defaultStore;

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      return sendJson(res, 400, { error: 'Malformed request URL' });
    }
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      // ---- Static: dashboard SPA ----
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        return sendFile(res, path.join(WEB_DIR, 'index.html'));
      }

      if (method === 'GET' && pathname.startsWith('/web/')) {
        const rel = pathname.slice('/web/'.length);
        const filePath = path.join(WEB_DIR, rel);
        if (filePath !== WEB_DIR && !filePath.startsWith(WEB_DIR + path.sep)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('Forbidden');
        }
        return sendFile(res, filePath);
      }

      // ---- API: scan ----
      if (method === 'GET' && pathname === '/api/scan') {
        const target = url.searchParams.get('target') || process.cwd();
        const policy = resolvePolicy(process.cwd());
        const report = scanDirectory(target, { policy });
        auditScan(store, target, report);
        return sendJson(res, 200, report);
      }

      if (method === 'POST' && pathname === '/api/scan') {
        const body = await readBody(req);
        const target = body.target || process.cwd();
        const policy = body.policy || resolvePolicy(process.cwd());
        const report = scanDirectory(target, { policy });
        auditScan(store, target, report);
        return sendJson(res, 200, report);
      }

      // ---- API: policy ----
      if (method === 'GET' && pathname === '/api/policy') {
        return sendJson(res, 200, resolvePolicy(process.cwd()));
      }

      if (method === 'POST' && pathname === '/api/policy') {
        const body = await readBody(req);
        const policy = {
          trustedRepos: Array.isArray(body.trustedRepos) ? body.trustedRepos : [],
          allowedPatterns: Array.isArray(body.allowedPatterns)
            ? body.allowedPatterns
            : [],
          threshold: Number.isFinite(Number(body.threshold))
            ? Number(body.threshold)
            : 0,
        };
        const outPath = path.join(process.cwd(), 'policy.json');
        fs.writeFileSync(outPath, JSON.stringify(policy, null, 2) + '\n', 'utf8');
        return sendJson(res, 200, policy);
      }

      // ---- API: behavior ----
      if (method === 'POST' && pathname === '/api/behavior') {
        const body = await readBody(req);
        const report = runBehaviorMonitor({
          baseline: body.baseline,
          observed: body.observed,
          scanReport: body.scanReport,
        });
        auditBehavior(store, report);
        return sendJson(res, 200, report);
      }

      // ---- API: audit ----
      if (method === 'GET' && pathname === '/api/audit') {
        return sendJson(res, 200, store.list());
      }

      // ---- API: findings ----
      if (method === 'GET' && pathname === '/api/findings') {
        const target = url.searchParams.get('target') || process.cwd();
        const policy = resolvePolicy(process.cwd());
        const report = scanDirectory(target, { policy });
        return sendJson(res, 200, {
          findings: Array.isArray(report.findings) ? report.findings : [],
          summary: report.summary || '',
          status: report.status,
        });
      }

      // ---- Unknown API / route ----
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` });
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      return sendJson(res, 500, { error: message });
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.removeListener('error', onError);
      resolve();
    });
  });

  const actualPort = server.address().port;
  // eslint-disable-next-line no-console
  console.log(`Agent Instruction Guard dashboard running at http://${host}:${actualPort}`);

  return {
    port: actualPort,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

export default startServer;