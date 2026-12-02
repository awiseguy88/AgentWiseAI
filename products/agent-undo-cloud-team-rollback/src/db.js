const { join, resolve } = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = resolve(__dirname, '..', 'data', 'app.db');

function openDb(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(join(dbPath, '..'), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      repo_path  TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS snapshots (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id   TEXT NOT NULL,
      file_relpath TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      content      BLOB NOT NULL,
      is_deleted   INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_snapshots_session ON snapshots(session_id);
    CREATE TABLE IF NOT EXISTS operations (
      operation_id TEXT PRIMARY KEY,
      session_id   TEXT NOT NULL,
      op_type      TEXT NOT NULL,
      target_files TEXT NOT NULL,
      created_at   TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      entry_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      op_type    TEXT NOT NULL,
      target     TEXT NOT NULL,
      prev_hash  TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_session ON audit(session_id);
  `);
  return db;
}

/** Insert a session row (idempotent). */
function upsertSession(db, sessionId, repoPath, createdAt = new Date().toISOString()) {
  db.prepare(
    `INSERT INTO sessions (session_id, repo_path, created_at) VALUES (?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET repo_path = excluded.repo_path`
  ).run(sessionId, repoPath, createdAt);
}

/** Store one snapshot row per tracked file for a session. */
function insertSnapshotRows(db, sessionId, rows) {
  const stmt = db.prepare(
    `INSERT INTO snapshots (session_id, file_relpath, content_hash, content, is_deleted, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const r of rows) {
    stmt.run(sessionId, r.file_relpath, r.content_hash, r.content, r.is_deleted ? 1 : 0, r.created_at);
  }
}

/** All baseline snapshot rows for a session. */
function getBaselineRows(db, sessionId) {
  return db
    .prepare(`SELECT id, file_relpath, content_hash, content, is_deleted FROM snapshots WHERE session_id = ? ORDER BY id`)
    .all(sessionId);
}

/** All sessions, newest first. */
function listSessions(db) {
  return db
    .prepare(`SELECT session_id, repo_path, created_at FROM sessions ORDER BY created_at DESC`)
    .all();
}

/** All operations, newest first. */
function listOperations(db, sessionId = null) {
  if (sessionId) {
    return db
      .prepare(`SELECT * FROM operations WHERE session_id = ? ORDER BY created_at DESC`)
      .all(sessionId);
  }
  return db.prepare(`SELECT * FROM operations ORDER BY created_at DESC`).all();
}

/** Hash a file's content. */
function hashContent(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

module.exports = {
  DEFAULT_DB_PATH,
  openDb,
  upsertSession,
  insertSnapshotRows,
  getBaselineRows,
  listSessions,
  listOperations,
  hashContent
};