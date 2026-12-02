/**
 * Express server for Agent Incident Response Runbook.
 * Provides REST API for the 5-phase incident workflow and serves the browser UI.
 */

import { createServer } from 'node:http';
import express from 'express';
import { readFileSync } from 'node:fs';
import { openDb, ingestRun } from './db.js';
import { ingestTrace } from './ingest.js';
import { detect } from './detect.js';
import { triageAll } from './triage.js';
import { triggerKillSwitch, disableTool, listKillSwitches, checkToolDisabled } from './contain.js';
import {
  openRecoverDb, createCompensatingAction, listCompensatingActions,
  stagedCanaryReenable, closeDb as closeRecoverDb
} from './recover.js';
import {
  promoteToRegressionFixture, listRegressionFixtures, verifyRegressionFixture
} from './learn.js';

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || './data/app.db';

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'agent-incident-runbook' });
});

// --- Ingest ---
app.post('/api/ingest', (req, res) => {
  const { trace_path } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const results = ingestTrace(DB_PATH, trace_path);
    res.json({ status: 'ok', ingested: results.length, runs: results });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.post('/api/ingest/runs', (req, res) => {
  const { runs } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const results = ingestRunsFromArray(db, runs || []);
    res.json({ status: 'ok', ingested: results.length, runs: results });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

function ingestRunsFromArray(db, runs) {
  const results = [];
  for (const run of runs) {
    if (run.id) {
      // ingestRun is synchronous; use it directly
      const result = ingestRun(db, run);
      results.push({ id: result.id, status: 'ingested', total_cost: result.total_cost, total_calls: result.total_calls });
    }
  }
  return results;
}

// --- List runs ---
app.get('/api/runs', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const runs = db.prepare(`SELECT * FROM runs ORDER BY started_at DESC`).all();
    res.json({ status: 'ok', runs });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.get('/api/runs/:id/tool-calls', (req, res) => {
  const db = openDb(DB_PATH);
  try {
    const calls = db.prepare(
      `SELECT * FROM tool_calls WHERE run_id = ? ORDER BY call_time ASC`
    ).all(req.params.id);
    res.json({ status: 'ok', tool_calls: calls });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

// --- Detect ---
app.post('/api/detect', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const runs = db.prepare(`SELECT * FROM runs`).all();
    const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
    const signals = detect(runs, toolCalls);
    res.json({ status: 'ok', signals });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

// --- Triage ---
app.post('/api/triage', (req, res) => {
  const { signals } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const triaged = triageAll(signals);
    // Persist incidents for SEV1/SEV2 signals
    for (const t of triaged) {
      if (t.severity === 'SEV1' || t.severity === 'SEV2') {
        db.prepare(
          `INSERT INTO incidents (id, run_id, trace_id, severity, phase, signal, description, timeline)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `inc-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          t.run_id || null,
          null,
          t.severity,
          t.phase,
          t.type,
          t.description,
          JSON.stringify([{ time: new Date().toISOString(), phase: t.type, severity: t.severity, description: t.description }])
        );
      }
    }
    res.json({ status: 'ok', incidents: triaged });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.get('/api/incidents', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const incidents = db.prepare(`SELECT * FROM incidents ORDER BY created_at DESC`).all();
    res.json({ status: 'ok', incidents });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

// --- Contain ---
app.post('/api/contain/kill-switch', (req, res) => {
  const { run_id, reason } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const result = triggerKillSwitch(DB_PATH, run_id, reason || 'kill_switch_triggered');
    res.json({ status: 'ok', kill_switch: result });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.post('/api/contain/disable-tool', (req, res) => {
  const { run_id, tool, reason } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const result = disableTool(DB_PATH, run_id, tool, reason || 'tool_disabled');
    res.json({ status: 'ok', disable: result });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.get('/api/contain/kill-switches', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const ks = listKillSwitches(DB_PATH);
    res.json({ status: 'ok', kill_switches: ks });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.post('/api/contain/check-tool', (req, res) => {
  const { run_id, tool } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const disabled = checkToolDisabled(DB_PATH, run_id, tool);
    res.json({ status: 'ok', disabled });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

// --- Recover ---
app.post('/api/recover/compensating-action', (req, res) => {
  const { incident_id, action } = req.body || {};
  const db = openRecoverDb(DB_PATH);
  try {
    const result = createCompensatingAction(db, incident_id, action);
    res.json({ status: 'ok', compensating_action: result });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    closeRecoverDb(db);
  }
});

app.get('/api/recover/compensating-actions/:incidentId', (req, res) => {
  const db = openRecoverDb(DB_PATH);
  try {
    const actions = listCompensatingActions(db, req.params.incidentId);
    res.json({ status: 'ok', compensating_actions: actions });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    closeRecoverDb(db);
  }
});

app.post('/api/recover/canary-reenable', (req, res) => {
  const { agent_id, tool, start_rate = 1, max_rate = 10, interval_minutes = 5 } = req.body || {};
  const plan = stagedCanaryReenable(agent_id || 'default', tool, start_rate, max_rate, interval_minutes);
  res.json({ status: 'ok', plan });
});

// --- Learn ---
app.post('/api/learn/promote-fixture', (req, res) => {
  const { incident_id, fixture_path } = req.body || {};
  const db = openDb(DB_PATH);
  try {
    const result = promoteToRegressionFixture(db, incident_id, fixture_path);
    res.json({ status: 'ok', fixture: result });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.get('/api/learn/fixtures', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const fixtures = listRegressionFixtures(db);
    res.json({ status: 'ok', fixtures });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

app.post('/api/learn/verify-fixture', (req, res) => {
  const { fixture_path } = req.body || {};
  const result = verifyRegressionFixture(null, fixture_path);
  res.json({ status: 'ok', ...result });
});

// --- Dashboard summary ---
app.get('/api/dashboard', (_req, res) => {
  const db = openDb(DB_PATH);
  try {
    const runs = db.prepare(`SELECT * FROM runs`).all();
    const incidents = db.prepare(`SELECT * FROM incidents ORDER BY created_at DESC`).all();
    const killSwitches = db.prepare(`SELECT * FROM kill_switches ORDER BY created_at DESC`).all();

    const totalCost = runs.reduce((sum, r) => sum + r.total_cost, 0);
    const totalRuns = runs.length;
    const haltedRuns = runs.filter((r) => r.status === 'halted').length;

    const sev1Count = incidents.filter((i) => i.severity === 'SEV1').length;
    const sev2Count = incidents.filter((i) => i.severity === 'SEV2').length;
    const openCount = incidents.filter((i) => i.status === 'open').length;

    res.json({
      status: 'ok',
      summary: {
        total_runs: totalRuns,
        total_cost: totalCost,
        halted_runs: haltedRuns,
        total_incidents: incidents.length,
        sev1_count: sev1Count,
        sev2_count: sev2Count,
        open_incidents: openCount,
        kill_switches: killSwitches.length
      },
      runs,
      incidents,
      kill_switches: killSwitches
    });
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message });
  } finally {
    db.close();
  }
});

// Serve index.html for all other routes (SPA fallback)
app.get('*', (_req, res) => {
  res.sendFile(readFileSync('./public/index.html', 'utf-8'));
});

const server = createServer(app);
server.listen(PORT, () => {
  console.log(`Agent Incident Response Runbook listening on http://localhost:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
});

export default server;