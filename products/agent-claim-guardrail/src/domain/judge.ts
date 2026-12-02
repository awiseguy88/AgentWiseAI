// Heuristic judge for paraphrase matching.

import type { JudgeResult, PolicyRule } from '../domain/types.js';

/** Heuristic judge that flags paraphrased banned claims via keyword overlap. */
export class HeuristicJudge {
  /** Keywords that, when present in an answer, indicate a banned concept. */
  private readonly bannedKeywords: Set<string>;

  /** Create a HeuristicJudge with the banned phrases. */
  constructor(bannedPhrases: string[]) {
    this.bannedKeywords = new Set();
    for (const phrase of bannedPhrases) {
      const normalized = phrase.toLowerCase().trim();
      for (const word of normalized.split(/\s+/)) {
        if (word) this.bannedKeywords.add(word);
      }
    }
  }

  /**
   * Evaluate an answer. Returns block/flag/allow based on keyword overlap.
   * - If the answer contains all banned keywords → block (exact concept match).
   * - If the answer contains some banned keywords → flag (possible paraphrase).
   * - Otherwise → allow.
   */
  evaluate(
    answer: string,
    team?: string,
  ): JudgeResult {
    const normalized = answer.toLowerCase().trim();
    const wordsInAnswer = new Set(normalized.split(/\s+/));
    const matchedKeywords = [...this.bannedKeywords].filter(w =>
      wordsInAnswer.has(w),
    );

    const policy: PolicyRule = {
      id: 'heuristic-paraphrase',
      team: team ?? 'default',
      phrase: '',
      severity: 'block',
      category: 'general',
      description: 'Heuristic paraphrase match',
      createdAt: new Date(),
      createdBy: 'system',
    };

    if (matchedKeywords.length === this.bannedKeywords.size) {
      // All banned keywords present → exact concept paraphrase → block
      policy.severity = 'block';
      return {
        verdict: 'block',
        ruleId: 'heuristic-paraphrase',
        policy,
        reason: `Matched banned concept via paraphrase. Keywords: ${matchedKeywords.join(', ')}`,
      };
    }

    if (matchedKeywords.length > 0) {
      // Some banned keywords present → flag for review
      policy.severity = 'flag';
      return {
        verdict: 'flag',
        ruleId: 'heuristic-paraphrase',
        policy,
        reason: `Potentially paraphrased banned concept. Keywords matched: ${matchedKeywords.join(', ')}`,
      };
    }

    // No banned keywords → allow
    return {
      verdict: 'allow',
      ruleId: null,
      policy: null,
      reason: 'No banned concepts detected.',
    };
  }
}
