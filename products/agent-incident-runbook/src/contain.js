/**
 * Containment phase: kill switches and scoped tool disable (fail-closed).
 * Kill switches halt a run immediately.
 * Scoped tool disable blocks a specific tool for a run/agent, fail-closed by default.
 */

import { openDb, createKillSwitch, getKillSwitches } from './db.js';

export function triggerKillSwitch(dbPath, runId, reason = 'incident_detected') {
  const db = openDb(dbPath);
  try {
    // Mark run as halted
    db.prepare(`UPDATE runs SET status = 'halted', ended_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      runId
    );

    const ks = createKillSwitch(db, {
      run_id: runId,
      tool: null,
      disabled: true,
      reason,
      fail_closed: true
    });

    // Update incident if one exists for this run
    db.prepare(
      `UPDATE incidents SET kill_switch = 1, status = 'contained' WHERE run_id = ? AND status = 'open'`
    ).run(runId);

    return { ...ks, run_id: runId, status: 'halted' };
  } finally {
    db.close();
  }
}

export function disableTool(dbPath, runId, toolName, reason = 'incident_containment') {
  const db = openDb(dbPath);
  try {
    // First check if there's a tool call with this name for this run
    const call = db.prepare(
      `SELECT id FROM tool_calls WHERE run_id = ? AND tool = ? LIMIT 1`
    ).get(runId, toolName);

    const ks = createKillSwitch(db, {
      run_id: runId,
      tool: toolName,
      disabled: true,
      reason,
      fail_closed: true
    });

    // Update any open incident to mark it contained
    db.prepare(
      `UPDATE incidents SET status = 'contained' WHERE run_id = ? AND status = 'open'`
    ).run(runId);

    return { ...ks, tool: toolName, run_id: runId, disabled: true, fail_closed: true };
  } finally {
    db.close();
  }
}

export function checkToolDisabled(dbPath, runId, toolName) {
  const db = openDb(dbPath);
  try {
    // Fail-closed: if any kill switch exists for this tool, disable it
    const ks = db.prepare(
      `SELECT * FROM kill_switches WHERE tool = ? AND disabled = 1 AND fail_closed = 1 ORDER BY created_at DESC LIMIT 1`
    ).get(toolName);
    return ks !== undefined;
  } finally {
    db.close();
  }
}

export function listKillSwitches(dbPath) {
  const db = openDb(dbPath);
  try {
    return getKillSwitches(db);
  } finally {
    db.close();
  }
}

export function containsIncidents(dbPath) {
  const db = openDb(dbPath);
  try {
    const incidents = db.prepare(`SELECT * FROM incidents WHERE status = 'open'`).all();
    const contained = [];
    for (const inc of incidents) {
      if (inc.severity === 'SEV1' || inc.severity === 'SEV2') {
        // Auto-contain high severity incidents
        const result = triggerKillSwitch(dbPath, inc.run_id, `auto_contain_${inc.signal}`);
        contained.push({ incident: inc.id, run_id: inc.run_id, severity: inc.severity, ...result });
      }
    }
    return contained;
  } finally {
    db.close();
  }
}