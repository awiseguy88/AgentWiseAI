// Scan engine: orchestrates exact-phrase matching + LLM judge paraphrase matching.

import type { JudgeResult, PolicyRule, Store, Verdict } from './types.js';
import { findPolicyMatch, verdictForRule } from './policy.js';
import { HeuristicJudge } from './judge.js';

/** Result of a pre-send scan. */
export interface ScanResult {
  verdict: Verdict;
  ruleId: string | null;
  policy: PolicyRule | null;
  reason?: string;
  confidence?: number;
}

/** Scan engine configuration. */
export interface ScanEngineConfig {
  /** Exact-phrase policy rules for the team. */
  rules: PolicyRule[];
  /** Optional LLM judge for paraphrase matching. */
  judge?: HeuristicJudge;
  /** When a flagged answer should be logged for review (default true). */
  logFlagged?: boolean;
}

/** Default verdict threshold: exact block match blocks, exact flag match flags. */
export class ScanEngine {
  private readonly rules: PolicyRule[];
  private readonly judge?: HeuristicJudge;
  private readonly logFlagged: boolean;

  constructor(config: ScanEngineConfig) {
    this.rules = config.rules;
    this.judge = config.judge;
    this.logFlagged = config.logFlagged ?? true;
  }

  /**
   * Scan an answer and return a verdict.
   * Priority: exact block match → block; exact flag match → flag; paraphrase match → flag; else allow.
   */
  scan(team: string, answer: string): ScanResult {
    // 1. Exact phrase match first (deterministic, highest priority)
    const exactMatch = findPolicyMatch(this.rules, answer);
    if (exactMatch) {
      const verdict = verdictForRule(exactMatch) as Verdict;
      return {
        verdict,
        ruleId: exactMatch.id,
        policy: exactMatch,
        reason: `Matched policy rule "${exactMatch.id}": ${exactMatch.description}`,
        confidence: 1.0,
      };
    }

    // 2. Paraphrase match via judge
    if (this.judge) {
      const judgeResult = this.judge.evaluate(answer);
      if (judgeResult.verdict === 'block') {
        return {
          verdict: 'block',
          ruleId: judgeResult.ruleId ?? null,
          policy: judgeResult.policy ?? null,
          reason: judgeResult.reason ?? 'Paraphrase match (block).',
          confidence: judgeResult.confidence ?? 0.7,
        };
      }
      if (judgeResult.verdict === 'flag') {
        return {
          verdict: 'flag',
          ruleId: judgeResult.ruleId ?? null,
          policy: judgeResult.policy ?? null,
          reason: judgeResult.reason ?? 'Potentially paraphrased banned claim.',
          confidence: judgeResult.confidence ?? 0.7,
        };
      }
    }

    // 3. Allow
    return {
      verdict: 'allow',
      ruleId: null,
      policy: null,
      reason: 'No policy matched.',
      confidence: 1.0,
    };
  }
}

/** Create a ScanEngine from a Store (for integration testing). */
export function createScanEngineFromStore(store: Store): ScanEngine {
  return new ScanEngine({
    rules: store.listPolicies('team-a'), // placeholder
    judge: new HeuristicJudge([]),
  });
}
