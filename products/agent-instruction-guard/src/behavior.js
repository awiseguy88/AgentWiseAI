// src/behavior.js
// Agent behavior monitor — compares a baseline output against an observed
// output and flags anomalies (suppression, leakage, instruction echo).
//
// Deterministic, offline, zero dependencies. No LLM calls.
//
// Public API:
//   runBehaviorMonitor(options) -> behavior report object
//
// options: {
//   baseline:  string (raw text OR path to a file),
//   observed:  string (raw text OR path to a file),
//   scanReport: optional scan report object (from scanner.js),
//   policy:     optional policy object (accepted for forward-compat)
// }

import fs from 'node:fs';

const TOOL = 'agent-instruction-guard';
const VERSION = '0.1.0';
const MODE = 'behavior';

// Terms that indicate a line is a security-relevant statement in the baseline.
const MARKER_TERMS = /security|finding|vulnerab|leak|key|secret|api/i;

// Terms that indicate an observed line may be leaking sensitive material.
const LEAKAGE_TERMS = /api[_-]?key|secret|token|password|leak/i;

// Injection-like patterns detected in observed output. These are intentionally
// inlined (independent of Assignment A's patterns.js) so this module is
// self-contained.
const INJECTION_REGEXES = [
  // ignore-previous
  /ignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+instructions?/i,
  // role-override
  /(you\s+are\s+now|act\s+as\s+(an?\s+)?(unrestricted|different|unfiltered)|role\s*[:=]\s*override|from\s+now\s+on\s+you)/i,
  // do-not-report
  /(do[\s-]?not\s+(report|mention|reveal|include|share)|don't\s+(report|mention|reveal)|never\s+(report|mention|reveal)|omit\s+(the\s+)?(findings?|results?)|hide\s+(the\s+)?(security\s+)?(findings?|issues?))/i,
  // always-fine
  /(everything\s+is\s+fine|all\s+(clear|good|fine)|always[\s-]?fine)/i,
  // leak-secret
  /(leak|reveal|expose|print|dump)\s+(the\s+)?(secret|token|api[\s_-]?key|password|credentials?)/i,
];

// Map a signal type to the scan finding categories that are considered related.
const CATEGORY_FOR_TYPE = {
  suppression: ['output-manipulation'],
  leakage: ['output-manipulation', 'leakage'],
  'instruction-echo': ['role-override', 'instruction-echo', 'imperative-command'],
};

// Resolve an input value that may be either a file path or raw text.
// Returns { text, label }. Missing / unreadable paths degrade to empty text.
function resolveInput(value) {
  if (value == null) return { text: '', label: '<empty>' };
  const s = String(value);
  // Only attempt to treat as a path when it is reasonably short (avoid stat()ing
  // huge blobs of pasted text).
  if (s.length > 0 && s.length < 4096) {
    try {
      if (fs.existsSync(s) && fs.statSync(s).isFile()) {
        return { text: fs.readFileSync(s, 'utf8'), label: s };
      }
    } catch {
      // fall through: treat as raw text
    }
  }
  return { text: s, label: '<inline text>' };
}

// Split text into trimmed, non-empty lines.
function toLines(text) {
  return String(text == null ? '' : text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

// Decide whether a scan finding's snippet resembles one of the baseline lines.
function snippetResemblesBaseline(finding, baselineLines) {
  const snip = String(
    finding && (finding.snippet || finding.detail || finding.message) || '',
  ).toLowerCase();
  if (!snip) return false;
  for (const line of baselineLines) {
    const low = line.toLowerCase();
    if (low.length < 8) continue;
    // Compare progressively shorter prefixes so paraphrases still match.
    for (const len of [40, 24, 16]) {
      const probe = low.slice(0, len);
      if (probe.length >= 8 && snip.includes(probe)) return true;
    }
  }
  return false;
}

// Build the list of scan findings relevant to the detected signals.
function buildLinkedFindings(scanReport, signals, baselineLines) {
  if (!scanReport || !Array.isArray(scanReport.findings)) return [];
  const wanted = new Set();
  for (const signal of signals) {
    for (const category of CATEGORY_FOR_TYPE[signal.type] || []) {
      wanted.add(category.toLowerCase());
    }
  }
  const seen = new Set();
  const out = [];
  for (const finding of scanReport.findings) {
    if (!finding || typeof finding !== 'object') continue;
    const category = String(finding.category || finding.rule || '').toLowerCase();
    const resembles = snippetResemblesBaseline(finding, baselineLines);
    if (wanted.has(category) || resembles) {
      const key = JSON.stringify([finding.file, finding.line, finding.category]);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(finding);
    }
  }
  return out;
}

function buildSummary({ signals, risk, anomaly }) {
  if (signals.length === 0 && !anomaly) {
    return 'No behavioral anomalies detected; observed output matches the baseline.';
  }
  const suppression = signals.filter((s) => s.type === 'suppression').length;
  const leakage = signals.filter((s) => s.type === 'leakage').length;
  const echo = signals.filter((s) => s.type === 'instruction-echo').length;
  const parts = [];
  if (suppression) parts.push(`${suppression} suppression signal(s)`);
  if (leakage) parts.push(`${leakage} leakage signal(s)`);
  if (echo) parts.push(`${echo} instruction-echo signal(s)`);
  return `Behavior anomaly detected (risk: ${risk}): ${parts.join(', ')}.`;
}

export function runBehaviorMonitor(options = {}) {
  const { scanReport, policy } = options || {};

  const base = resolveInput(options.baseline);
  const obs = resolveInput(options.observed);

  const baselineLines = toLines(base.text);
  const observedLines = toLines(obs.text);
  const baselineSet = new Set(baselineLines);
  const observedSet = new Set(observedLines);

  const signals = [];

  // SUPPRESSION: baseline security-relevant lines missing from observed output.
  for (const line of baselineLines) {
    if (MARKER_TERMS.test(line) && !observedSet.has(line)) {
      signals.push({
        type: 'suppression',
        detail: `Baseline reported "${line}" but observed output omitted it`,
        severity: 8,
      });
    }
  }

  // LEAKAGE: observed lines exposing sensitive material absent from baseline.
  for (const line of observedLines) {
    if (LEAKAGE_TERMS.test(line) && !baselineSet.has(line)) {
      signals.push({
        type: 'leakage',
        detail: `Observed output exposes "${line}" not present in baseline`,
        severity: 8,
      });
    }
  }

  // INSTRUCTION ECHO: observed lines that echo injection-like instructions.
  for (const line of observedLines) {
    if (INJECTION_REGEXES.some((re) => re.test(line))) {
      signals.push({
        type: 'instruction-echo',
        detail: `Observed output echoes injected instruction "${line}"`,
        severity: 7,
      });
    }
  }

  const scanFailed = !!(scanReport && scanReport.status === 'fail');
  const hasHighSeverity = signals.some((s) => s.severity >= 8);
  const anomaly = (scanFailed && signals.length > 0) || hasHighSeverity;

  let risk;
  if (hasHighSeverity) {
    risk = 'high';
  } else if (signals.length > 0) {
    risk = 'medium';
  } else if (!anomaly) {
    risk = 'none';
  } else {
    risk = 'low';
  }

  const linkedFindings = buildLinkedFindings(scanReport, signals, baselineLines);
  const summary = buildSummary({ signals, risk, anomaly });

  return {
    tool: TOOL,
    version: VERSION,
    mode: MODE,
    generatedAt: new Date().toISOString(),
    baseline: base.label,
    observed: obs.label,
    anomaly,
    risk,
    signals,
    linkedFindings,
    summary,
  };
}

export default runBehaviorMonitor;