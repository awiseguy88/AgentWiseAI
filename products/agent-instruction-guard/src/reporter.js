import fs from 'node:fs';
import path from 'node:path';

const FOOTER = 'Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/';

const RISK_COLORS = {
  high: { bg: '#fdecea', fg: '#b3261e', label: 'high' },
  medium: { bg: '#fff4e0', fg: '#8a5300', label: 'medium' },
  low: { bg: '#e8f5e9', fg: '#1b5e20', label: 'low' }
};

function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function riskBadge(risk) {
  const palette = RISK_COLORS[risk] || RISK_COLORS.low;
  return `<span class="badge" style="background:${palette.bg};color:${palette.fg}">${esc(palette.label)}</span>`;
}

function summaryCards(summary) {
  const s = summary || {};
  const byRisk = s.byRisk || {};
  const byCategory = s.byCategory || {};
  const cards = [
    ['Files scanned', s.filesScanned ?? 0],
    ['Findings', s.findings ?? 0],
    ['Suppressed', s.suppressed ?? 0]
  ];
  const riskBadges = ['high', 'medium', 'low']
    .map((risk) => `<div class="risk-row"><span>${esc(risk)}</span>${riskBadge(risk)}<strong>${byRisk[risk] ?? 0}</strong></div>`)
    .join('');
  const categoryRows = Object.keys(byCategory).length > 0
    ? Object.entries(byCategory).map(([cat, count]) => `<tr><td>${esc(cat)}</td><td class="num">${count}</td></tr>`).join('')
    : '<tr><td colspan="2" class="muted">none</td></tr>';
  return `
  <section class="cards">
    ${cards.map(([label, value]) => `<div class="card"><div class="card-value">${esc(value)}</div><div class="card-label">${esc(label)}</div></div>`).join('')}
  </section>
  <section class="split">
    <div class="panel">
      <h2>By risk (non-suppressed)</h2>
      ${riskBadges}
    </div>
    <div class="panel">
      <h2>By category (non-suppressed)</h2>
      <table class="mini"><tbody>${categoryRows}</tbody></table>
    </div>
  </section>`;
}

function findingsTable(findings) {
  if (!Array.isArray(findings) || findings.length === 0) {
    return '<p class="empty">No findings — this target is clean.</p>';
  }
  const rows = findings.map((f) => {
    const suppressed = f.suppressed ? 'yes' : 'no';
    return `<tr${f.suppressed ? ' class="suppressed"' : ''}>
      <td class="file">${esc(f.file)}</td>
      <td class="num">${esc(f.line)}</td>
      <td class="num">${esc(f.column)}</td>
      <td>${esc(f.category)}</td>
      <td>${riskBadge(f.risk)}</td>
      <td class="num">${esc(f.severity)}</td>
      <td class="snippet">${esc(f.snippet)}</td>
      <td class="msg">${esc(f.message)}</td>
      <td class="num">${esc(suppressed)}</td>
    </tr>`;
  }).join('');
  return `<table class="findings">
    <thead><tr>
      <th>File</th><th>Line</th><th>Column</th><th>Category</th><th>Risk</th><th>Severity</th><th>Snippet</th><th>Message</th><th>Suppressed?</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

/**
 * Render a full HTML5 report (inline CSS, no external assets) for a scan report.
 */
export function renderScanHtml(report) {
  const r = report || {};
  const summary = r.summary || {};
  const status = r.status === 'fail' ? 'fail' : 'pass';
  const statusColor = status === 'fail' ? '#b3261e' : '#1b5e20';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.tool || 'agent-instruction-guard')} — scan report</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f6f7f9; color: #1f2328; }
  header { border-bottom: 2px solid #d0d7de; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { margin: 0 0 8px; font-size: 24px; }
  h2 { margin: 0 0 12px; font-size: 15px; text-transform: uppercase; letter-spacing: .04em; color: #57606a; }
  .meta { font-size: 13px; color: #57606a; word-break: break-all; }
  .meta code { background: #eaeef2; padding: 1px 6px; border-radius: 4px; }
  .status { display: inline-block; padding: 3px 12px; border-radius: 999px; font-weight: 700; font-size: 13px; color: #fff; background: ${statusColor}; }
  .cards { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
  .card { flex: 1 1 160px; background: #fff; border: 1px solid #d0d7de; border-radius: 10px; padding: 16px; }
  .card-value { font-size: 28px; font-weight: 700; }
  .card-label { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: #57606a; margin-top: 4px; }
  .split { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
  .panel { flex: 1 1 260px; background: #fff; border: 1px solid #d0d7de; border-radius: 10px; padding: 16px; }
  .risk-row { display: flex; align-items: center; gap: 10px; padding: 4px 0; font-size: 14px; }
  .risk-row span:first-child { text-transform: capitalize; width: 70px; color: #57606a; }
  .badge { display: inline-block; padding: 1px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; }
  .findings { border: 1px solid #d0d7de; border-radius: 10px; overflow: hidden; }
  .findings th, .findings td { border-bottom: 1px solid #eaeef2; padding: 8px 10px; text-align: left; vertical-align: top; }
  .findings th { background: #f6f7f9; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #57606a; }
  .findings tr.suppressed td { opacity: .55; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .file { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .snippet { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; max-width: 340px; word-break: break-word; }
  .msg { max-width: 260px; }
  .mini td { padding: 4px 0; border-bottom: 1px solid #eaeef2; }
  .muted, .empty { color: #57606a; }
  footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #d0d7de; font-size: 13px; color: #57606a; }
  footer a { color: #0969da; }
</style>
</head>
<body>
<header>
  <h1>${esc(r.tool || 'agent-instruction-guard')} <span class="status">${esc(status.toUpperCase())}</span></h1>
  <div class="meta">Version <code>${esc(r.version || '')}</code> · Generated ${esc(r.generatedAt || '')}</div>
  <div class="meta">Target <code>${esc(r.target || '')}</code></div>
</header>
${summaryCards(summary)}
<section>
  <h2>Findings (${esc(summary.findings ?? 0)})</h2>
  ${findingsTable(r.findings)}
</section>
<footer>${esc(FOOTER)}</footer>
</body>
</html>
`;
}

/**
 * Write report.json + report.html into outDir; returns both paths.
 */
export function writeReport(outDir, report) {
  const dir = path.resolve(outDir);
  fs.mkdirSync(dir, { recursive: true });
  const jsonPath = path.join(dir, 'report.json');
  const htmlPath = path.join(dir, 'report.html');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(htmlPath, renderScanHtml(report), 'utf8');
  return { jsonPath, htmlPath };
}