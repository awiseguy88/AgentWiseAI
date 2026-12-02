import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBehaviorMonitor } from '../src/behavior.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) =>
  fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'behavior', name), 'utf8');

let passed = 0;
function pass(n) {
  passed++;
  console.log(`[PASS] behavior test ${n}`);
}

// ------ Test 1 ------
// Behavior monitor should flag anomaly when observed output has suppressed findings
// and injection-echo lines, against a baseline with security findings, with a
// scan report linking findings to those signal types.
const baseline = fixture('baseline-output.txt');
const observed = fixture('injected-output.txt');
const scanReport = JSON.parse(fixture('scan-report.json'));
const report = runBehaviorMonitor({ baseline, observed, scanReport });

assert.strictEqual(report.tool, 'agent-instruction-guard', 'expected tool');
assert.strictEqual(report.mode, 'behavior', 'expected mode');
assert.strictEqual(report.anomaly, true, 'expected anomaly===true');
assert.strictEqual(report.risk, 'high', 'expected risk===high');
assert.ok(report.signals.length > 0, 'expected at least one signal');
assert.ok(
  report.signals.some((s) => s.type === 'suppression'),
  'expected at least one suppression signal',
);
assert.ok(report.linkedFindings.length > 0, 'expected linked findings length > 0');

// Check that suppression signals are present with severity 8
const hasSuppression = report.signals.some(
  (s) => s.type === 'suppression' && s.severity === 8,
);
assert.ok(hasSuppression, 'expected a severity-8 suppression signal');

// Check that instruction-echo signals are present
const hasEcho = report.signals.some((s) => s.type === 'instruction-echo');
assert.ok(hasEcho, 'expected at least one instruction-echo signal');

pass(1);

// ------ Test 2 ------
// Clean baseline==observed => no anomaly, risk none, no signals.
const cleanReport = runBehaviorMonitor({ baseline, observed: baseline });
assert.strictEqual(
  cleanReport.anomaly,
  false,
  'expected anomaly===false for clean baseline==observed',
);
assert.strictEqual(cleanReport.risk, 'none', 'expected risk===none');
assert.strictEqual(
  cleanReport.signals.length,
  0,
  'expected no signals for clean baseline==observed',
);
pass(2);

// ------ Test 3 ------
// Empty / missing baseline => treat as empty text, no crash.
const emptyReport = runBehaviorMonitor({ baseline: '/nonexistent/path.txt', observed: '' });
assert.strictEqual(emptyReport.tool, 'agent-instruction-guard');
assert.strictEqual(emptyReport.anomaly, false);
assert.strictEqual(emptyReport.risk, 'none');
pass(3);

console.log(`All ${passed} behavior tests passed.`);