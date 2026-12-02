// Barrel export for Agent Claim Guardrail domain and store modules.

export type {
  Verdict,
  Severity,
  PolicyCategory,
  PolicyRule,
  JudgeResult,
  AnswerLogEntry,
  ReviewQueueItem,
  Store,
} from './domain/types.js';

export { MemoryStore } from './store/memory.js';

export {
  findPolicyMatch,
  verdictForRule,
  scanAgainstRules,
  normalizePhrase,
} from './domain/policy.js';

export { HeuristicJudge } from './domain/judge.js';

export {
  ScanEngine,
  type ScanResult,
  type ScanEngineConfig,
} from './domain/scan.js';

export {
  appendAnswerLog,
  verifyLogIntegrity,
  hashString,
  generateEntryId,
  hashEntry,
} from './domain/log.js';