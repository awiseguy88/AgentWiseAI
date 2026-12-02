#!/usr/bin/env node
/**
 * Architecture Fitness Gate — CLI entry point.
 *
 * Usage:
 *   architecture-fitness-gate check --repo <path> --policy <pack.yaml>
 *   architecture-fitness-gate check --repo <path> --policy <pack.yaml> --changed-files file1,file2
 */

import { runGate } from './gate.js';

const args = process.argv.slice(2);
let command: string | undefined;
const opts: Record<string, string> = {};

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === 'check') {
    command = 'check';
  } else if (arg.startsWith('--') && i + 1 < args.length) {
    opts[arg.slice(2)] = args[++i];
  }
}

if (command !== 'check') {
  console.error('Usage: architecture-fitness-gate check --repo <path> --policy <pack.yaml> [--changed-files f1,f2]');
  process.exit(1);
}

if (!opts['repo'] || !opts['policy']) {
  console.error('Error: --repo and --policy are required.');
  process.exit(1);
}

const changedFiles = opts['changed-files'] ? opts['changed-files'].split(',').map((s) => s.trim()) : undefined;

void runGate({
  repo: opts['repo'],
  policy: opts['policy'],
  changedFiles,
}).then((verdict) => {
  process.exit(verdict.passed ? 0 : 1);
}).catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(2);
});