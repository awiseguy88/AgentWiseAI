// Policy library: exact-phrase matching for never-say rules.

import type { JudgeResult, PolicyRule, Verdict } from './types.js';

/** Normalize a phrase for comparison: trim and lowercase. */
export function normalizePhrase(phrase: string): string {
  return phrase.toLowerCase().trim();
}

/**
 * Check if an answer contains any banned exact phrase for a team.
 * Returns the matched rule, or null.
 */
export function findPolicyMatch(
  rules: PolicyRule[],
  answer: string,
): PolicyRule | null {
  const normalizedAnswer = normalizePhrase(answer);
  for (const rule of rules) {
    const normalizedPhrase = normalizePhrase(rule.phrase);
    if (normalizedPhrase && normalizedAnswer.includes(normalizedPhrase)) {
      return rule;
    }
  }
  return null;
}

/**
 * Determine the verdict for a matched rule.
 * Exact match with block severity => block.
 * Exact match with flag severity => flag.
 * No match => allow.
 */
export function verdictForRule(rule: PolicyRule | null): Verdict {
  if (!rule) return 'allow';
  return rule.severity as Verdict;
}

/** Scan a single answer against a list of rules. */
export function scanAgainstRules(
  team: string,
  answer: string,
  rules: PolicyRule[],
): JudgeResult {
  const match = findPolicyMatch(rules, answer);
  const verdict = verdictForRule(match);

  if (verdict === 'allow') {
    return {
      verdict: 'allow',
      ruleId: null,
      policy: null,
      reason: 'No policy matched.',
    };
  }

  return {
    verdict,
    ruleId: match?.id ?? null,
    policy: match ?? null,
    reason: match
      ? `Matched policy rule "${match.id}": ${match.description}`
      : 'No policy matched.',
  };
}
