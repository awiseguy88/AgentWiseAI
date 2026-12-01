import { nowIso } from './time.js';
import { SCHEMA_SQLITE, SCHEMA_POSTGRES } from './schema.js';

export function createRegistry({ db, gitStore, defaultEnvironments = ['staging', 'production'], evalThreshold = 0.8 }) {
  const dbSchema = db.driver === 'postgres' ? SCHEMA_POSTGRES : SCHEMA_SQLITE;

  async function init() {
    if (db.driver === 'postgres') await db.init(dbSchema);
    else db.init(dbSchema);
    return { driver: db.driver };
  }

  // ---- bundles ----
  async function upsertBundle({ name, version, yaml, contentHash, createdBy, source = 'manual' }) {
    const existing = await getBundleVersion(name, version);
    const at = nowIso();
    if (existing) {
      await db.run(
        `UPDATE bundles SET yaml=?, content_hash=?, created_by=?, source=?, created_at=? WHERE name=? AND version=?`,
        [yaml, contentHash, createdBy, source, at, name, version]
      );
    } else {
      await db.run(
        `INSERT INTO bundles (name, version, content_hash, yaml, created_by, source, created_at) VALUES (?,?,?,?,?,?,?)`,
        [name, version, contentHash, yaml, createdBy, source, at]
      );
    }
    await createAudit({ action: 'bundle.created', name, version, contentHash, actor: createdBy, reason: 'bundle imported or edited', detail: { source } });
    return { name, version, content_hash: contentHash, source, created_at: at };
  }

  async function getBundleVersion(name, version) {
    return db.get(`SELECT * FROM bundles WHERE name=? AND version=?`, [name, version]);
  }

  async function listBundles() {
    const rows = await db.all(`SELECT name, version, content_hash, source, created_at, created_by FROM bundles ORDER BY name ASC, version ASC`);
    return rows;
  }

  // ---- releases & evals ----
  async function upsertRelease({ name, version, contentHash, source = 'manual', prNumber, commitSha, createdBy }) {
    const at = nowIso();
    const existing = await getRelease(name, version);
    if (existing) {
      await db.run(
        `UPDATE releases SET content_hash=?, source=?, pr_number=?, commit_sha=?, created_by=?, created_at=? WHERE name=? AND version=?`,
        [contentHash, source, prNumber, commitSha, createdBy, at, name, version]
      );
    } else {
      await db.run(
        `INSERT INTO releases (name, version, content_hash, source, pr_number, commit_sha, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        [name, version, contentHash, source, prNumber, commitSha, createdBy, at]
      );
    }
    return { name, version, content_hash: contentHash, source, created_at: at };
  }

  async function getRelease(name, version) {
    return db.get(`SELECT * FROM releases WHERE name=? AND version=?`, [name, version]);
  }

  async function createEval({ name, version, passed, score, threshold, summary, runner = 'ci', runId }) {
    const release = await getRelease(name, version);
    if (!release) throw new Error(`release ${name}@${version} not found`);
    const at = nowIso();
    await db.run(
      `INSERT INTO evals (release_id, passed, score, threshold, summary, runner, run_id, created_at) VALUES (?,?,?,?,?,?,?,?)`,
      [release.id, passed ? 1 : 0, score, threshold, summary, runner, runId, at]
    );
    return { name, version, passed, score, threshold, runner, run_id: runId, created_at: at };
  }

  async function latestEval(name, version) {
    const release = await getRelease(name, version);
    if (!release) return null;
    const row = await db.get(
      `SELECT * FROM evals WHERE release_id=? ORDER BY id DESC LIMIT 1`,
      [release.id]
    );
    if (!row) return null;
    return { name, version, passed: row.passed === 1, score: row.score, threshold: row.threshold, summary: row.summary, runner: row.runner, run_id: row.run_id, created_at: row.created_at };
  }

  async function hasPassingEval(name, version, threshold) {
    const evalRes = await latestEval(name, version);
    if (!evalRes) return false;
    return evalRes.passed === true && evalRes.score >= threshold;
  }

  // ---- pointers (environment) ----
  async function getPointer(environment) {
    return db.get(`SELECT * FROM pointers WHERE environment=?`, [environment]);
  }

  async function upsertPointer({ environment, name, version, contentHash, updatedBy, reason }) {
    const at = nowIso();
    const existing = await getPointer(environment);
    if (existing) {
      await db.run(
        `UPDATE pointers SET name=?, version=?, content_hash=?, previous_name=?, previous_version=?, previous_content_hash=?, updated_by=?, updated_at=?, reason=? WHERE environment=?`,
        [name, version, contentHash, existing.name, existing.version, existing.content_hash, updatedBy, at, reason, environment]
      );
    } else {
      await db.run(
        `INSERT INTO pointers (environment, name, version, content_hash, previous_name, previous_version, previous_content_hash, updated_by, updated_at, reason) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [environment, name, version, contentHash, null, null, null, updatedBy, at, reason]
      );
    }
    await db.run(
      `INSERT INTO pointer_history (environment, name, version, content_hash, action, actor, reason, created_at) VALUES (?,?,?,?,?,?,?,?)`,
      [environment, name, version, contentHash, 'pointer', updatedBy, reason, at]
    );
    return getPointer(environment);
  }

  async function getPointerHistory(environment) {
    return db.all(`SELECT * FROM pointer_history WHERE environment=? ORDER BY id DESC`, [environment]);
  }

  // ---- audit ----
  async function createAudit({ action, environment, name, version, contentHash, actor, reason, detail } = {}) {
    const at = nowIso();
    const detailText = detail !== undefined ? JSON.stringify(detail) : null;
    await db.run(
      `INSERT INTO audit_log (action, environment, name, version, content_hash, actor, reason, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [action, environment, name, version, contentHash, actor, reason, detailText, at]
    );
    return { action, environment, name, version, content_hash: contentHash, actor, reason, detail, created_at: at };
  }

  async function listAudit(limit = 50) {
    return db.all(`SELECT * FROM audit_log ORDER BY id DESC LIMIT ?`, [limit]);
  }

  // ---- promotion ----
  async function promote({ environment, name, version, actor, reason, threshold }) {
    const bundle = await getBundleVersion(name, version);
    if (!bundle) throw { status: 404, message: `bundle ${name}@${version} not found` };
    const release = await getRelease(name, version);
    if (!release) throw { status: 404, message: `release ${name}@${version} not found; import evals first` };
    const thr = threshold !== undefined ? threshold : (bundle.policy?.eval_threshold ?? evalThreshold);
    const gate = await hasPassingEval(name, version, thr);
    if (!gate) {
      throw { status: 400, message: `promotion blocked: release ${name}@${version} has no passing eval (threshold ${thr})` };
    }
    const before = await getPointer(environment);
    await upsertPointer({ environment, name, version, contentHash: bundle.content_hash, updatedBy: actor, reason });
    const after = await getPointer(environment);
    await createAudit({ action: 'promote', environment, name, version, contentHash: bundle.content_hash, actor, reason, detail: { before: before ? { name: before.name, version: before.version, content_hash: before.content_hash } : null } });
    return { environment, pointer: after, previous: before ? { name: before.name, version: before.version, content_hash: before.content_hash } : null, content_hash: bundle.content_hash, gate_passed: true, threshold: thr };
  }

  async function rollback({ environment, actor, reason }) {
    const current = await getPointer(environment);
    if (!current) throw { status: 409, message: `no active pointer for ${environment}` };
    if (!current.previous_content_hash) throw { status: 409, message: `no previous pointer to roll back to for ${environment}` };
    const restoredName = current.previous_name;
    const restoredVersion = current.previous_version;
    const restoredHash = current.previous_content_hash;
    const bundle = await getBundleVersion(restoredName, restoredVersion);
    if (!bundle) throw { status: 409, message: `restored bundle ${restoredName}@${restoredVersion} not found` };
    const before = { name: current.name, version: current.version, content_hash: current.content_hash };
    // restore previous pointer; the current pointer becomes the new "previous" so repeated rollback toggles back
    await upsertPointer({ environment, name: restoredName, version: restoredVersion, contentHash: restoredHash, updatedBy: actor, reason });
    const after = await getPointer(environment);
    await createAudit({ action: 'rollback', environment, name: restoredName, version: restoredVersion, contentHash: restoredHash, actor, reason, detail: { before, after: { name: after.name, version: after.version, content_hash: after.content_hash } } });
    return { environment, restored: { name: restoredName, version: restoredVersion, content_hash: restoredHash }, previous: before, content_hash: restoredHash };
  }

  // ---- import (webhook / CI upload) ----
  async function importBundle({ bundleYaml, createdBy, source = 'webhook', prNumber, commitSha, actor }) {
    const { parseBundleYaml, computeContentHash } = await import('./bundle.js');
    const parsed = parseBundleYaml(bundleYaml);
    const contentHash = computeContentHash(parsed);
    const { name, version } = parsed.metadata;
    await upsertBundle({ name, version, yaml: bundleYaml, contentHash, createdBy, source });
    await upsertRelease({ name, version, contentHash, source, prNumber, commitSha, createdBy });
    await createAudit({ action: 'import', environment: undefined, name, version, contentHash, actor: actor || createdBy, reason: 'bundle imported via PR/webhook', detail: { pr: prNumber, commit: commitSha } });
    return { name, version, content_hash: contentHash, release: { name, version, source }, audit: { action: 'import', actor: actor || createdBy } };
  }

  return { init, upsertBundle, getBundleVersion, listBundles, upsertRelease, getRelease, createEval, latestEval, hasPassingEval, getPointer, upsertPointer, getPointerHistory, createAudit, listAudit, promote, rollback, importBundle };
}
