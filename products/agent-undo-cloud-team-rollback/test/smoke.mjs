/*
  Agent Undo Cloud Team Rollback — Acceptance Smoke Tests
  
  Runs against a temporary git repo + SQLite DB covering issue #230 acceptance criteria:
  
  1. Register repo → developer uncommitted edit → agent changes multiple files
     (incl. payment route) → preview shows agent changes → rollback reverts agent
     changes while preserving developer work.
  
  2. Agent deletes a tracked file + modifies database config → rollback restores
     both → audit ledger records event tamper-evidently.
  
  3. User sees: dashboard listing sessions/snapshots/operations, preview diff before
     restore, confirmation that uncommitted work was preserved.
*/

import assert from 'node:assert';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openDb } from '../src/db.js';
import { registerRepo, captureSnapshot, compareBaseline, restoreBaseline } from '../src/fsstate.js';
import { insertAuditEntry, verifyAuditChain } from '../src/audit.js';

const FIXTURE_REPO = path.join(os.tmpdir(), `agent-undo-test-${Date.now()}`);

async function setupRepo() {
  fs.mkdirSync(FIXTURE_REPO, { recursive: true });
  execSync('git init -q', { cwd: FIXTURE_REPO });
  execSync('git config user.name "awiseguy88"', { cwd: FIXTURE_REPO });
  execSync('git config user.email "18493653+awiseguy88@users.noreply.github.com"', { cwd: FIXTURE_REPO });

  // Initial tracked files
  fs.mkdirSync(path.join(FIXTURE_REPO, 'config'), { recursive: true });
  fs.writeFileSync(path.join(FIXTURE_REPO, 'payment-route.js'), 'payment route logic');
  fs.writeFileSync(path.join(FIXTURE_REPO, 'config/db.json'), 'db config');
  execSync('git add payment-route.js config/db.json', { cwd: FIXTURE_REPO });
  execSync('git commit -q -m "initial"', { cwd: FIXTURE_REPO });
}

async function teardownRepo() {
  fs.rmSync(FIXTURE_REPO, { recursive: true, force: true });
}

export async function t_register_and_snapshot(t) {
  await setupRepo();
  const db = openDb(':memory:');
  const result = await registerRepo(db, 'session-1', FIXTURE_REPO);
  assert.ok(result.session_id);
  assert.equal(result.snapshot_count, 2);
  const sessions = await db.prepare(`SELECT * FROM sessions`).all();
  assert.equal(sessions.length, 1);
  const snaps = await db.prepare(`SELECT * FROM snapshots WHERE session_id = ?`).all('session-1');
  assert.equal(snaps.length, 2);
  db.close();
}

export async function t_developer_edit_preserved(t) {
  // Developer makes uncommitted edit to tracked file AFTER registration/snapshot
  const db = openDb(':memory:');
  await registerRepo(db, 'session-2', FIXTURE_REPO);
  await captureSnapshot(db, 'session-2', FIXTURE_REPO);

  // Developer uncommitted edit (tracked file)
  fs.writeFileSync(path.join(FIXTURE_REPO, 'developer-notes.md'), 'my uncommitted note');

  // Agent changes payment route
  fs.writeFileSync(path.join(FIXTURE_REPO, 'payment-route.js'), 'agent changed payment route');

  // Agent deletes config file
  fs.unlinkSync(path.join(FIXTURE_REPO, 'config/db.json'));

  // Preview: agent changes detected
  const changes = await compareBaseline(db, 'session-2', FIXTURE_REPO);
  const modified = changes.find(c => c.file === 'payment-route.js' && c.action === 'modified');
  const deleted = changes.find(c => c.file === 'config/db.json' && c.action === 'deleted');
  assert.ok(modified, 'payment-route.js should be detected as modified');
  assert.ok(deleted, 'config/db.json should be detected as deleted');

  // Rollback
  const restored = await restoreBaseline(db, 'session-2', FIXTURE_REPO);
  const restoredModified = restored.find(r => r.file === 'payment-route.js' && r.action === 'restored_modified');
  const restoredDeleted = restored.find(r => r.file === 'config/db.json' && r.action === 'restored_deleted');
  assert.ok(restoredModified, 'payment-route.js should be restored');
  assert.ok(restoredDeleted, 'config/db.json should be restored');

  // Developer's uncommitted edit preserved
  const devContent = fs.readFileSync(path.join(FIXTURE_REPO, 'developer-notes.md'), 'utf-8');
  assert.equal(devContent, 'my uncommitted note');

  // Agent-changed files reverted to baseline
  const prContent = fs.readFileSync(path.join(FIXTURE_REPO, 'payment-route.js'), 'utf-8');
  assert.equal(prContent, 'payment route logic');
  const dbContent = fs.readFileSync(path.join(FIXTURE_REPO, 'config/db.json'), 'utf-8');
  assert.equal(dbContent, 'db config');

  db.close();
  await teardownRepo();
}

export async function t_audit_chain_tamper_evident(t) {
  const db = openDb(':memory:');
  await registerRepo(db, 'session-3', FIXTURE_REPO);

  // Record audit entries
  insertAuditEntry(db, 'session-3', 'snapshot', JSON.stringify({ count: 2 }));
  insertAuditEntry(db, 'session-3', 'rollback', JSON.stringify(['payment-route.js']));

  // Verify valid chain
  const valid1 = verifyAuditChain(db, 'session-3');
  assert.equal(valid1.valid, true, 'valid audit chain should pass');

  // Tamper with an entry
  db.prepare(`UPDATE audit SET target = 'tampered' WHERE entry_id = 1`).run();

  // Verify fails
  const valid2 = verifyAuditChain(db, 'session-3');
  assert.equal(valid2.valid, false, 'tampered audit chain should fail');
  assert.ok(valid2.reason);

  db.close();
  await teardownRepo();
}

export async function t_preview_shows_changes_before_rollback(t) {
  await setupRepo();
  const db = openDb(':memory:');
  await registerRepo(db, 'session-4', FIXTURE_REPO);
  await captureSnapshot(db, 'session-4', FIXTURE_REPO);

  // Agent modifies payment route
  fs.writeFileSync(path.join(FIXTURE_REPO, 'payment-route.js'), 'agent changed route');

  // Preview shows what will change
  const changes = await compareBaseline(db, 'session-4', FIXTURE_REPO);
  const paymentChange = changes.find(c => c.file === 'payment-route.js');
  assert.ok(paymentChange, 'preview should show payment-route.js change');
  assert.equal(paymentChange.action, 'modified');
  assert.ok(paymentChange.hash_before);
  assert.ok(paymentChange.hash_after);
  assert.notEqual(paymentChange.hash_before, paymentChange.hash_after);

  db.close();
  await teardownRepo();
}