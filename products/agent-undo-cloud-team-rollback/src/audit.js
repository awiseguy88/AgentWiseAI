/*
  Append-only audit ledger with hash-chain tamper evidence.
  Each entry's hash depends on the previous entry's hash for the same session,
  so a deliberately altered entry is detected via hash-chain mismatch.

  Schema (created here):
    audit (
      entry_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      op_type    TEXT NOT NULL,
      target     TEXT NOT NULL,
      prev_hash  TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )

  entry_hash = sha256(prev_hash | session_id | op_type | target | created_at)
  Chain start: prev_hash = sha256('') (empty-string hash).
*/

const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const EMPTY_HASH = crypto.createHash('sha256').update('').digest('hex');

function ensureAuditTable(db) {
  db.exec(`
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
}

function hashEntry(prevHash, sessionId, opType, target, createdAt) {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${sessionId}|${opType}|${target}|${createdAt}`)
    .digest('hex');
}

/** Insert a new audit entry; returns { entry_id, entry_hash, prev_hash, created_at }. */
function insertAuditEntry(db, sessionId, opType, target) {
  ensureAuditTable(db);
  const createdAt = new Date().toISOString();

  const lastRow = db
    .prepare(`SELECT entry_hash FROM audit WHERE session_id = ? ORDER BY entry_id DESC LIMIT 1`)
    .get(sessionId);
  const prevHash = lastRow ? lastRow.entry_hash : EMPTY_HASH;
  const entryHash = hashEntry(prevHash, sessionId, opType, target, createdAt);

  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO audit (session_id, op_type, target, prev_hash, entry_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(sessionId, opType, target, prevHash, entryHash, createdAt);

  return { entry_id: Number(lastInsertRowid), entry_hash: entryHash, prev_hash: prevHash, created_at: createdAt };
}

/** Verify the audit hash-chain for a session. Returns { valid, reason?, entry_id? }. */
function verifyAuditChain(db, sessionId) {
  ensureAuditTable(db);
  const rows = db
    .prepare(
      `SELECT entry_id, session_id, op_type, target, prev_hash, entry_hash, created_at
       FROM audit WHERE session_id = ? ORDER BY entry_id`
    )
    .all(sessionId);

  if (rows.length === 0) return { valid: true, reason: 'no entries' };

  let expectedPrev = EMPTY_HASH;
  for (const row of rows) {
    const computed = hashEntry(expectedPrev, row.session_id, row.op_type, row.target, row.created_at);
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

module.exports = {
  EMPTY_HASH,
  ensureAuditTable,
  insertAuditEntry,
  verifyAuditChain
};