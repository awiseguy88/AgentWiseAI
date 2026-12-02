import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openDb(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY,
      trace_id TEXT,
      agent_id TEXT,
      workflow TEXT,
      customer TEXT,
      status TEXT DEFAULT 'active',
      started_at TEXT,
      ended_at TEXT,
      total_cost REAL DEFAULT 0,
      total_tokens INTEGER DEFAULT 0,
      total_calls INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tool_calls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      trace_id TEXT,
      tool TEXT NOT NULL,
      args TEXT,
      result TEXT,
      reversible INTEGER NOT NULL DEFAULT 1,
      approved INTEGER NOT NULL DEFAULT 0,
      cost REAL DEFAULT 0,
      tokens INTEGER DEFAULT 0,
      latency_ms INTEGER DEFAULT 0,
      call_time TEXT DEFAULT (datetime('now')),
      attempt INTEGER DEFAULT 1,
      FOREIGN KEY(run_id) REFERENCES runs(id)
    );
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      run_id TEXT,
      trace_id TEXT,
      severity TEXT NOT NULL,
      phase TEXT NOT NULL,
      signal TEXT NOT NULL,
      description TEXT,
      timeline TEXT DEFAULT '[]',
      status TEXT DEFAULT 'open',
      kill_switch BOOLEAN DEFAULT 0,
      compensating_action TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      resolved_at TEXT,
      FOREIGN KEY(run_id) REFERENCES runs(id)
    );
    CREATE TABLE IF NOT EXISTS kill_switches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT,
      tool TEXT,
      disabled BOOLEAN DEFAULT 0,
      reason TEXT,
      fail_closed BOOLEAN DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(run_id) REFERENCES runs(id)
    );
    CREATE TABLE IF NOT EXISTS compensating_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id TEXT NOT NULL,
      action TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      verified BOOLEAN DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(incident_id) REFERENCES incidents(id)
    );
    CREATE TABLE IF NOT EXISTS regression_fixtures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id TEXT NOT NULL,
      fixture_path TEXT NOT NULL,
      source_incident_id TEXT,
      passes_on_fix BOOLEAN DEFAULT 0,
      fails_on_pre_fix BOOLEAN DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(incident_id) REFERENCES incidents(id)
    );
  `);
  return db;
}

export function ingestRun(db, run) {
  const now = new Date().toISOString();
  const calls = run.tool_calls || [];
  const totalCost = calls.reduce((sum, c) => sum + (c.cost || 0), 0);
  const totalTokens = calls.reduce((sum, c) => sum + (c.tokens || 0), 0);

  const insertRun = db.prepare(
    `INSERT OR REPLACE INTO runs (id, trace_id, agent_id, workflow, customer, status, started_at, ended_at, total_cost, total_tokens, total_calls)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertRun.run(
    run.id,
    run.trace_id || run.id,
    run.agent_id || 'unknown',
    run.workflow || 'default',
    run.customer || 'default',
    run.status || 'active',
    run.started_at || now,
    run.ended_at || now,
    totalCost,
    totalTokens,
    calls.length
  );

  const insertCall = db.prepare(
    `INSERT INTO tool_calls (run_id, trace_id, tool, args, result, reversible, approved, cost, tokens, latency_ms, call_time, attempt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of calls) {
    insertCall.run(
      run.id,
      c.trace_id || run.trace_id || run.id,
      c.tool,
      JSON.stringify(c.args || {}),
      JSON.stringify(c.result || {}),
      c.reversible === false ? 0 : 1,
      c.approved === true ? 1 : 0,
      c.cost || 0,
      c.tokens || 0,
      c.latency_ms || 0,
      c.call_time || now,
      c.attempt || 1
    );
  }

  return { id: run.id, total_cost: totalCost, total_tokens: totalTokens, total_calls: calls.length };
}

export function getRuns(db) {
  return db.prepare(`SELECT * FROM runs ORDER BY started_at DESC`).all();
}

export function getRun(db, id) {
  return db.prepare(`SELECT * FROM runs WHERE id = ?`).get(id);
}

export function getToolCalls(db, runId) {
  return db.prepare(`SELECT * FROM tool_calls WHERE run_id = ? ORDER BY call_time ASC`).all(runId);
}

export function getIncidents(db) {
  return db.prepare(`SELECT * FROM incidents ORDER BY created_at DESC`).all();
}

export function createIncident(db, incident) {
  const insert = db.prepare(
    `INSERT INTO incidents (id, run_id, trace_id, severity, phase, signal, description, timeline, status, kill_switch, compensating_action)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const result = insert.run(
    incident.id,
    incident.run_id,
    incident.trace_id,
    incident.severity,
    incident.phase,
    incident.signal,
    incident.description,
    JSON.stringify(incident.timeline || []),
    incident.status || 'open',
    incident.kill_switch ? 1 : 0,
    incident.compensating_action || ''
  );
  return { id: incident.id, ...insert };
}

export function updateIncident(db, id, updates) {
  const fields = Object.keys(updates);
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = [...fields.map((f) => updates[f]), id];
  db.prepare(`UPDATE incidents SET ${setClause} WHERE id = ?`).run(...values);
}

export function getKillSwitches(db) {
  return db.prepare(`SELECT * FROM kill_switches ORDER BY created_at DESC`).all();
}

export function createKillSwitch(db, ks) {
  const insert = db.prepare(
    `INSERT INTO kill_switches (run_id, tool, disabled, reason, fail_closed)
     VALUES (?, ?, ?, ?, ?)`
  );
  const result = insert.run(ks.run_id, ks.tool || null, ks.disabled ? 1 : 0, ks.reason || '', ks.fail_closed ? 1 : 0);
  return { id: result.lastInsertRowid, ...ks };
}

export function addCompensatingAction(db, incidentId, action) {
  const insert = db.prepare(
    `INSERT INTO compensating_actions (incident_id, action, status, verified)
     VALUES (?, ?, 'pending', 0)`
  );
  const result = insert.run(incidentId, action);
  return { id: result.lastInsertRowid, incident_id: incidentId, action, status: 'pending', verified: false };
}

export function getCompensatingActions(db, incidentId) {
  return db.prepare(`SELECT * FROM compensating_actions WHERE incident_id = ? ORDER BY created_at ASC`).all(incidentId);
}

export function addRegressionFixture(db, incidentId, fixturePath) {
  const insert = db.prepare(
    `INSERT INTO regression_fixtures (incident_id, fixture_path)
     VALUES (?, ?)`
  );
  const result = insert.run(incidentId, fixturePath);
  return { id: result.lastInsertRowid, incident_id: incidentId, fixture_path: fixturePath };
}

export function getRegressionFixtures(db) {
  return db.prepare(`SELECT * FROM regression_fixtures ORDER BY created_at DESC`).all();
}

export function closeDb(db) {
  db.close();
}
