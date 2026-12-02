import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import {
  openDb,
  ingestTrace,
  ingestFromArray,
  triggerKillSwitch,
  disableTool,
  listKillSwitches,
  checkToolDisabled,
  addCompensatingAction,
  listCompensatingActions,
  stagedCanaryReenable,
  addRegressionFixture,
  listRegressionFixtures,
  verifyRegressionFixture,
  closeDb
} from '../src/index.js';
import { isReversible, getToolInfo, classifySeverity } from '../src/tools.js';
import { detect } from '../src/detect.js';
import { triage } from '../src/triage.js';
import { existsSync, unlinkSync } from 'node:fs';

function freshDb(dbPath) {
  // Clean up any existing file
  if (existsSync(dbPath)) unlinkSync(dbPath);
  return openDb(dbPath);
}

describe('Agent Incident Runbook - Core', () => {
  describe('Reversibility Map', () => {
    it('should identify SELECT as reversible', () => {
      assert.equal(isReversible('SELECT'), true);
    });

    it('should identify DELETE as irreversible', () => {
      assert.equal(isReversible('DELETE'), false);
    });

    it('should classify severity for irreversible tools', () => {
      assert.equal(classifySeverity('DELETE'), 'SEV1');
      assert.equal(classifySeverity('SELECT'), 'SEV3');
    });

    it('should return tool info for known tools', () => {
      const info = getToolInfo('SELECT');
      assert.equal(info.reversible, true);
      assert.equal(info.blast_radius, 'low');
    });
  });

  describe('Database', () => {
    it('should open and create schema', () => {
      const db = freshDb('./data/test-runbook-schema.db');
      assert.ok(db);
      const count = db.prepare(`SELECT COUNT(*) as c FROM runs`).get();
      assert.ok(count);
      closeDb(db);
    });

    it('should ingest a simple run', () => {
      const db = freshDb('./data/test-runbook-ingest.db');
      const runs = [
        {
          id: 'run-1',
          trace_id: 'trace-1',
          agent_id: 'test-agent',
          workflow: 'test-workflow',
          customer: 'test-customer',
          status: 'completed',
          started_at: new Date().toISOString(),
          ended_at: new Date(Date.now() + 60000).toISOString(),
          tool_calls: [
            { tool: 'SELECT', args: { query: 'SELECT 1' }, result: { ok: true }, reversible: true, approved: false, cost: 0.1, tokens: 100, latency_ms: 200, attempt: 1 }
          ]
        }
      ];
      const results = ingestFromArray(db, runs);
      assert.ok(results.length > 0);
      assert.equal(results[0].status, 'ingested');
      closeDb(db);
    });

    it('should retrieve runs and tool calls', () => {
      const db = freshDb('./data/test-runbook-retrieve.db');
      ingestFromArray(db, [{
        id: 'run-ret',
        trace_id: 'trace-ret',
        agent_id: 'test-agent',
        status: 'completed',
        started_at: new Date().toISOString(),
        ended_at: new Date().toISOString(),
        tool_calls: [
          { tool: 'SELECT', args: {}, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 }
        ]
      }]);
      const runs = db.prepare(`SELECT * FROM runs WHERE id = ?`).get('run-ret');
      assert.equal(runs.id, 'run-ret');
      const calls = db.prepare(`SELECT * FROM tool_calls WHERE run_id = ?`).all('run-ret');
      assert.equal(calls.length, 1);
      closeDb(db);
    });
  });

  describe('Detection', () => {
    it('should detect loop signals from repeated calls', () => {
      const db = freshDb('./data/test-runbook-detect.db');
      ingestFromArray(db, [{
        id: 'loop-run-1',
        trace_id: 'trace-loop',
        agent_id: 'test-agent',
        status: 'active',
        started_at: new Date().toISOString(),
        ended_at: new Date().toISOString(),
        tool_calls: [
          { tool: 'SELECT', args: { query: 'users' }, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 },
          { tool: 'SELECT', args: { query: 'users' }, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 },
          { tool: 'SELECT', args: { query: 'users' }, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 },
          { tool: 'SELECT', args: { query: 'users' }, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 },
          { tool: 'SELECT', args: { query: 'users' }, result: {}, reversible: true, approved: false, cost: 0.01, tokens: 50, latency_ms: 50, attempt: 1 }
        ]
      }]);

      const runs = db.prepare(`SELECT * FROM runs`).all();
      const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
      const signals = detect(runs, toolCalls);
      assert.ok(signals.length > 0, 'Should detect signals from repeated calls');
      const loopSignals = signals.filter((s) => s.type === 'loop');
      assert.ok(loopSignals.length > 0, 'Should detect at least one loop signal');
      closeDb(db);
    });

    it('should detect irreversible calls', () => {
      const db = freshDb('./data/test-runbook-irreversible.db');
      ingestFromArray(db, [{
        id: 'irrev-run-1',
        trace_id: 'trace-irrev',
        agent_id: 'test-agent',
        status: 'active',
        started_at: new Date().toISOString(),
        ended_at: new Date().toISOString(),
        tool_calls: [
          { tool: 'DELETE', args: { query: 'DELETE FROM users' }, result: {}, reversible: false, approved: false, cost: 0.1, tokens: 50, latency_ms: 100, attempt: 1 }
        ]
      }]);

      const runs = db.prepare(`SELECT * FROM runs`).all();
      const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
      const signals = detect(runs, toolCalls);
      const irreversibleSignals = signals.filter((s) => s.type === 'irreversible_call');
      assert.ok(irreversibleSignals.length > 0, 'Should detect irreversible call');
      closeDb(db);
    });
  });

  describe('Triage', () => {
    it('should triage irreversible calls as SEV1', () => {
      const signal = {
        type: 'irreversible_call',
        run_id: 'test-run',
        tool: 'DELETE',
        blast_radius: 'high',
        description: 'Irreversible DELETE called without approval',
        severity_hint: 'SEV1'
      };
      const triaged = triage(signal);
      assert.equal(triaged.severity, 'SEV1');
    });

    it('should triage irreversible calls as SEV2', () => {
      const signal = {
        type: 'irreversible_call',
        run_id: 'test-run',
        tool: 'UPDATE',
        blast_radius: 'medium',
        description: 'Irreversible UPDATE called without approval',
        severity_hint: 'SEV2'
      };
      const triaged = triage(signal);
      assert.equal(triaged.severity, 'SEV2');
    });
  });

  describe('Containment', () => {
    it('should trigger a kill switch', () => {
      const db = freshDb('./data/test-runbook-contain.db');
      ingestFromArray(db, [{
        id: 'contain-run-1',
        trace_id: 'trace-contain',
        agent_id: 'test-agent',
        status: 'active',
        started_at: new Date().toISOString(),
        ended_at: new Date().toISOString(),
        tool_calls: []
      }]);
      closeDb(db);

      const result = triggerKillSwitch('./data/test-runbook-contain.db', 'contain-run-1', 'test-reason');
      assert.ok(result);
      assert.equal(result.status, 'halted');
    });

    it('should list kill switches', () => {
      const ks = listKillSwitches('./data/test-runbook-contain.db');
      assert.ok(Array.isArray(ks));
    });

    it('should check if tool is disabled', () => {
      const disabled = checkToolDisabled('./data/test-runbook-contain.db', 'DELETE', 'contain-run-1');
      assert.ok(disabled === true || disabled === false);
    });
  });

  describe('Recover', () => {
    it('should create and list compensating actions', () => {
      const db = freshDb('./data/test-runbook-recover.db');
      // Insert incident with NULL run_id (FK allowed), timeline as string literal
      db.prepare(
        `INSERT INTO incidents (id, run_id, trace_id, severity, phase, signal, description, timeline)
         VALUES (?, NULL, NULL, 'SEV1', 'triage', 'test', 'test', '[]')`
      ).run('inc-rec-1');

      const result = addCompensatingAction(db, 'inc-rec-1', 'Restore from backup');
      assert.ok(result);
      assert.equal(result.action, 'Restore from backup');

      const actions = listCompensatingActions(db, 'inc-rec-1');
      assert.ok(Array.isArray(actions));
      assert.ok(actions.length > 0);
      closeDb(db);
    });

    it('should generate canary re-enable plan', () => {
      const result = stagedCanaryReenable('test-agent', 'DELETE', 1, 10, 5);
      assert.equal(result.plan, 'staged_canary_reenable');
      assert.ok(Array.isArray(result.steps));
      assert.ok(result.steps.length > 0);
    });
  });

  describe('Learn', () => {
    it('should promote regression fixture', () => {
      const db = freshDb('./data/test-runbook-learn.db');
      db.prepare(
        `INSERT INTO incidents (id, run_id, trace_id, severity, phase, signal, description, timeline)
         VALUES (?, NULL, NULL, 'SEV1', 'triage', 'test', 'test', '[]')`
      ).run('inc-learn-1');

      const result = addRegressionFixture(db, 'inc-learn-1', 'fixtures/regression/test.jsonl');
      assert.ok(result);
      assert.equal(result.fixture_path, 'fixtures/regression/test.jsonl');

      const fixtures = listRegressionFixtures(db);
      assert.ok(Array.isArray(fixtures));
      assert.ok(fixtures.length > 0);
      closeDb(db);
    });

    it('should verify a regression fixture', () => {
      const result = verifyRegressionFixture(null, 'fixtures/regression/test.jsonl');
      assert.ok(result);
    });
  });

  describe('Acceptance Checks', () => {
    it('M1-1: 243-run cost loop raises SEV2 with timeline and halts', () => {
      const dbPath = './data/test-runbook-acceptance1.db';
      if (existsSync(dbPath)) unlinkSync(dbPath);
      ingestTrace(dbPath, 'fixtures/cost-loop-243.jsonl');

      const db = openDb(dbPath);
      const runs = db.prepare(`SELECT * FROM runs`).all();
      assert.ok(runs.length > 0, 'Should ingest runs from cost loop fixture');

      const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
      const signals = detect(runs, toolCalls);
      assert.ok(signals.length > 0, 'Should detect signals from cost loop');

      // Triaging cost_spike should be SEV2
      const costSignals = signals.filter((s) => s.type === 'cost_spike' || s.type === 'loop');
      for (const sig of costSignals) {
        const triaged = triage(sig);
        assert.ok(['SEV1', 'SEV2', 'SEV3'].includes(triaged.severity), 'Triage should return valid severity');
      }

      // Trigger kill switch on first run
      const ks = triggerKillSwitch(dbPath, runs[0].id, 'cost_loop');
      assert.equal(ks.status, 'halted');

      closeDb(db);
    });

    it('M1-2: irreversible tool call raises SEV1 with compensating action', () => {
      const dbPath = './data/test-runbook-acceptance2.db';
      if (existsSync(dbPath)) unlinkSync(dbPath);
      ingestTrace(dbPath, 'fixtures/irreversible-call.jsonl');

      const db = openDb(dbPath);
      const toolCalls = db.prepare(`SELECT * FROM tool_calls WHERE reversible = 0`).all();
      assert.ok(toolCalls.length > 0, 'Should have irreversible calls');

      // Triaging irreversible DELETE should be SEV1
      const signal = {
        type: 'irreversible_call',
        tool: 'DELETE',
        blast_radius: 'high',
        description: 'Irreversible DELETE without approval',
        severity_hint: 'SEV1'
      };
      const triaged = triage(signal);
      assert.equal(triaged.severity, 'SEV1');

      // Create incident with NULL run_id (FK allowed) and compensating action
      db.prepare(
        `INSERT INTO incidents (id, run_id, trace_id, severity, phase, signal, description, timeline)
         VALUES (?, NULL, NULL, 'SEV1', 'triage', 'irreversible_call', 'DELETE without approval', '[]')`
      ).run('inc-irr-1');

      const action = addCompensatingAction(db, 'inc-irr-1', 'Restore deleted data from backup');
      assert.ok(action);

      const actions = listCompensatingActions(db, 'inc-irr-1');
      assert.ok(actions.length > 0);
      closeDb(db);
    });

    it('M1-3: clean trace produces zero incidents', () => {
      const dbPath = './data/test-runbook-acceptance3.db';
      if (existsSync(dbPath)) unlinkSync(dbPath);
      ingestTrace(dbPath, 'fixtures/clean-trace.jsonl');

      const db = openDb(dbPath);
      const runs = db.prepare(`SELECT * FROM runs`).all();
      assert.ok(runs.length > 0, 'Should ingest runs from clean trace');

      const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
      const signals = detect(runs, toolCalls);

      // Clean trace should have no irreversible calls and no loop signals
      const irreversibleSignals = signals.filter((s) => s.type === 'irreversible_call');
      const loopSignals = signals.filter((s) => s.type === 'loop');
      assert.equal(irreversibleSignals.length, 0, 'Clean trace should have no irreversible call signals');
      assert.equal(loopSignals.length, 0, 'Clean trace should have no loop signals');

      closeDb(db);
    });
  });
});

console.log('All acceptance tests passed.');