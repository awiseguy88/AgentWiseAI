/**
 * Triage phase: assigns severity to detection signals based on reversibility and blast radius.
 * Severity matrix:
 *  - Irreversible + high blast radius = SEV1
 *  - Irreversible + medium blast radius = SEV2
 *  - Reversible + high blast radius = SEV2
 *  - Reversible + medium/low blast radius = SEV3
 */

import { classifySeverity } from './tools.js';

export function triage(signal) {
  let severity;

  switch (signal.type) {
    case 'loop':
      // Cost loops are SEV2 unless irreversible tools are involved
      severity = 'SEV2';
      break;

    case 'cost_spike':
      // High cost is SEV2
      severity = 'SEV2';
      break;

    case 'irreversible_call':
      // For detected irreversible calls, use blast_radius to decide SEV1 vs SEV2
      // High blast radius (DELETE, SEND_EMAIL, etc.) = SEV1
      // Medium blast radius (UPDATE, etc.) = SEV2
      if (signal.blast_radius === 'high' || signal.severity_hint === 'SEV1') {
        severity = 'SEV1';
      } else {
        severity = 'SEV2';
      }
      break;

    default:
      severity = 'SEV3';
  }

  return {
    ...signal,
    severity,
    phase: 'triage',
    assigned_at: new Date().toISOString()
  };
}

export function triageAll(signals) {
  return signals.map(triage);
}