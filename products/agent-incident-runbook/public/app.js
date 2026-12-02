/**
 * Agent Incident Response Runbook — browser UI
 */

const API = '';

function showSection(name) {
  document.querySelectorAll('.section').forEach((s) => s.classList.add('hidden'));
  const target = document.getElementById(name);
  if (target) target.classList.remove('hidden');
}

async function refreshDashboard() {
  try {
    const res = await fetch(`${API}/api/dashboard`);
    const data = await res.json();
    if (data.status === 'ok') {
      document.getElementById('stat-total-runs').textContent = data.summary.total_runs;
      document.getElementById('stat-total-cost').textContent = `$${data.summary.total_cost.toFixed(2)}`;
      document.getElementById('stat-halted-runs').textContent = data.summary.halted_runs;
      document.getElementById('stat-sev1').textContent = data.summary.sev1_count;
      document.getElementById('stat-sev2').textContent = data.summary.sev2_count;
      document.getElementById('stat-open-incidents').textContent = data.summary.open_incidents;
      document.getElementById('stat-kill-switches').textContent = data.summary.kill_switches;
    }
  } catch (e) {
    console.error('Dashboard error:', e);
  }
}

async function ingestTrace() {
  const path = document.getElementById('trace-path').value;
  try {
    const res = await fetch(`${API}/api/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trace_path: path })
    });
    const data = await res.json();
    document.getElementById('ingest-result').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('ingest-result').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function triggerKillSwitch() {
  const runId = document.getElementById('ks-run-id').value;
  const reason = document.getElementById('ks-reason').value || 'incident_detected';
  try {
    const res = await fetch(`${API}/api/contain/kill-switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ run_id: runId, reason })
    });
    const data = await res.json();
    document.getElementById('ks-result').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('ks-result').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function disableTool() {
  const runId = document.getElementById('ks-run-id').value;
  const tool = document.getElementById('disable-tool-name').value;
  try {
    const res = await fetch(`${API}/api/contain/disable-tool`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ run_id: runId, tool })
    });
    const data = await res.json();
    document.getElementById('disable-result').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('disable-result').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function listKillSwitches() {
  try {
    const res = await fetch(`${API}/api/contain/kill-switches`);
    const data = await res.json();
    document.getElementById('ks-list').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('ks-list').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function createCompensatingAction() {
  const incidentId = document.getElementById('recover-incident-id').value;
  const action = document.getElementById('recover-action').value;
  try {
    const res = await fetch(`${API}/api/recover/compensating-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incident_id: incidentId, action })
    });
    const data = await res.json();
    document.getElementById('recover-result').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('recover-result').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function listCompensatingActions() {
  const incidentId = document.getElementById('recover-incident-id').value;
  try {
    const res = await fetch(`${API}/api/recover/compensating-actions/${encodeURIComponent(incidentId)}`);
    const data = await res.json();
    document.getElementById('recover-list').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('recover-list').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function canaryReenable() {
  try {
    const res = await fetch(`${API}/api/recover/canary-reenable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent_id: 'default', tool: 'SELECT', start_rate: 1, max_rate: 10, interval_minutes: 5 })
    });
    const data = await res.json();
    document.getElementById('canary-plan').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('canary-plan').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function promoteFixture() {
  const incidentId = document.getElementById('learn-incident-id').value;
  const fixturePath = document.getElementById('learn-fixture-path').value;
  try {
    const res = await fetch(`${API}/api/learn/promote-fixture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incident_id: incidentId, fixture_path: fixturePath })
    });
    const data = await res.json();
    document.getElementById('learn-result').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('learn-result').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

async function listFixtures() {
  try {
    const res = await fetch(`${API}/api/learn/fixtures`);
    const data = await res.json();
    document.getElementById('learn-list').innerHTML = `<pre>${JSON.stringify(data, null, 2)}</pre>`;
  } catch (e) {
    document.getElementById('learn-list').innerHTML = `<p style="color: red;">Error: ${e.message}</p>`;
  }
}

// Initial load
window.addEventListener('DOMContentLoaded', () => {
  refreshDashboard();
  document.getElementById('incidents-list').innerHTML = '';
});