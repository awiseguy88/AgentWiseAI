/*
  Agent Undo dashboard UI — sessions, preview diff, rollback, audit ledger.
  Talks to the Express API served by src/server.js.
*/

const state = { sessions: [], current: null, preview: [] };

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

async function loadSessions() {
  const sessions = await api('/api/sessions');
  state.sessions = sessions;
  const list = document.getElementById('sessions-list');
  const select = document.getElementById('session-select');
  list.innerHTML = '';
  select.innerHTML = '';
  for (const s of sessions) {
    const li = document.createElement('li');
    li.textContent = `${s.session_id} — ${s.repo_path} (${s.created_at})`;
    list.appendChild(li);
    const opt = document.createElement('option');
    opt.value = s.session_id;
    opt.textContent = `${s.session_id} (${s.repo_path})`;
    select.appendChild(opt);
  }
  if (sessions.length > 0) {
    select.value = sessions[0].session_id;
    state.current = sessions[0].session_id;
  }
}

function renderPreview(changes) {
  const list = document.getElementById('preview-list');
  list.innerHTML = '';
  if (!changes || changes.length === 0) {
    list.innerHTML = '<li>(no agent changes detected)</li>';
    return;
  }
  for (const ch of changes) {
    const li = document.createElement('li');
    li.textContent = `${ch.file}: ${ch.action}`;
    list.appendChild(li);
  }
}

function renderAudit(rows, valid) {
  const list = document.getElementById('audit-list');
  list.innerHTML = '';
  if (valid) {
    const li = document.createElement('li');
    li.className = 'ok';
    li.textContent = 'Audit chain verified — tamper-evident records intact.';
    list.appendChild(li);
  } else {
    const li = document.createElement('li');
    li.className = 'bad';
    li.textContent = 'Audit chain INVALID — records may have been altered.';
    list.appendChild(li);
  }
  for (const row of rows) {
    const li = document.createElement('li');
    li.textContent = `#${row.entry_id} ${row.op_type} — ${row.target}`;
    list.appendChild(li);
  }
}

async function doPreview() {
  const sessionId = document.getElementById('session-select').value;
  if (!sessionId) return;
  const changes = await api(`/api/diff/${sessionId}`);
  state.preview = changes;
  renderPreview(changes);
}

async function doRollback() {
  const sessionId = document.getElementById('session-select').value;
  if (!sessionId) return;
  const result = await api('/api/rollback', {
    method: 'POST',
    body: JSON.stringify({ sessionId, repoPath: state.sessions.find(s => s.session_id === sessionId)?.repo_path })
  });
  renderPreview([]);
  await doVerify();
  alert(`Rollback complete: ${result.restored.length} item(s) restored.`);
}

async function doVerify() {
  const sessionId = document.getElementById('session-select').value;
  if (!sessionId) return;
  const [verify, audit] = await Promise.all([
    api(`/api/audit/${sessionId}/verify`),
    api(`/api/audit/${sessionId}`)
  ]);
  renderAudit(audit, verify.valid);
}

document.getElementById('btn-preview').addEventListener('click', doPreview);
document.getElementById('btn-rollback').addEventListener('click', doRollback);
document.getElementById('btn-verify').addEventListener('click', doVerify);

loadSessions().catch(err => {
  document.getElementById('sessions-list').textContent = `Failed to load sessions: ${err.message}`;
});