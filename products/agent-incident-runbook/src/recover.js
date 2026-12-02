/**
 * Recover phase: compensating actions and staged canary re-enable.
 * Compensating actions are documented steps to reverse damage from an incident.
 * Staged canary re-enable: gradually re-enable blocked tools with monitoring.
 */

import { openDb, addCompensatingAction, getCompensatingActions } from './db.js';

export function openRecoverDb(dbPath) {
  return openDb(dbPath);
}

export function createCompensatingAction(db, incidentId, actionText) {
  return addCompensatingAction(db, incidentId, actionText);
}

export function listCompensatingActions(db, incidentId) {
  return getCompensatingActions(db, incidentId);
}

export function markActionVerified(db, incidentId, actionId) {
  const sql = `UPDATE compensating_actions SET verified = 1 WHERE incident_id = ? AND id = ?`;
  db.prepare(sql).run(incidentId, actionId);
}

export function closeDb(db) {
  db.close();
}

export function stagedCanaryReenable(agentId, toolName, startRate, maxRate, intervalMinutes) {
  // Plan for staged canary re-enable of a blocked tool.
  // A real implementation would schedule incremental increases and monitor.
  return {
    plan: 'staged_canary_reenable',
    agent_id: agentId,
    tool: toolName,
    start_rate: startRate,
    max_rate: maxRate,
    interval_minutes: intervalMinutes,
    status: 'scheduled',
    steps: [
      {
        step: 1,
        rate: startRate,
        action: 'monitor',
        status: 'pending'
      },
      {
        step: 2,
        rate: Math.min(startRate * 2, maxRate),
        action: 'monitor',
        status: 'pending'
      },
      {
        step: 3,
        rate: Math.min(startRate * 4, maxRate),
        action: 'monitor',
        status: 'pending'
      },
      {
        step: 4,
        rate: maxRate,
        action: 'enable',
        status: 'pending'
      }
    ]
  };
}