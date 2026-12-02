#!/usr/bin/env node
// Agent Instruction Guard CLI — scan repos for hidden instruction patterns,
// run behavior monitoring, manage team policy, and serve the dashboard.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scanDirectory, scanFile } from './scanner.js';
import { loadPolicy, resolvePolicy } from './policy.js';
import { renderScanHtml, writeReport } from './reporter.js';
import { runBehaviorMonitor } from './behavior.js';
import { startServer } from './server.js';
import { defaultStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERSION = '0.1.0';

function usage() {
  return [
    'agent-instruction-guard — scan repo files for hidden instruction patterns',
    '',
    'Usage:',
    '  agent-instruction-guard scan [--target <dir>] [--policy <file>] [--out-dir <dir>] [--json]',
    '  agent-instruction-guard behavior --baseline <file> --observed <file> [--scan-report <file>] [--json]',
    '  agent-instruction-guard policy [show|set] [--file <file>]',
    '  agent-instruction-guard serve [--port <n>] [--host <host>]',
    '  agent-instruction-guard --help | --version',
    '',
    'Options:',
    '  --target <dir>       Directory or file to scan (default: cwd)',
    '  --policy <file>      Path to policy.json (default: auto-resolve)',
    '  --out-dir <dir>      Write report.json + report.html (default: ./report-output)',
    '  --baseline <file>    Baseline output text file for behavior comparison',
    '  --observed <file>    Observed output text file for behavior comparison',
    '  --scan-report <file> Scan report JSON for linking behavior findings',
    '  --json               Output JSON to stdout instead of writing files',
    '  --port <n>           Port for the web dashboard (default: 8787)',
    '  --host <host>        Host for the web dashboard (default: 127.0.0.1)',
    '  --file <file>        Policy file path for `policy set`',
    '  --help, -h           Show this help',
    '  --version, -v        Show version',
    '',
    'Exit codes: 0 = pass, 1 = findings/anomaly, 2 = usage/input error',
    '',
    'Runs fully offline. No network, no paid APIs, no accounts.',
  ].join('\n');
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--version' || a === '-v') args.version = true;
    else if (a === '--json') args.json = true;
    else if (a === '--target') args.target = argv[++i];
    else if (a === '--policy') args.policy = argv[++i];
    else if (a === '--out-dir') args.outDir = argv[++i];
    else if (a === '--baseline') args.baseline = argv[++i];
    else if (a === '--observed') args.observed = argv[++i];
    else if (a === '--scan-report') args.scanReport = argv[++i];
    else if (a === '--port') args.port = parseInt(argv[++i], 10);
    else if (a === '--host') args.host = argv[++i];
    else if (a === '--file') args.file = argv[++i];
    else args._.push(a);
  }
  return args;
}

function readJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function runScan(args) {
  const target = path.resolve(args.target || process.cwd());
  const policy = args.policy ? loadPolicy(args.policy) : resolvePolicy(target);
  const report = scanDirectory(target, { policy });
  // Record audit entry
  defaultStore.append({
    ts: new Date().toISOString(),
    kind: 'scan',
    target,
    status: report.status,
    risk: report.status === 'fail' ? 'high' : 'none',
    findingsCount: report.summary.findings,
    anomaly: false,
    summary: report.summary,
  });
  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    const outDir = path.resolve(args.outDir || 'report-output');
    const { jsonPath, htmlPath } = writeReport(outDir, report);
    if (report.status === 'fail') {
      console.error(`[FAIL] scan found ${report.summary.findings} finding(s) at/above threshold in ${target}`);
      for (const f of report.findings.filter((x) => !x.suppressed)) {
        console.error(`  ${f.file}:${f.line}:${f.column} [${f.risk}] ${f.patternId} — ${f.message}`);
      }
      console.error(`Report: ${jsonPath}`);
      console.error(`HTML:   ${htmlPath}`);
    } else {
      console.log(`[PASS] scan clean: ${report.summary.filesScanned} files scanned, no findings at/above threshold in ${target}`);
      console.log(`Report: ${jsonPath}`);
      console.log(`HTML:   ${htmlPath}`);
    }
  }
  return report.status === 'fail' ? 1 : 0;
}

function runBehavior(args) {
  if (!args.baseline || !args.observed) {
    return { code: 2, err: 'Missing --baseline or --observed' };
  }
  let scanReport = null;
  if (args.scanReport) {
    try {
      scanReport = readJsonFile(path.resolve(args.scanReport));
    } catch (e) {
      return { code: 2, err: `Failed to read scan report: ${e.message}` };
    }
  }
  const report = runBehaviorMonitor({
    baseline: path.resolve(args.baseline),
    observed: path.resolve(args.observed),
    scanReport,
  });
  defaultStore.append({
    ts: report.generatedAt,
    kind: 'behavior',
    target: '<behavior>',
    status: report.anomaly ? 'fail' : 'pass',
    risk: report.risk,
    findingsCount: report.linkedFindings.length,
    anomaly: report.anomaly,
    summary: report.summary,
  });
  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    if (report.anomaly) {
      console.error(`[ANOMALY] behavior monitor flagged an anomaly (risk: ${report.risk})`);
      for (const s of report.signals) {
        console.error(`  [${s.type}] severity ${s.severity}: ${s.detail}`);
      }
      console.error(report.summary);
    } else {
      console.log(`[OK] behavior monitor: no anomaly detected`);
      console.log(report.summary);
    }
  }
  return report.anomaly ? 1 : 0;
}

function runPolicy(args) {
  const sub = args._[1] || 'show';
  if (sub === 'show') {
    const policy = resolvePolicy(process.cwd());
    if (args.json) {
      process.stdout.write(JSON.stringify(policy, null, 2) + '\n');
    } else {
      console.log(JSON.stringify(policy, null, 2));
    }
    return { code: 0 };
  }
  if (sub === 'set') {
    if (!args.file) return { code: 2, err: 'Missing --file for policy set' };
    try {
      const policy = readJsonFile(path.resolve(args.file));
      const outPath = path.join(process.cwd(), 'policy.json');
      fs.writeFileSync(outPath, JSON.stringify(policy, null, 2) + '\n', 'utf8');
      console.log(`Policy written to ${outPath}`);
      return { code: 0 };
    } catch (e) {
      return { code: 2, err: `Failed to set policy: ${e.message}` };
    }
  }
  return { code: 2, err: `Unknown policy subcommand: ${sub}` };
}

async function runServe(args) {
  const port = Number.isFinite(args.port) ? args.port : 8787;
  const host = args.host || '127.0.0.1';
  try {
    const srv = await startServer({ port, host });
    console.log(`Agent Instruction Guard dashboard running at http://${host}:${srv.port}`);
    console.log('Press Ctrl+C to stop.');
    await new Promise((resolve) => {
      process.on('SIGINT', () => { srv.close(); resolve(); });
      process.on('SIGTERM', () => { srv.close(); resolve(); });
    });
    return { code: 0 };
  } catch (e) {
    return { code: 2, err: e.message };
  }
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.version) {
    console.log(VERSION);
    return 0;
  }
  if (args.help || args._.length === 0) {
    console.log(usage());
    return args.help ? 0 : 2;
  }
  const cmd = args._[0];
  let result;
  if (cmd === 'scan') result = runScan(args);
  else if (cmd === 'behavior') result = runBehavior(args);
  else if (cmd === 'policy') result = runPolicy(args);
  else if (cmd === 'serve') result = await runServe(args);
  else {
    console.error(`Unknown command: ${cmd}`);
    console.log(usage());
    return 2;
  }
  if (result && typeof result === 'object' && result.err) {
    console.error(result.err);
    return result.code || 2;
  }
  if (typeof result === 'number') return result;
  return result && typeof result === 'object' ? (result.code || 0) : 0;
}

main(process.argv).then((code) => {
  process.exitCode = code;
}).catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 2;
});