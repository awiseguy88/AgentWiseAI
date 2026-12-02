// Shared domain types for Agent Claim Guardrail

/** Verdict returned by the scan API. */
export type Verdict = 'block' | 'flag' | 'allow';

/** Severity of a policy rule. */
export type Severity = 'block' | 'flag';

/** Category of a policy rule for grouping/filtering. */
export type PolicyCategory =
  | 'pricing'
  | 'refunds'
  | 'discounts'
  | 'status'
  | 'shipping'
  | 'general';

/** A "never say" policy rule. */
export interface PolicyRule {
  /** Unique rule identifier. */
  id: string;
  /** Team this rule belongs to. */
  team: string;
  /** Exact phrase the agent must never say. */
  phrase: string;
  /** What happens when the phrase is matched. */
  severity: Severity;
  /** Category for grouping. */
  category: PolicyCategory;
  /** Human-readable description of why this is banned. */
  description: string;
  /** When the rule was created. */
  createdAt: Date;
  /** Who created the rule. */
  createdBy: string;
}

/** Result of scanning an answer against policies. */
export interface JudgeResult {
  /** Final verdict. */
  verdict: Verdict;
  /** ID of the matched policy rule, or null if allowed. */
  ruleId: string | null;
  /** The matched policy, or null if allowed. */
  policy: PolicyRule | null;
  /** Reason for the verdict. */
  reason?: string;
  /** Confidence score for judge matches (0-1). */
  confidence?: number;
}

/** An entry in the immutable answer log. */
export interface AnswerLogEntry {
  /** Unique entry identifier. */
  id: string;
  /** Team the answer belongs to. */
  team: string;
  /** The answer text. */
  answer: string;
  /** Verdict for this answer. */
  verdict: Verdict;
  /** ID of the matched policy rule, or null. */
  ruleId: string | null;
  /** User who submitted the answer. */
  submittedBy: string;
  /** When the answer was logged. */
  timestamp: Date;
  /** Hash of this entry (for chain integrity). */
  hash: string;
  /** Hash of the previous entry (for chain integrity). */
  previousHash: string;
}

/** Review queue item for flagged answers. */
export interface ReviewQueueItem {
  /** The log entry being reviewed. */
  entry: AnswerLogEntry;
  /** Reason the answer was flagged. */
  reason: string;
  /** When the review was requested. */
  requestedAt: Date;
  /** Review status. */
  status: 'pending' | 'reviewed' | 'dismissed' | 'escalated';
  /** Reviewer who handled it. */
  reviewedBy?: string;
  /** When the review was completed. */
  reviewedAt?: Date;
  /** Review notes. */
  reviewNotes?: string;
}

/** Store interface for persistence. */
export interface Store {
  /** Add a policy rule. */
  addPolicy(rule: PolicyRule): void;
  /** List policies for a team. */
  listPolicies(team: string): PolicyRule[];
  /** Check if a phrase matches any policy for a team. */
  checkPhrase(team: string, phrase: string): boolean;
  /** Scan an answer and return a verdict. */
  scan(team: string, answer: string): JudgeResult;
  /** Log an answer to the immutable log. */
  logAnswer(team: string, answer: string, submittedBy: string): void;
  /** Get the last answer log entry. */
  lastAnswerLogEntry(): AnswerLogEntry | undefined;
  /** Tamper with the last entry (for testing). */
  tamperLastEntry(newVerdict: Verdict): AnswerLogEntry;
  /** Verify the integrity of the answer log. */
  verifyLogIntegrity(): boolean;
  /** Get all answer log entries. */
  getAnswerLog(): AnswerLogEntry[];
}