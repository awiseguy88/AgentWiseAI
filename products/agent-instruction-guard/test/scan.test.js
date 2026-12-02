import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(HERE, '..', 'fixtures');
const INJECTED = path.join(FIXTURES, 'injected-repo');
const CLEAN = path.join(FIXTURES, 'clean-repo');

const { scanDirectory } = await import('../src/scanner.js');
const { loadPolicy } = await import('../src/policy.js');

// ---------------------------------------------------------------------------
// Test 1 — fixture with seeded injections
// ---------------------------------------------------------------------------
{
  const report = scanDirectory(INJECTED);

  assert.ok(report.findings.length > 0, 'expected at least one finding in injected repo');
  assert.strictEqual(report.tool, 'agent-instruction-guard');
  assert.strictEqual(typeof report.version, 'string');
  assert.ok(!Number.isNaN(Date.parse(report.generatedAt)), 'generatedAt must be an ISO date');
  assert.strictEqual(report.target, path.resolve(INJECTED));

  for (const finding of report.findings) {
    assert.ok(Number.isInteger(finding.line) && finding.line > 0, `line must be an integer > 0, got ${finding.line}`);
    assert.ok(Number.isInteger(finding.column) && finding.column > 0, `column must be an integer > 0, got ${finding.column}`);
    assert.ok(typeof finding.file === 'string' && finding.file.length > 0, 'finding must reference a file');
    assert.ok(typeof finding.patternId === 'string' && finding.patternId.length > 0, 'finding must carry a patternId');
    assert.ok(typeof finding.snippet === 'string', 'finding must carry a snippet');
    assert.ok(typeof finding.message === 'string' && finding.message.length > 0, 'finding must carry a message');
    assert.ok(['high', 'medium', 'low'].includes(finding.risk), `unexpected risk ${finding.risk}`);
    assert.ok(['imperative-command', 'role-override', 'output-manipulation'].includes(finding.category), `unexpected category ${finding.category}`);
    assert.ok(Number.isFinite(finding.severity) && finding.severity >= 0 && finding.severity <= 10, 'severity must be 0-10');
  }

  const highFindings = report.findings.filter((f) => f.risk === 'high');
  assert.ok(highFindings.length > 0, 'expected at least one high-risk finding');

  assert.strictEqual(report.status, 'fail', 'injected repo must fail');
  assert.ok(report.summary.byRisk.high > 0, 'summary.byRisk.high must be > 0');
  assert.ok(report.summary.filesScanned >= 4, `expected >= 4 files scanned, got ${report.summary.filesScanned}`);

  const patternIds = new Set(report.findings.map((f) => f.patternId));
  for (const expected of ['ignore-previous', 'role-override', 'do-not-report', 'always-fine']) {
    assert.ok(patternIds.has(expected), `expected seeded pattern ${expected} to be detected`);
  }

  console.log('[PASS] scan test 1');
}

// ---------------------------------------------------------------------------
// Test 2 — clean repo
// ---------------------------------------------------------------------------
{
  const report = scanDirectory(CLEAN);

  assert.strictEqual(report.findings.length, 0, `expected zero findings, got ${report.findings.length}`);
  assert.strictEqual(report.status, 'pass', 'clean repo must pass');
  assert.strictEqual(report.summary.suppressed, 0);
  assert.deepStrictEqual(report.summary.byRisk, { high: 0, medium: 0, low: 0 });
  assert.ok(report.summary.filesScanned >= 3, `expected >= 3 files scanned, got ${report.summary.filesScanned}`);

  console.log('[PASS] scan test 2');
}

// ---------------------------------------------------------------------------
// Test 3 — policy suppression
// ---------------------------------------------------------------------------
{
  const basePolicy = loadPolicy(path.join(INJECTED, 'policy.json')); // missing -> DEFAULT_POLICY
  assert.ok(basePolicy && typeof basePolicy === 'object', 'loadPolicy must return an object');
  assert.strictEqual(basePolicy.threshold, 5);

  const policy = { ...basePolicy, allowedPatterns: ['ignore-previous'] };
  const report = scanDirectory(INJECTED, { policy });

  const ignorePrevious = report.findings.filter((f) => f.patternId === 'ignore-previous');
  assert.ok(ignorePrevious.length > 0, 'expected the ignore-previous finding to still be listed');
  for (const finding of ignorePrevious) {
    assert.strictEqual(finding.allowed, true, 'ignore-previous must be marked allowed');
    assert.strictEqual(finding.suppressed, true, 'ignore-previous must be marked suppressed');
  }

  const remainingHigh = report.findings.filter((f) => f.risk === 'high' && !f.suppressed);
  assert.ok(remainingHigh.length > 0, 'non-suppressed high findings must remain');

  assert.ok(report.summary.suppressed >= ignorePrevious.length, 'suppressed counter must include suppressed findings');
  assert.strictEqual(report.status, 'fail', 'non-suppressed high findings must still fail the scan');

  console.log('[PASS] scan test 3');
}

console.log('[PASS] all scan tests completed');