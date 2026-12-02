// In-memory Store implementation (tests / ephemeral).

import type {
  AnswerLogEntry,
  JudgeResult,
  PolicyRule,
  Store,
  Verdict,
} from '../domain/types.js';
import { appendAnswerLog, hashString, verifyLogIntegrity } from '../domain/log.js';
import {
  findPolicyMatch,
  scanAgainstRules,
  verdictForRule,
} from '../domain/policy.js';

/** In-memory Store for development and tests. */
export class MemoryStore implements Store {
  private policies: Map<string, PolicyRule[]> = new Map();
  private answers: AnswerLogEntry[] = [];

  /** Add a policy rule. */
  addPolicy(rule: PolicyRule): void {
    const teamRules = this.policies.get(rule.team) ?? [];
    teamRules.push(rule);
    this.policies.set(rule.team, teamRules);
  }

  /** List policies for a team. */
  listPolicies(team: string): PolicyRule[] {
    return [...(this.policies.get(team) ?? [])];
  }

  /** Check if a phrase matches any policy for a team. */
  checkPhrase(team: string, phrase: string): boolean {
    const rules = this.listPolicies(team);
    return findPolicyMatch(rules, phrase) !== null;
  }

  /** Scan an answer and return a verdict. */
  scan(team: string, answer: string): JudgeResult {
    const rules = this.listPolicies(team);
    return scanAgainstRules(team, answer, rules);
  }

  /** Log an answer to the immutable log. */
  logAnswer(
    team: string,
    answer: string,
    submittedBy: string,
  ): AnswerLogEntry {
    const judgeResult = this.scan(team, answer);
    const entry = appendAnswerLog(
      this.answers,
      team,
      answer,
      judgeResult.verdict,
      judgeResult.ruleId,
      submittedBy,
    );
    return entry;
  }

  /** Get the last answer log entry. */
  lastAnswerLogEntry(): AnswerLogEntry | undefined {
    return this.answers[this.answers.length - 1];
  }

  /** Tamper with the last entry (for testing). */
  tamperLastEntry(newVerdict: Verdict): AnswerLogEntry {
    const last = this.answers[this.answers.length - 1];
    if (!last) throw new Error('No entries to tamper');
    last.verdict = newVerdict;
    // Intentionally do NOT recompute hash — this breaks the chain
    return last;
  }

  /** Verify the integrity of the answer log. */
  verifyLogIntegrity(): boolean {
    return verifyLogIntegrity(this.answers);
  }

  /** Get all answer log entries. */
  getAnswerLog(): AnswerLogEntry[] {
    return [...this.answers];
  }
}