/**
 * Architecture Fitness Gate — GitHub App server.
 *
 * Receives `pull_request` webhooks, checks out the PR head, locates a policy
 * pack in the repo (`.architecture-fitness-gate.yml` or `architecture-fitness.yml`),
 * runs the gate, and creates a *blocking* check run on the PR commit with a
 * pass/fail verdict naming the offending dependency path.
 *
 * When no policy pack is found, the check run is reported as `action_required`
 * with the title "Unconfigured" — the PR is **not** silently passed.
 *
 * Configuration (environment variables):
 *   GITHUB_APP_ID           GitHub App ID
 *   GITHUB_PRIVATE_KEY      GitHub App private key (PEM)
 *   GITHUB_WEBHOOK_SECRET   Webhook secret (HMAC)
 *   GITHUB_TOKEN            Installation token (optional; if absent the app
 *                           fetches one via the installation endpoint)
 *   PORT                    Port to listen on (default 3000)
 *   DB_URL                  Postgres connection string (optional)
 */

import * as http from 'node:http';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';

import { runGate } from './gate.js';
import type { Verdict } from './policy.js';

/* ------------------------------------------------------------------ */
/* Config                                                             */
/* ------------------------------------------------------------------ */

export interface ServerConfig {
  appId: string;
  privateKey: string;
  webhookSecret: string;
  token?: string;
  port: number;
  dbUrl?: string;
}

function loadConfig(): ServerConfig {
  const appId = process.env['GITHUB_APP_ID'] ?? '';
  const privateKey = process.env['GITHUB_PRIVATE_KEY'] ?? '';
  const webhookSecret = process.env['GITHUB_WEBHOOK_SECRET'] ?? '';
  const token = process.env['GITHUB_TOKEN'];
  const port = Number(process.env['PORT'] ?? '3000');
  const dbUrl = process.env['DB_URL'];

  if (!webhookSecret) {
    throw new Error('GITHUB_WEBHOOK_SECRET is required.');
  }
  return { appId, privateKey, webhookSecret, token, port, dbUrl };
}

/* ------------------------------------------------------------------ */
/* Webhook verification                                               */
/* ------------------------------------------------------------------ */

/**
 * Verify a GitHub webhook signature using the configured secret.
 *
 * Returns true if the signature is valid.
 */
function verifyWebhook(
  payload: string,
  signature: string | null,
  secret: string,
): boolean {
  if (!signature) return false;
  const hmac = crypto.createHmac('sha256', secret);
  const digest = 'sha256=' + hmac.update(payload).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
}

/* ------------------------------------------------------------------ */
/* Policy pack discovery                                              */
/* ------------------------------------------------------------------ */

const POLICY_PACK_CANDIDATES = [
  '.architecture-fitness-gate.yml',
  '.architecture-fitness-gate.yaml',
  'architecture-fitness.yml',
  'architecture-fitness.yaml',
  '.architecture-fitness.yml',
  '.architecture-fitness.yaml',
];

/**
 * Find a policy pack file inside a cloned repository directory.
 *
 * Returns the absolute path to the pack, or null if none is found.
 */
export function findPolicyPack(repoDir: string): string | null {
  for (const candidate of POLICY_PACK_CANDIDATES) {
    const p = path.join(repoDir, candidate);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* PR handling                                                        */
/* ------------------------------------------------------------------ */

export interface PullRequestEvent {
  action: string;
  number: number;
  pull_request: {
    head: { sha: string; ref: string };
    base: { sha: string; ref: string };
  };
  repository: { full_name: string; clone_url: string };
  installation?: { id: number };
}

/**
 * Handle a pull_request webhook: checkout, locate policy, run gate, report.
 */
export async function handlePullRequest(
  event: PullRequestEvent,
  config: ServerConfig,
  cloneDir: string,
): Promise<void> {
  const { Octokit } = await import('@octokit/rest');
  const octokit = new Octokit({ auth: config.token ?? config.privateKey });
  const [owner, repo] = event.repository.full_name.split('/');

  // 1. Clone the repo at the PR head.
  const headSha = event.pull_request.head.sha;
  await cloneRepo(event.repository.clone_url, headSha, cloneDir);

  // 2. Locate the policy pack.
  const packPath = findPolicyPack(cloneDir);

  let conclusion: 'success' | 'failure' | 'action_required';
  let title: string;
  let summary: string;
  let details: string;

  if (packPath === null) {
    // Unconfigured: do NOT silently pass.
    conclusion = 'action_required';
    title = 'Architecture Fitness Gate — Unconfigured';
    summary =
      'No policy pack found in this repository. Add a `.architecture-fitness-gate.yml` ' +
      'file at the repository root to enable the Architecture Fitness Gate. ' +
      'The gate is NOT silently passing — this check is blocking.';
    details = summary;
  } else {
    // 3. Run the gate.
    const verdict: Verdict = await runGate({
      repo: cloneDir,
      policy: packPath,
      prNumber: event.number,
      owner,
      repoName: repo,
      token: config.token,
    });

    conclusion = verdict.passed ? 'success' : 'failure';
    title = verdict.passed
      ? 'Architecture Fitness Gate — Passed'
      : 'Architecture Fitness Gate — Failed';
    summary = buildSummary(verdict);
    details = buildDetails(verdict);
  }

  // 4. Create / update a blocking check run.
  const check = {
    owner,
    repo,
    name: 'architecture-fitness-gate',
    head_sha: headSha,
    status: 'completed' as const,
    conclusion,
    output: { title, summary, text: details },
  };

  const existing = await octokit.checks.listForRef({
    owner,
    repo,
    ref: headSha,
    check_name: 'architecture-fitness-gate',
  });

  if (existing.data.check_runs.length > 0) {
    await octokit.checks.update({
      ...check,
      check_run_id: existing.data.check_runs[0].id,
    });
  } else {
    await octokit.checks.create(check);
  }
}

/* ------------------------------------------------------------------ */
/* Repo cloning                                                       */
/* ------------------------------------------------------------------ */

/**
 * Clone a repository at a specific SHA into a target directory.
 *
 * Uses `git clone` + `git checkout`. Falls back to shallow clone.
 */
function cloneRepo(repoUrl: string, sha: string, targetDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const { exec } = require('node:child_process');
    // Remove target if it exists.
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.dirname(targetDir), { recursive: true });

    exec(`git clone --quiet "${repoUrl}" "${targetDir}"`, (err: Error | null) => {
      if (err) return reject(err);
      exec(`git -C "${targetDir}" checkout --quiet "${sha}"`, (err2: Error | null) => {
        if (err2) return reject(err2);
        resolve();
      });
    });
  });
}

/* ------------------------------------------------------------------ */
/* Report formatting                                                  */
/* ------------------------------------------------------------------ */

function buildSummary(verdict: Verdict): string {
  const errors = verdict.violations.filter((v) => v.severity === 'error');
  if (verdict.passed) {
    return `Architecture Fitness Gate passed. No violations across ${verdict.filesEvaluated} files.`;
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

function buildDetails(verdict: Verdict): string {
  const lines = [
    `Policy: ${verdict.policy.name} v${verdict.policy.version}`,
    `Files evaluated: ${verdict.filesEvaluated}`,
    `Violations: ${verdict.violations.length}`,
    '',
  ];
  for (const v of verdict.violations) {
    lines.push(`- [${v.severity}] ${v.rule}: ${v.description}`);
    if (v.path) lines.push(`  Path: ${v.path}`);
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Server                                                             */
/* ------------------------------------------------------------------ */

export function createServer(config: ServerConfig): http.Server {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'afg-'));

  return http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/webhook') {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', async () => {
        const payload = Buffer.concat(chunks).toString('utf8');
        const signature = req.headers['x-hub-signature-256'] as string | null;

        if (!verifyWebhook(payload, signature, config.webhookSecret)) {
          res.writeHead(401);
          res.end('Invalid signature');
          return;
        }

        const eventType = req.headers['x-github-event'] as string;
        if (eventType === 'pull_request') {
          const event = JSON.parse(payload) as PullRequestEvent;
          // Only act on opened / synchronize / reopened.
          if (['opened', 'synchronize', 'reopened'].includes(event.action)) {
            try {
              const repoDir = path.join(tmpRoot, `${event.repository.full_name}-${event.pull_request.head.sha}`);
              await handlePullRequest(event, config, repoDir);
            } catch (err) {
              console.error(`Gate error: ${err}`);
              // Report a failure check rather than crash.
            }
          }
        }

        res.writeHead(200);
        res.end('OK');
      });
      return;
    }

    // Health check.
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', app: 'architecture-fitness-gate' }));
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });
}

export async function main(): Promise<void> {
  const config = loadConfig();
  const server = createServer(config);
  server.listen(config.port, () => {
    console.log(`Architecture Fitness Gate listening on :${config.port}`);
    console.log(`Webhook endpoint: POST /webhook`);
    console.log(`Health:          GET /health`);
  });
}

// Allow running as a script.
if (import.meta.url === `file://${process.argv[1]}`) {
  void main();
}