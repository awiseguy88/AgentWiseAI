import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { Pool } from 'pg';

function toPgParams(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export function createSqliteDb(dbPath) {
  mkdirSync(dirnameSafe(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
function clean(params) { return params.map(p => p === undefined ? null : p); }
  return {
    driver: 'sqlite',
    init(schema) { db.exec(schema); },
    all(sql, params = []) { return db.prepare(sql).all(...clean(params)); },
    get(sql, params = []) { return db.prepare(sql).get(...clean(params)) || undefined; },
    run(sql, params = []) { return db.prepare(sql).run(...clean(params)); },
    close() { db.close(); }
  };
}

function clean(params) { return params.map(p => p === undefined ? null : p); }

export function createPostgresDb(connectionString) {
  const pool = new Pool({ connectionString });
  return {
    driver: 'postgres',
    init(schema) { return pool.query(schema); },
    all(sql, params = []) {
      return pool.query(toPgParams(sql), clean(params)).then(r => r.rows);
    },
    get(sql, params = []) {
      return pool.query(toPgParams(sql), clean(params)).then(r => r.rows[0] || undefined);
    },
    run(sql, params = []) {
      return pool.query(toPgParams(sql), clean(params)).then(r => r);
    },
    close() { return pool.end(); }
  };
}

function dirnameSafe(p) {
  const parts = p.split('/');
  parts.pop();
  return parts.join('/') || '.';
}

export function createDb(opts = {}) {
  const url = process.env.DATABASE_URL;
  const dbPath = opts.dbPath || './data/app.db';
  if (url) return createPostgresDb(url);
  return createSqliteDb(dbPath);
}

export const SCHEMA_SQLITE = `
CREATE TABLE IF NOT EXISTS bundles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  yaml TEXT NOT NULL,
  created_by TEXT,
  source TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(name, version)
);
CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source TEXT,
  pr_number TEXT,
  commit_sha TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(name, version)
);
CREATE TABLE IF NOT EXISTS evals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_id INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  score REAL,
  threshold REAL,
  summary TEXT,
  runner TEXT,
  run_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pointers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  environment TEXT NOT NULL UNIQUE,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  previous_name TEXT,
  previous_version TEXT,
  previous_content_hash TEXT,
  updated_by TEXT,
  updated_at TEXT,
  reason TEXT
);
CREATE TABLE IF NOT EXISTS pointer_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  environment TEXT NOT NULL,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  action TEXT,
  actor TEXT,
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  environment TEXT,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  actor TEXT,
  reason TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
`;

export const SCHEMA_POSTGRES = `
CREATE TABLE IF NOT EXISTS bundles (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  yaml TEXT NOT NULL,
  created_by TEXT,
  source TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(name, version)
);
CREATE TABLE IF NOT EXISTS releases (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source TEXT,
  pr_number TEXT,
  commit_sha TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(name, version)
);
CREATE TABLE IF NOT EXISTS evals (
  id BIGSERIAL PRIMARY KEY,
  release_id INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  score REAL,
  threshold REAL,
  summary TEXT,
  runner TEXT,
  run_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pointers (
  id BIGSERIAL PRIMARY KEY,
  environment TEXT NOT NULL UNIQUE,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  previous_name TEXT,
  previous_version TEXT,
  previous_content_hash TEXT,
  updated_by TEXT,
  updated_at TEXT,
  reason TEXT
);
CREATE TABLE IF NOT EXISTS pointer_history (
  id BIGSERIAL PRIMARY KEY,
  environment TEXT NOT NULL,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  action TEXT,
  actor TEXT,
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  environment TEXT,
  name TEXT,
  version TEXT,
  content_hash TEXT,
  actor TEXT,
  reason TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
`;