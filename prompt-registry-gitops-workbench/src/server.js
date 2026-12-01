import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, SCHEMA_SQLITE, SCHEMA_POSTGRES } from './db.js';
import { createRegistry } from './registry.js';
import { parseBundleYaml, computeContentHash, validateBundle } from './bundle.js';
import { initRepo } from './git-store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const BUNDLE_DIR = process.env.BUNDLE_DIR || path.join(__dirname, '..', 'data', 'bundles');

export function createServer({ db, registry } = {}) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const servedDb = db || createDb({ dbPath: path.join(__dirname, '..', 'data', 'app.db') });
  const reg = registry || createRegistry({ db: servedDb });

  let started = false;

  async function ensure() {
    if (!started) {
      await reg.init();
      await initRepo(BUNDLE_DIR);
      started = true;
    }
  }

  app.get('/api/health', async (_req, res) => {
    await ensure();
    res.json({ status: 'ok', service: 'prompt-registry-gitops-workbench', driver: servedDb.driver });
  });

  // ----- bundles -----
  app.get('/api/bundles', async (_req, res) => {
    await ensure();
    const rows = await reg.listBundles();
    res.json(rows);
  });

  app.post('/api/bundles/import', async (req, res, next) => {
    await ensure();
    try {
      const { yaml, created_by: createdBy, source = 'webhook', pr_number: prNumber, commit_sha: commitSha, actor } = req.body || {};
      if (!yaml) return res.status(400).json({ error: 'yaml required' });
      const { name, version, content_hash } = await reg.importBundle({
        bundleYaml: yaml, createdBy, source, prNumber, commitSha, actor
      });
      res.status(201).json({ name, version, content_hash: content_hash });
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/bundles/:name/:version', async (req, res, next) => {
    await ensure();
    try {
      const b = await reg.getBundleVersion(req.params.name, req.params.version);
      if (!b) return res.status(404).json({ error: 'bundle not found' });
      res.json(b);
    } catch (e) { next(e); }
  });

  app.post('/api/bundles/:name/:version/edit', async (req, res, next) => {
    await ensure();
    try {
      const { yaml, actor, source = 'manual' } = req.body || {};
      if (!yaml) return res.status(400).json({ error: 'yaml required' });
      const parsed = parseBundleYaml(yaml);
      const contentHash = computeContentHash(parsed);
      const errors = validateBundle(parsed);
      if (errors.length) return res.status(400).json({ error: 'invalid bundle', details: errors });
      await reg.upsertBundle({ name: parsed.metadata.name, version: parsed.metadata.version, yaml, contentHash, createdBy: actor || 'user', source });
      res.json({ name: parsed.metadata.name, version: parsed.metadata.version, content_hash: contentHash });
    } catch (e) { next(e); }
  });

  // ----- releases & evals -----
  app.post('/api/releases/:name/:version/eval', async (req, res, next) => {
    await ensure();
    try {
      const { passed, score, threshold, summary, runner = 'ci', run_id: runId } = req.body || {};
      const r = await reg.createEval({ name: req.params.name, version: req.params.version, passed: Boolean(passed), score, threshold, summary, runner, runId });
      res.json(r);
    } catch (e) { next(e); }
  });

  app.get('/api/releases/:name/:version/eval', async (req, res, next) => {
    await ensure();
    try {
      const r = await reg.latestEval(req.params.name, req.params.version);
      res.json(r || { passed: false });
    } catch (e) { next(e); }
  });

  // ----- pointers -----
  app.get('/api/pointers/:environment', async (req, res, next) => {
    await ensure();
    try {
      const p = await reg.getPointer(req.params.environment);
      res.json(p || { environment: req.params.environment });
    } catch (e) { next(e); }
  });

  app.post('/api/pointers/:environment/promote', async (req, res, next) => {
    await ensure();
    try {
      const { name, version, actor, reason, threshold } = req.body || {};
      if (!name || !version || !actor) return res.status(400).json({ error: 'name, version, actor required' });
      const result = await reg.promote({ environment: req.params.environment, name, version, actor, reason, threshold });
      res.json(result);
    } catch (e) { next(e); }
  });

  app.post('/api/pointers/:environment/rollback', async (req, res, next) => {
    await ensure();
    try {
      const { actor, reason } = req.body || {};
      if (!actor) return res.status(400).json({ error: 'actor required' });
      const result = await reg.rollback({ environment: req.params.environment, actor, reason });
      res.json(result);
    } catch (e) { next(e); }
  });

  app.get('/api/pointers/:environment/history', async (req, res, next) => {
    await ensure();
    try {
      const rows = await reg.getPointerHistory(req.params.environment);
      res.json(rows);
    } catch (e) { next(e); }
  });

  // ----- audit -----
  app.get('/api/audit', async (_req, res) => {
    await ensure();
    const limit = Number(_req.query.limit || 50);
    const rows = await reg.listAudit(limit);
    res.json(rows);
  });

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use((err, _req, res, _next) => {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: err ? err.message : 'internal error' });
  });

  return { app, serve: (port = PORT) => new Promise((resolve) => {
    const s = app.listen(port, '0.0.0.0', () => resolve(s));
  }) };
}

if (process.argv[1] && (process.argv[1] === fileURLToPath(import.meta.url) || process.argv[1].endsWith('src/server.js'))) {
  const { app, serve } = createServer();
  serve().then((s) => {
    console.log(`prompt-registry-gitops-workbench listening on :${s.address().port}`);
  });
}
