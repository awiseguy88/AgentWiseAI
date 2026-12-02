/**
 * Architecture Fitness Gate — public API.
 *
 * Self-hosted Node/TypeScript + Postgres + GitHub App that enforces
 * architecture rules on agent-written pull requests.
 *
 * - import-graph: build a dependency graph from JS/TS source files
 * - policy: load and evaluate a policy pack (allowed/forbidden import edges,
 *   module ownership, change-locality budget)
 * - gate: run the gate and report a pass/fail verdict with the offending
 *   dependency path
 */

export { buildGraph, type ImportGraph, type ImportEdge, type FileNode } from './import-graph.js';
export {
  loadPolicyPack,
  evaluate,
  type PolicyPack,
  type Rule,
  type Layer,
  type Violation,
  type Verdict,
} from './policy.js';
export { runGate, type GateOptions } from './gate.js';