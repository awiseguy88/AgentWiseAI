/**
 * Architecture Fitness Gate runner.
 *
 * Loads a policy pack, builds an import graph for a repository (or a changed
 * subset), evaluates the policy, and prints a pass/fail verdict naming the
 * offending dependency path.
 *
 * Usage:
 *   npx architecture-fitness-gate check --repo <path> --policy <pack.yaml>
 *   npx architecture-fitness-gate check --repo <path> --policy <pack.yaml> --changed-files file1,file2
 *   npx architecture-fitness-gate check --repo <path> --policy <pack.yaml> --pr <number> --owner <org> --repo <name>
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildGraph, type ImportEdge } from './import-graph.js';
import {
  loadPolicyPack,
  evaluate,
  type PolicyPack,
  type Verdict,
} from './policy.js';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export interface GateOptions {
  repo: string;
  policy: string;
  changedFiles?: string[];
  prNumber?: number;
  owner?: string;
  repoName?: string;
  token?: string; // GitHub token for check-run integration
  failOnWarn?: boolean;
}

/* ------------------------------------------------------------------ */
/* Gate                                                               */
/* ------------------------------------------------------------------ */

/**
 * Run the architecture fitness gate against a repository.
 *
 * Returns the verdict and writes a human-readable report to stdout.
 */
export async function runGate(opts: GateOptions): Promise<Verdict> {
  const repo = path.resolve(opts.repo);
  const pack = loadPolicyPack(opts.policy);

  // Build the import graph for the whole repo.
  const graph = buildGraph({
    root: repo,
    ignore: ['node_modules/', '.git/', 'dist/', 'build/', '.next/'],
  });

  const changedFiles = opts.changedFiles
    ? opts.changedFiles.map((f) => path.resolve(repo, f))
    : [];

  const verdict = evaluate(
    { graph, changedFiles, root: repo },
    pack,
  );

  printReport(verdict, pack, changedFiles, opts.failOnWarn ?? false);

  if (opts.prNumber && opts.owner && opts.repoName && opts.token) {
    await reportToGitHub(opts, verdict);
  }

  return verdict;
}

/** Print a human-readable verdict report to stdout. */
function printReport(
  verdict: Verdict,
  pack: PolicyPack,
  changedFiles: string[],
  failOnWarn: boolean,
): void {
  const errors = verdict.violations.filter((v) => v.severity === 'error');
  const warns = verdict.violations.filter((v) => v.severity === 'warn');

  console.log('═════════════════════════════════════════════════════════════════');
  console.log(` Architecture Fitness Gate — policy "${pack.name}" v${pack.version}`);
  console.log('═════════════════════════════════════════════════════════════════');
  console.log(` Files evaluated: ${verdict.filesEvaluated}`);
  console.log(` Changed files:   ${changedFiles.length}`);
  console.log(` Errors:          ${errors.length}`);
  console.log(` Warnings:        ${warns.length}`);
  console.log('────────────────────────────────────────────────────────────────');

  if (verdict.passed && (!failOnWarn || warns.length === 0)) {
    console.log(' Verdict: PASS ✅  — no architecture violations detected.');
  } else if (!verdict.passed) {
    console.log(' Verdict: FAIL ❌  — architecture rule(s) violated.');
    console.log('');
    console.log(' Offending dependency path(s):');
    for (const v of errors) {
      console.log(`   • ${v.path ?? v.description}`);
      if (v.edge) {
        console.log(`       Rule: ${v.rule}`);
        console.log(`       File: ${v.edge.from}`);
        console.log(`       Imports: ${v.edge.specifier} (line ${v.edge.line})`);
        console.log(`       Kind: ${v.edge.kind}`);
      }
    }
  } else {
    // passed but warnings with failOnWarn
    console.log(' Verdict: FAIL ❌  — warnings treated as failures (--fail-on-warn).');
    console.log('');
    console.log(' Warnings:');
    for (const v of warns) {
      console.log(`   • ${v.path ?? v.description}`);
    }
  }

  if (warns.length > 0 && !(failOnWarn && !verdict.passed)) {
    console.log('');
    console.log(' Warnings (non-blocking):');
    for (const v of warns) {
      console.log(`   • ${v.path ?? v.description}`);
    }
  }

  console.log('═════════════════════════════════════════════════════════════════');
}

/**
 * Report the verdict back to GitHub as a check run (blocking check).
 *
 * Creates or updates a check run on the PR commit with the pass/fail status
 * and the offending dependency path in the output.
 */
async function reportToGitHub(
  opts: GateOptions,
  verdict: Verdict,
): Promise<void> {
  const { Octokit } = await import('@octokit/rest');
  const octokit = new Octokit({ auth: opts.token });

  const owner = opts.owner!;
  const repo = opts.repoName!;
  const ref = `heads/${opts.prNumber !== undefined ? 'main' : 'main'}`; // placeholder; caller sets ref

  const conclusion = (verdict.passed ? 'success' : 'failure') as 'success' | 'failure' | 'action_required';
  const title = verdict.passed
    ? 'Architecture Fitness Gate — Passed'
    : 'Architecture Fitness Gate — Failed';

  const summary = buildCheckSummary(verdict);

  // Find the head SHA of the PR.
  const pr = await octokit.pulls.get({ owner, repo, pull_number: opts.prNumber! });
  const headSha = pr.data.head.sha;

  // Check if a check run already exists for this gate.
  const existing = await octokit.checks.listForRef({
    owner,
    repo,
    ref: headSha,
    check_name: 'architecture-fitness-gate',
  });

  const checkRunPayload = {
    owner,
    repo,
    name: 'architecture-fitness-gate',
    head_sha: headSha,
    status: 'completed' as const,
    conclusion,
    output: {
      title,
      summary,
      text: buildCheckText(verdict),
    },
  };

  if (existing.data.check_runs.length > 0) {
    await octokit.checks.update({
      ...checkRunPayload,
      check_run_id: existing.data.check_runs[0].id,
    });
  } else {
    await octokit.checks.create(checkRunPayload);
  }
}

function buildCheckSummary(verdict: Verdict): string {
  const errors = verdict.violations.filter((v) => v.severity === 'error');
  if (verdict.passed) {
    return `Architecture Fitness Gate passed. No violations detected across ${verdict.filesEvaluated} files.`;
  }
  const lines = [
    `Architecture Fitness Gate failed — ${errors.length} rule violation(s).`,
    '',
    'Offending dependency path(s):',
  ];
  for (const v of errors) {
    lines.push(`- ${v.path ?? v.description}`);
  }
  return lines.join('\n');
}

function buildCheckText(verdict: Verdict): string {
  const lines: string[] = [];
  lines.push(`Policy: ${verdict.policy.name} v${verdict.policy.version}`);
  lines.push(`Files evaluated: ${verdict.filesEvaluated}`);
  lines.push(`Violations: ${verdict.violations.length}`);
  lines.push('');
  for (const v of verdict.violations) {
    lines.push(`- [${v.severity}] ${v.rule}: ${v.description}`);
    if (v.path) lines.push(`  Path: ${v.path}`);
  }
  return lines.join('\n');
}

export default { runGate };
