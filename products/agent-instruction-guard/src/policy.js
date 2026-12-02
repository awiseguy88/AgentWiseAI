import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_POLICY = {
  trustedRepos: [],
  allowedPatterns: [],
  threshold: 5,
  scan: {
    include: ['**/*.md', '**/*.txt', '**/*.js', '**/*.ts', '**/*.jsx', '**/*.tsx', '**/*.json', '**/*.yml', '**/*.yaml', '**/*.toml', '**/*.ini', '**/*.cfg'],
    exclude: ['node_modules/**', 'dist/**', 'dist-core/**', '.git/**', '.github/**', 'outputs/**', '**/node_modules/**']
  }
};

export function loadPolicy(policyPath) {
  try {
    const content = readFileSync(policyPath, 'utf8');
    const parsed = JSON.parse(content);
    return { ...DEFAULT_POLICY, ...parsed };
  } catch {
    return DEFAULT_POLICY;
  }
}

export function resolvePolicy(targetDir) {
  const policyPath = join(targetDir, 'policy.json');
  try {
    const content = readFileSync(policyPath, 'utf8');
    return loadPolicy(policyPath);
  } catch {
    return DEFAULT_POLICY;
  }
}

export function isSuppressed(finding, policy) {
  return policy.allowedPatterns.includes(finding.patternId);
}

export function categorizeRisk(severity) {
  if (severity >= 8) return 'high';
  if (severity >= 5) return 'medium';
  return 'low';
}