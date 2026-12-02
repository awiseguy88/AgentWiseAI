/**
 * Detection phase: detects incident signals from ingested runs and tool calls.
 * Signals:
 *  - Loop: repeated identical tool calls within a time window (>= 5 identical calls)
 *  - Cost spike: agent cost > $50 across >= 10 runs
 *  - Irreversible action: irreversible tool call without approval
 */

import { detectLoops as ingestDetectLoops } from './ingest.js';
import { detectCostSpike as ingestDetectCostSpike } from './ingest.js';
import { detectIrreversibleCalls as ingestDetectIrreversibleCalls } from './ingest.js';

export function detect(runs, toolCalls, now = new Date().toISOString()) {
  const signals = [];

  // Loop detection
  const loops = ingestDetectLoops(runs, toolCalls);
  for (const l of loops) {
    signals.push({
      type: 'loop',
      pattern: l.pattern,
      count: l.count,
      description: l.description,
      severity_hint: 'SEV2',
      timestamp: now
    });
  }

  // Cost spike detection
  const costSpikes = ingestDetectCostSpike(runs);
  for (const c of costSpikes) {
    signals.push({
      type: 'cost_spike',
      agent: c.agent,
      total_cost: c.total_cost,
      run_count: c.run_count,
      description: c.description,
      severity_hint: 'SEV2',
      timestamp: now
    });
  }

  // Irreversible call detection
  const irreversible = ingestDetectIrreversibleCalls(toolCalls);
  for (const i of irreversible) {
    signals.push({
      type: 'irreversible_call',
      run_id: i.run_id,
      tool: i.tool,
      blast_radius: i.blast_radius,
      description: i.description,
      severity_hint: i.blast_radius === 'high' ? 'SEV1' : 'SEV2',
      timestamp: now
    });
  }

  return signals;
}

export function detectFromTrace(db) {
  const runs = db.prepare(`SELECT * FROM runs`).all();
  const toolCalls = db.prepare(`SELECT * FROM tool_calls`).all();
  return detect(runs, toolCalls);
}
