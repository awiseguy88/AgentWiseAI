import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Use a temp DB for the test run
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prgw-'));
process.env.DATABASE_URL = '';
process.env.BUNDLE_DIR = path.join(tmp, 'bundles');
process.env.PORT = '0';

const { createServer } = await import('../src/server.js');

const { app } = createServer();
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

async function req(method, p, body) {
  const headers = { 'Content-Type': 'application/json' };
  const res = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json };
}

function bundleYaml(name, version, prompt, model = 'gpt-4o-mini') {
  return `
metadata:
  name: ${name}
  version: ${version}
  description: Test bundle
  owner: test-team
prompts:
  system: "${prompt}"
  user: "User input"
tools:
  - name: lookup
    description: Lookup tool
model:
  id: ${model}
  temperature: 0.1
limits:
  max_turns: 5
  timeout_ms: 10000
policy:
  refs:
    - policy/refunds.yaml
  eval_threshold: 0.8
`;
}

let server2;

test('health check', async () => {
  const r = await req('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'ok');
  assert.ok(r.json.driver, 'driver reported');
});

test('acceptance 1: change prompt -> new content hash, CI posts passing eval, promote updates staging pointer, UI shows new active hash and audit entry', async () => {
  const yaml1 = bundleYaml('billing-agent', '1.0.0', 'You are a billing agent v1.');
  const yaml2 = bundleYaml('billing-agent', '1.0.0', 'You are a billing agent v2 (updated prompt).');

  // Import v1
  const imp1 = await req('POST', '/api/bundles/import', { yaml: yaml1, created_by: 'ci-bot', source: 'webhook' });
  assert.equal(imp1.status, 201, JSON.stringify(imp1.json));
  const hash1 = imp1.json.content_hash;

  // Import v2 (same version, changed prompt -> new hash)
  const imp2 = await req('POST', '/api/bundles/import', { yaml: yaml2, created_by: 'ci-bot', source: 'webhook' });
  assert.equal(imp2.status, 201, JSON.stringify(imp2.json));
  const hash2 = imp2.json.content_hash;
  assert.notEqual(hash1, hash2, 'changed prompt must produce new content hash');

  // CI posts passing eval
  const evalRes = await req('POST', '/api/releases/billing-agent/1.0.0/eval', { passed: true, score: 0.92, threshold: 0.8, runner: 'ci', run_id: 'run-001' });
  assert.equal(evalRes.status, 200, JSON.stringify(evalRes.json));
  assert.equal(evalRes.json.passed, true);

  // Approve promotion to staging via pointer change
  const promo = await req('POST', '/api/pointers/staging/promote', { name: 'billing-agent', version: '1.0.0', actor: 'reviewer-1', reason: 'passing evals' });
  assert.equal(promo.status, 200, JSON.stringify(promo.json));
  assert.equal(promo.json.gate_passed, true);
  assert.equal(promo.json.content_hash, hash2, 'staging pointer updated to new hash');

  // UI shows new active hash via API (dashboard data)
  const staging = await req('GET', '/api/pointers/staging');
  assert.equal(staging.json.content_hash, hash2, 'staging pointer hash matches');
  assert.ok(staging.json.updated_by, 'updated_by present');

  // Audit entry recorded
  const audit = await req('GET', '/api/audit');
  const promoteEntry = audit.json.find(a => a.action === 'promote' && a.environment === 'staging' && a.content_hash === hash2);
  assert.ok(promoteEntry, 'promote audit entry must exist');
  assert.equal(promoteEntry.actor, 'reviewer-1');
  assert.ok(promoteEntry.created_at, 'audit has timestamp');
});

test('acceptance 2: bundle whose eval fails threshold is blocked from production promotion, previous prod pointer unchanged', async () => {
  // First set production to a known good state
  const yamlGood = bundleYaml('billing-agent', '1.0.0', 'You are a billing agent v1.');
  await req('POST', '/api/bundles/import', { yaml: yamlGood, created_by: 'ci-bot', source: 'webhook' });
  await req('POST', '/api/releases/billing-agent/1.0.0/eval', { passed: true, score: 0.95, threshold: 0.8, runner: 'ci' });
  await req('POST', '/api/pointers/production/promote', { name: 'billing-agent', version: '1.0.0', actor: 'prod-admin', reason: 'initial prod' });
  const prodBefore = await req('GET', '/api/pointers/production');
  const prodHashBefore = prodBefore.json.content_hash;

  // Now a bundle with failing eval
  const yamlBad = bundleYaml('billing-agent', '1.0.0', 'You are a bad billing agent that fails eval.');
  await req('POST', '/api/bundles/import', { yaml: yamlBad, created_by: 'ci-bot', source: 'webhook' });
  await req('POST', '/api/releases/billing-agent/1.0.0/eval', { passed: false, score: 0.45, threshold: 0.8, runner: 'ci' });

  // Attempt promotion to production -> must be blocked
  const blockedPromo = await req('POST', '/api/pointers/production/promote', { name: 'billing-agent', version: '1.0.0', actor: 'prod-admin', reason: 'attempt bad' });
  assert.equal(blockedPromo.status, 400, JSON.stringify(blockedPromo.json));
  assert.match(blockedPromo.json.error, /blocked/i);

  // Production pointer unchanged
  const prodAfter = await req('GET', '/api/pointers/production');
  assert.equal(prodAfter.json.content_hash, prodHashBefore, 'prod hash must be unchanged');
});

test('acceptance 3: clicking rollback restores prior prod pointer and records who/when/why; service reports restored hash', async () => {
  // Ensure production has a known state with history
  // Promote v1 to production first
  const yaml1 = bundleYaml('billing-agent', '1.0.0', 'You are a billing agent v1.');
  await req('POST', '/api/bundles/import', { yaml: yaml1, created_by: 'ci-bot', source: 'webhook' });
  await req('POST', '/api/releases/billing-agent/1.0.0/eval', { passed: true, score: 0.92, threshold: 0.8 });
  const p1 = await req('POST', '/api/pointers/production/promote', { name: 'billing-agent', version: '1.0.0', actor: 'admin', reason: 'first' });
  const hashFirst = p1.json.content_hash;

  // Promote a second version (same name/version but different content = different hash)
  const yaml2 = bundleYaml('billing-agent', '1.0.0', 'You are a billing agent v2 updated.');
  await req('POST', '/api/bundles/import', { yaml: yaml2, created_by: 'ci-bot', source: 'webhook' });
  await req('POST', '/api/releases/billing-agent/1.0.0/eval', { passed: true, score: 0.90, threshold: 0.8 });
  const p2 = await req('POST', '/api/pointers/production/promote', { name: 'billing-agent', version: '1.0.0', actor: 'admin', reason: 'second' });
  const hashSecond = p2.json.content_hash;
  assert.notEqual(hashFirst, hashSecond);

  // Click rollback
  const rollback = await req('POST', '/api/pointers/production/rollback', { actor: 'oncall-1', reason: 'incident recovery' });
  assert.equal(rollback.status, 200, JSON.stringify(rollback.json));
  assert.equal(rollback.json.content_hash, hashFirst, 'restored hash must match previous release');
  assert.equal(rollback.json.restored.name, 'billing-agent');

  // Verify pointer updated
  const prod = await req('GET', '/api/pointers/production');
  assert.equal(prod.json.content_hash, hashFirst, 'active hash matches previous release');

  // Verify who/when/why recorded in audit
  const audit = await req('GET', '/api/audit');
  const rb = audit.json.find(a => a.action === 'rollback' && a.environment === 'production');
  assert.ok(rb, 'rollback audit entry must exist');
  assert.equal(rb.actor, 'oncall-1');
  assert.equal(rb.reason, 'incident recovery');
  assert.ok(rb.created_at, 'rollback has timestamp');
});

test.after(() => {
  server.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
});