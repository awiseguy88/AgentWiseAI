#!/usr/bin/env node
/*
  agent-undo server - Express + SQLite web service
  Localhost dashboard for listing sessions, snapshots, previewing diffs,
  triggering rollbacks, and viewing the tamper-evident audit ledger.
*/

const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DEFAULT_PORT = 4173;
const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'app.db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const EMPTY_HASH = crypto.createHash('sha256').update('').digest('hex');

// ---- SQLite connection (db.js creates parent dir) ----
const dbMod = require('./db');
const db = dbMod.openDb(DEFAULT_DB_PATH);

// ---- fsstate module (snapshot / compare / restore) ----
const fsstate = require('./fsstate');

// ---- Audit helpers (hash-chain) ----
function hashEntry(prevHash, sessionId, opType, target, createdAt) {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${sessionId}|${opType}|${target}|${createdAt}`)
    .digest('hex');
}

function insertAuditEntry(sessionId, opType, target) {
  const createdAt = new Date().toISOString();
  const lastRow = db
    .prepare(`SELECT entry_hash FROM audit WHERE session_id = ? ORDER BY entry_id DESC LIMIT 1`)
    .get(sessionId);
  const prevHash = lastRow ? lastRow.entry_hash : EMPTY_HASH;
  const entryHash = hashEntry(prevHash, sessionId, opType, target, createdAt);
  db.prepare(
    `INSERT INTO audit (session_id, op_type, target, prev_hash, entry_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(sessionId, opType, target, prevHash, entryHash, createdAt);
  return entryHash;
}

function verifyAuditChain(sessionId) {
  const rows = db
    .prepare(
      `SELECT entry_id, session_id, op_type, target, prev_hash, entry_hash, created_at
       FROM audit WHERE session_id = ? ORDER BY entry_id`
    )
    .all(sessionId);

  if (rows.length === 0) return { valid: true };

  let expectedPrev = EMPTY_HASH;
  for (const row of rows) {
    const computed = hashEntry(
      expectedPrev,
      row.session_id,
      row.op_type,
      row.target,
      row.created_at
    );
    if (computed !== row.entry_hash || row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        reason: `hash-chain mismatch at entry ${row.entry_id}`,
        entry_id: row.entry_id,
        expected: computed,
        actual: row.entry_hash
      };
    }
    expectedPrev = row.entry_hash;
  }
  return { valid: true };
}

// ---- API Routes ----

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/sessions', (_req, res) => {
  const sessions = db
    .prepare(`SELECT session_id, repo_path, created_at FROM sessions ORDER BY created_at DESC`)
    .all();
  res.json(sessions);
});

app.get('/api/sessions/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const session = db
    .prepare(`SELECT session_id, repo_path, created_at FROM sessions WHERE session_id = ?`)
    .get(sessionId);
  if (!session) return res.status(404).json({ error: 'session not found' });
  res.json(session);
});

app.get('/api/snapshots/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const snapshots = db
    .prepare(
      `SELECT id, file_relpath, content_hash, is_deleted, created_at
       FROM snapshots WHERE session_id = ? ORDER BY id`
    )
    .all(sessionId);
  res.json(snapshots);
});

app.get('/api/diff/:sessionId', async (req, res) => {
  const { sessionId } = req.params;
  try {
    const changes = await fsstate.compareBaseline(db, sessionId, process.cwd());
    res.json(changes);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/rollback', async (req, res) => {
  const { sessionId, repoPath } = req.body;
  if (!sessionId) return res.status(400).json({ error: 'sessionId required' });
  try {
    const restored = await fsstate.restoreBaseline(db, sessionId, repoPath || process.cwd());
    insertAuditEntry(sessionId, 'rollback', JSON.stringify(restored.map(r => r.file)));
    res.json({ success: true, restored });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/audit/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const rows = db
    .prepare(
      `SELECT entry_id, op_type, target, prev_hash, entry_hash, created_at
       FROM audit WHERE session_id = ? ORDER BY entry_id`
    )
    .all(sessionId);
  res.json(rows);
});

app.get('/api/audit/:sessionId/verify', (req, res) => {
  const { sessionId } = req.params;
  res.json(verifyAuditChain(sessionId));
});

app.get('/api/operations/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const ops = db
    .prepare(`SELECT * FROM operations WHERE session_id = ? ORDER BY created_at DESC`)
    .all(sessionId);
  res.json(ops);
});

app.listen(process.env.PORT || DEFAULT_PORT, () => {
  console.log(`Agent Undo server running at http://localhost:${process.env.PORT || DEFAULT_PORT}`);
});