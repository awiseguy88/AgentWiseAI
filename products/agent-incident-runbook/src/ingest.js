import { readFileSync } from 'node:fs';
import { openDb, ingestRun } from './db.js';
import { getToolInfo } from './tools.js';

/**
 * Ingests agent run traces and tool-call logs from a JSONL file.
 * Each line is a JSON object representing one agent run.
 */
export function ingestTrace(dbPath, tracePath) {
  const db = openDb(dbPath);
  try {
    const lines = readTraceFile(tracePath);
    const results = [];
    for (const line of lines) {
      try {
        const run = JSON.parse(line);
        if (run.id) {
          const result = ingestRun(db, run);
          results.push({
            id: result.id,
            status: 'ingested',
            total_cost: result.total_cost,
            total_calls: result.total_calls
          });
        }
      } catch (e) {
        results.push({ status: 'error', error: e.message, line: line.slice(0, 80) });
      }
    }
    return results;
  } finally {
    db.close();
  }
}

function readTraceFile(path) {
  const content = readFileSync(path, 'utf-8');
  return content.split('\n').filter((l) => l.trim());
}

export function ingestFromArray(db, runs) {
  const results = [];
  for (const run of runs) {
    if (run.id) {
      const result = ingestRun(db, run);
      results.push({
        id: result.id,
        status: 'ingested',
        total_cost: result.total_cost,
        total_calls: result.total_calls
      });
    }
  }
  return results;
}

export function detectLoops(runs, toolCalls) {
  const loopSignals = [];

  const callCounts = {};
  for (const c of toolCalls) {
    const key = `${c.tool}:${JSON.stringify(c.args)}`;
    callCounts[key] = (callCounts[key] || 0) + 1;
  }

  for (const [key, count] of Object.entries(callCounts)) {
    if (count >= 5) {
      const [tool, ...rest] = key.split(':');
      loopSignals.push({
        pattern: tool,
        count,
        description: `Detected ${count} identical calls to ${tool}`
      });
    }
  }

  return loopSignals;
}

export function detectCostSpike(runs) {
  const costSignals = [];
  const byAgent = {};

  for (const run of runs) {
    if (!byAgent[run.agent_id]) byAgent[run.agent_id] = [];
    byAgent[run.agent_id].push(run);
  }

  for (const [agent, agentRuns] of Object.entries(byAgent)) {
    const totalCost = agentRuns.reduce((sum, r) => sum + r.total_cost, 0);
    const runCount = agentRuns.length;

    if (totalCost > 50 && runCount >= 10) {
      costSignals.push({
        agent,
        total_cost: totalCost,
        run_count: runCount,
        description: `Agent ${agent} incurred $${totalCost.toFixed(2)} across ${runCount} runs`
      });
    }
  }

  return costSignals;
}

export function detectIrreversibleCalls(toolCalls) {
  const signals = [];
  for (const c of toolCalls) {
    if (c.reversible === false || c.reversible === 0) {
      const info = getToolInfo(c.tool);
      signals.push({
        run_id: c.run_id,
        tool: c.tool,
        blast_radius: info.blast_radius,
        description: `Irreversible tool ${c.tool} called without approval`
      });
    }
  }
  return signals;
}
