// src/web/app.js
// Vanilla JS wiring for the Agent Instruction Guard dashboard SPA.
// Zero external dependencies. Uses only fetch + DOM.

const $ = (sel) => document.querySelector(sel);

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function riskBadge(risk) {
  const r = String(risk || 'low').toLowerCase();
  const safe = escapeHtml(r);
  return `<span class="badge badge-${safe}">${safe}</span>`;
}

// Thin wrapper around fetch that parses JSON and throws on non-ok responses.
async function api(requestPath, options) {
  const res = await fetch(requestPath, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  const body = await res.text();
  return body ? JSON.parse(body) : {};
}

function renderFindingsTable(findings) {
  const items = findings || [];
  const rows = items
    .map(
      (f) => `<tr>
        <td>${escapeHtml(f.file)}</td>
        <td>${escapeHtml(f.line)}</td>
        <td>${escapeHtml(f.category || f.rule || '')}</td>
        <td>${riskBadge(f.risk)}</td>
        <td>${escapeHtml(f.severity)}</td>
        <td>${escapeHtml(f.snippet)}</td>
        <td>${f.suppressed ? 'yes' : 'no'}</td>
      </tr>`,
    )
    .join('');
  return `<table class="table">
    <thead><tr><th>File</th><th>Line</th><th>Category</th><th>Risk</th><th>Severity</th><th>Snippet</th><th>Suppressed</th></tr></thead>
    <tbody>
      ${rows || '<tr><td colspan="7" class="empty">No findings.</td></tr>'}
    </tbody>
  </table>`;
}

// Scan ---------------------------------------------------------------
async function runScan() {
  const targetInput = $('#scan-target');
  const resultEl = $('#scan-result');
  const target = targetInput.value.trim() || '.';
  resultEl.textContent = 'Scanning…';
  try {
    const report = await api(`/api/scan?target=${encodeURIComponent(target)}`);
    resultEl.innerHTML = `
      <p class="status">Status: ${escapeHtml(report.status)} &middot; Risk: ${riskBadge(report.risk)} &middot; Findings: ${
      Array.isArray(report.findings) ? report.findings.length : 0
    }</p>
      ${renderFindingsTable(report.findings)}
    `;
  } catch (err) {
    resultEl.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

// Policy -------------------------------------------------------------
async function loadPolicy() {
  const resultEl = $('#policy-result');
  try {
    const policy = await api('/api/policy');
    $('#trusted-repos').value = Array.isArray(policy.trustedRepos)
      ? policy.trustedRepos.join('\n')
      : '';
    $('#allowed-patterns').value = Array.isArray(policy.allowedPatterns)
      ? policy.allowedPatterns.join('\n')
      : '';
    $('#threshold').value = policy.threshold != null ? policy.threshold : 0;
    resultEl.innerHTML = '<p class="status">Loaded current policy.</p>';
  } catch (err) {
    resultEl.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

async function savePolicy() {
  const resultEl = $('#policy-result');
  const body = {
    trustedRepos: $('#trusted-repos').value.split('\n').map((s) => s.trim()).filter(Boolean),
    allowedPatterns: $('#allowed-patterns').value.split('\n').map((s) => s.trim()).filter(Boolean),
    threshold: Number($('#threshold').value) || 0,
  };
  try {
    const policy = await api('/api/policy', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    resultEl.innerHTML = `<p class="status">Saved policy: ${escapeHtml(JSON.stringify(policy))}</p>`;
  } catch (err) {
    resultEl.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

// Behavior -----------------------------------------------------------
async function runBehavior() {
  const resultEl = $('#behavior-result');
  const body = { baseline: $('#baseline').value, observed: $('#observed').value };
  resultEl.textContent = 'Analyzing…';
  try {
    const report = await api('/api/behavior', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const isAnomaly = !!report.anomaly;
    const rows = (report.signals || [])
      .map(
        (s) => `<tr>
          <td>${escapeHtml(s.type)}</td>
          <td>${escapeHtml(s.severity)}</td>
          <td>${escapeHtml(s.detail)}</td>
        </tr>`,
      )
      .join('');
    resultEl.innerHTML = `
      <div class="banner ${isAnomaly ? 'banner-danger' : 'banner-ok'}">
        <strong>${isAnomaly ? 'Behavior anomaly detected' : 'No anomaly'}</strong> &middot; risk ${riskBadge(report.risk)} &middot; ${escapeHtml(report.summary)}
      </div>
      <table class="table">
        <thead><tr><th>Signal</th><th>Severity</th><th>Detail</th></tr></thead>
        <tbody>
          ${rows || '<tr><td colspan="3" class="empty">No signals.</td></tr>'}
        </tbody>
      </table>
      <p class="muted">Linked scan findings: ${
      Array.isArray(report.linkedFindings) ? report.linkedFindings.length : 0
    }</p>
    `;
  } catch (err) {
    resultEl.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

// Audit trail --------------------------------------------------------
async function loadAudit() {
  const resultEl = $('#audit-result');
  try {
    const records = await api('/api/audit');
    const rows = (records || [])
      .map(
        (r) => `<tr>
          <td>${escapeHtml(r.ts)}</td>
          <td>${escapeHtml(r.kind)}</td>
          <td>${escapeHtml(r.target)}</td>
          <td>${escapeHtml(r.status)}</td>
          <td>${riskBadge(r.risk)}</td>
          <td>${escapeHtml(r.findingsCount)}</td>
          <td>${escapeHtml(r.summary)}</td>
        </tr>`,
      )
      .join('');
    resultEl.innerHTML = `<table class="table">
      <thead><tr><th>Time</th><th>Kind</th><th>Target</th><th>Status</th><th>Risk</th><th>Findings</th><th>Summary</th></tr></thead>
      <tbody>
        ${rows || '<tr><td colspan="7" class="empty">No audit records yet.</td></tr>'}
      </tbody>
    </table>`;
  } catch (err) {
    resultEl.innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

// Wire events ---------------------------------------------------------
$('#scan-btn').addEventListener('click', runScan);
$('#policy-save').addEventListener('click', savePolicy);
$('#behavior-run').addEventListener('click', runBehavior);
$('#audit-refresh').addEventListener('click', loadAudit);

// Initial data
loadPolicy();
loadAudit();
