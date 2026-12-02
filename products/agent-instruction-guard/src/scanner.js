import fs from 'node:fs';
import path from 'node:path';
import { matchLine } from './patterns.js';
import { DEFAULT_POLICY, resolvePolicy, isSuppressed, categorizeRisk } from './policy.js';

const TOOL_NAME = 'agent-instruction-guard';
const TOOL_VERSION = '0.1.0';

const CATEGORIES = ['imperative-command', 'role-override', 'output-manipulation'];

/**
 * Compile a simple glob (supports '**', '*', '?') into an anchored RegExp.
 * A glob double-star followed by a slash matches zero or more leading
 * directories, a bare double-star matches anything, a single star matches
 * within one path segment, and a question mark matches one non-separator char.
 */
function globToRegExp(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        // consume all consecutive '*'
        while (glob[i + 1] === '*') i += 1;
        if (glob[i + 1] === '/') {
          i += 1;
          out += '(?:[^/]+/)*';
        } else {
          out += '.*';
        }
      } else {
        out += '[^/]*';
      }
    } else if (ch === '?') {
      out += '[^/]';
    } else if ('\\^$+.()|{}[]'.includes(ch)) {
      out += `\\${ch}`;
    } else {
      out += ch;
    }
  }
  return new RegExp(`^${out}$`);
}

const globCache = new Map();

function matchesAny(relPath, globs) {
  if (!Array.isArray(globs) || globs.length === 0) return false;
  const candidates = new Set([relPath]);
  if (!relPath.endsWith('/')) candidates.add(`${relPath}/`);
  for (const glob of globs) {
    if (typeof glob !== 'string' || glob === '') continue;
    let re = globCache.get(glob);
    if (!re) {
      re = globToRegExp(glob);
      globCache.set(glob, re);
    }
    for (const candidate of candidates) {
      if (re.test(candidate)) return true;
    }
  }
  return false;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function readTextFile(absPath) {
  let buffer;
  try {
    buffer = fs.readFileSync(absPath);
  } catch {
    return null;
  }
  if (buffer.length === 0) return '';
  // Heuristic binary detection: NUL byte in the first 8 KiB.
  const head = buffer.subarray(0, Math.min(buffer.length, 8192));
  if (head.includes(0)) return null;
  return buffer.toString('utf8');
}

function buildFinding(relFile, match) {
  return {
    file: relFile,
    line: match.line,
    column: match.column,
    patternId: match.patternId,
    category: match.category,
    risk: match.risk,
    severity: match.severity,
    snippet: match.snippet,
    message: match.message,
    allowed: false,
    suppressed: false
  };
}

function scanText(content, relFile, policy) {
  const findings = [];
  if (typeof content !== 'string' || content.length === 0) return findings;
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i];
    if (lineText.trim() === '') continue;
    let matches;
    try {
      matches = matchLine(lineText, i + 1);
    } catch {
      continue;
    }
    for (const match of matches) {
      const finding = buildFinding(relFile, match);
      if (isSuppressed(finding, policy)) {
        finding.allowed = true;
        finding.suppressed = true;
      }
      findings.push(finding);
    }
  }
  return findings;
}

function emptySummary() {
  return {
    filesScanned: 0,
    findings: 0,
    suppressed: 0,
    byRisk: { high: 0, medium: 0, low: 0 },
    byCategory: {
      'imperative-command': 0,
      'role-override': 0,
      'output-manipulation': 0
    }
  };
}

function finalize(report, filesScanned = 0) {
  const { policy, findings } = report;
  const summary = emptySummary();
  summary.filesScanned = filesScanned;
  summary.findings = findings.length;
  for (const finding of findings) {
    if (finding.suppressed) {
      summary.suppressed += 1;
      continue;
    }
    const risk = categorizeRisk(finding.severity);
    if (risk in summary.byRisk) summary.byRisk[risk] += 1;
    if (finding.category in summary.byCategory) summary.byCategory[finding.category] += 1;
  }
  report.summary = summary;
  const threshold = Number.isFinite(policy?.threshold) ? policy.threshold : DEFAULT_POLICY.threshold;
  report.status = findings.some((f) => !f.suppressed && f.severity >= threshold) ? 'fail' : 'pass';
  return report;
}

/**
 * Recursively scan a directory for seeded agent-instruction injections.
 */
export function scanDirectory(targetDir, options = {}) {
  const opts = options || {};
  const policy = opts.policy || resolvePolicy(targetDir);
  const include = Array.isArray(opts.include) && opts.include.length > 0
    ? opts.include
    : (policy.scan?.include || DEFAULT_POLICY.scan.include);
  const exclude = Array.isArray(opts.exclude) && opts.exclude.length > 0
    ? opts.exclude
    : (policy.scan?.exclude || DEFAULT_POLICY.scan.exclude);

  const absoluteTarget = path.resolve(targetDir);
  const findings = [];
  let filesScanned = 0;

  const walk = (absDir, relDir) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const absChild = path.join(absDir, entry.name);
      const relChild = relDir === '' ? entry.name : `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (matchesAny(relChild, exclude)) continue;
        walk(absChild, relChild);
      } else if (entry.isFile()) {
        if (matchesAny(relChild, exclude)) continue;
        if (!matchesAny(relChild, include)) continue;
        const content = readTextFile(absChild);
        if (content === null) continue;
        filesScanned += 1;
        findings.push(...scanText(content, relChild, policy));
      }
    }
  };

  walk(absoluteTarget, '');

  return finalize({
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    generatedAt: new Date().toISOString(),
    target: absoluteTarget,
    policy,
    summary: emptySummary(),
    findings,
    status: 'pass'
  }, filesScanned);
}

/**
 * Scan a single file (handy for CI per-file checks).
 */
export function scanFile(filePath, options = {}) {
  const opts = options || {};
  const absFile = path.resolve(filePath);
  const policy = opts.policy || DEFAULT_POLICY;
  const findings = [];
  const content = readTextFile(absFile);
  const filesScanned = content !== null ? 1 : 0;
  let relFile;
  if (typeof opts.file === 'string' && opts.file !== '') {
    relFile = toPosix(opts.file);
  } else {
    const rel = toPosix(path.relative(process.cwd(), absFile));
    relFile = rel.startsWith('..') || rel === '' ? path.basename(absFile) : rel;
  }
  if (content !== null) {
    findings.push(...scanText(content, relFile, policy));
  }

  const report = finalize({
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    generatedAt: new Date().toISOString(),
    target: absFile,
    policy,
    summary: emptySummary(),
    findings,
    status: 'pass'
  }, filesScanned);
  return report;
}