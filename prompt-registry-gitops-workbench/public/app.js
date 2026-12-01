const API = '/api';
const app = window.app = {};

let currentTab = 'dashboard';

async function api(method, path, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) throw new Error((json && json.error) || `HTTP ${res.status}`);
  return json;
}

function showToast(msg, ok = true) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(() => el.classList.remove('show'), 2500);
}

function showResult(id, msg, ok = true) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className = 'result ' + (ok ? 'ok' : 'err');
  el.style.display = 'block';
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  currentTab = name;
  if (name === 'dashboard') loadDashboard();
  if (name === 'bundles') loadBundles();
  if (name === 'pointers') loadPointers();
  if (name === 'audit') loadAudit();
}

document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', (e) => { e.preventDefault(); switchTab(t.dataset.tab); }));

app.openBundleEditor = function() { document.getElementById('bundle-modal').showModal(); };
app.closeBundleEditor = function() { document.getElementById('bundle-modal').close(); };
app.closePointerEditor = function() { document.getElementById('pointer-modal').close(); };

document.getElementById('bundle-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const yaml = document.getElementById('bundle-yaml').value;
    const actor = document.getElementById('bundle-actor').value || 'user';
    const source = document.getElementById('bundle-source').value;
    const r = await api('POST', '/bundles/import', { yaml, created_by: actor, source, actor });
    showResult('bundle-result', `Imported ${r.name}@${r.version} — hash ${r.content_hash}`, true);
    showToast(`Bundle ${r.name}@${r.version} saved`, true);
    loadDashboard();
  } catch (err) {
    showResult('bundle-result', err.message, false);
  }
});

app.openPointerEditor = function(env) {
  document.getElementById('pointer-env').value = env;
  document.getElementById('pointer-env-label').textContent = env;
  document.getElementById('pointer-name').value = '';
  document.getElementById('pointer-version').value = '';
  document.getElementById('pointer-result').style.display = 'none';
  document.getElementById('pointer-modal-title').textContent = 'Promote / Rollback — ' + env;
  document.getElementById('pointer-modal').showModal();
};

app.doRollback = async function() {
  const env = document.getElementById('pointer-env').value;
  const actor = document.getElementById('pointer-actor').value || 'user';
  const reason = document.getElementById('pointer-reason').value || 'rollback';
  try {
    const r = await api('POST', '/pointers/' + env + '/rollback', { actor, reason });
    showResult('pointer-result', `Rolled back ${env}: restored ${r.restored.name}@${r.restored.version} — hash ${r.content_hash}`, true);
    showToast(`Rolled back ${env} to ${r.content_hash.substring(0, 12)}…`, true);
    loadPointers();
  } catch (err) {
    showResult('pointer-result', err.message, false);
  }
};

document.getElementById('pointer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const env = document.getElementById('pointer-env').value;
  const name = document.getElementById('pointer-name').value;
  const version = document.getElementById('pointer-version').value;
  const actor = document.getElementById('pointer-actor').value || 'user';
  const reason = document.getElementById('pointer-reason').value || 'promote';
  try {
    const r = await api('POST', '/pointers/' + env + '/promote', { name, version, actor, reason });
    showResult('pointer-result', `Promoted ${name}@${version} to ${env} — hash ${r.content_hash}`, true);
    showToast(`Promoted to ${env}: ${r.content_hash.substring(0, 12)}…`, true);
    loadPointers();
  } catch (err) {
    showResult('pointer-result', err.message, false);
  }
});

async function loadHealth() {
  try {
    const h = await api('GET', '/health');
    document.getElementById('driver-badge').textContent = h.driver + ' driver';
    document.getElementById('driver-badge').className = 'badge ok';
    document.getElementById('health-badge').textContent = 'healthy';
    document.getElementById('health-badge').className = 'badge ok';
  } catch (err) {
    document.getElementById('health-badge').textContent = 'unhealthy';
    document.getElementById('health-badge').className = 'badge err';
  }
}

async function loadDashboard() {
  try {
    const bundles = await api('GET', '/bundles');
    document.getElementById('bundle-count').textContent = bundles.length + ' bundle versions';
    const staging = await api('GET', '/pointers/staging');
    const prod = await api('GET', '/pointers/production');
    document.getElementById('staging-pointer').textContent = staging.content_hash ? `${staging.name}@${staging.version} — ${staging.content_hash.substring(0, 12)}…` : 'none';
    document.getElementById('prod-pointer').textContent = prod.content_hash ? `${prod.name}@${prod.version} — ${prod.content_hash.substring(0, 12)}…` : 'none';
  } catch (err) {
    showToast('Failed to load dashboard: ' + err.message, false);
  }
}

async function loadBundles() {
  try {
    const bundles = await api('GET', '/bundles');
    const tbody = document.querySelector('#bundles-table tbody');
    tbody.innerHTML = '';
    for (const b of bundles) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${b.name}</td><td>${b.version}</td><td class="pointer-value">${b.content_hash.substring(0, 16)}…</td><td>${b.source || '-'}</td><td><button class="btn btn-secondary" onclick="app.promoteThis('${b.name}','${b.version}')">Promote</button></td>`;
      tbody.appendChild(tr);
    }
  } catch (err) {
    showToast('Failed to load bundles: ' + err.message, false);
  }
}

app.promoteThis = function(name, version) {
  app.openPointerEditor('staging');
  document.getElementById('pointer-name').value = name;
  document.getElementById('pointer-version').value = version;
};

async function loadPointers() {
  try {
    const envs = ['staging', 'production'];
    const grid = document.getElementById('pointers-grid');
    grid.innerHTML = '';
    for (const env of envs) {
      const p = await api('GET', '/pointers/' + env);
      const card = document.createElement('div');
      card.className = 'pointer-card';
      const envClass = env === 'production' ? 'prod' : 'staging';
      card.innerHTML = `
        <div class="env-badge ${envClass}">${env.toUpperCase()}</div>
        <h4>${p.name ? p.name + '@' + p.version : 'no active pointer'}</h4>
        <p class="pointer-value">${p.content_hash ? p.content_hash : '—'}</p>
        <p style="font-size: 12px; color: #64748b; margin-top: 8px;">
          ${p.updated_by ? 'Updated by ' + p.updated_by + ' at ' + (p.updated_at || '-') : ''}
          ${p.reason ? '<br>Reason: ' + p.reason : ''}
        </p>
        <div style="margin-top: 12px; display: flex; gap: 8px;">
          <button class="btn btn-primary" onclick="app.openPointerEditor('${env}')">Promote / Rollback</button>
        </div>
        ${p.previous_content_hash ? `<p style="font-size: 12px; color: #64748b; margin-top: 8px;">Previous: ${p.previous_content_hash.substring(0, 16)}…</p>` : ''}
      `;
      grid.appendChild(card);
    }
  } catch (err) {
    showToast('Failed to load pointers: ' + err.message, false);
  }
}

async function loadAudit() {
  try {
    const rows = await api('GET', '/audit');
    const tbody = document.querySelector('#audit-table tbody');
    tbody.innerHTML = '';
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${r.created_at}</td><td>${r.action}</td><td>${r.environment || '-'}</td><td>${r.name || '-'}${r.version ? '@' + r.version : ''}</td><td class="pointer-value">${r.content_hash ? r.content_hash.substring(0, 12) + '…' : '-'}</td><td>${r.actor || '-'}</td><td>${r.reason || '-'}</td>`;
      tbody.appendChild(tr);
    }
  } catch (err) {
    showToast('Failed to load audit: ' + err.message, false);
  }
}

document.getElementById('bundle-filter').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  document.querySelectorAll('#bundles-table tbody tr').forEach(tr => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
});

loadHealth();
loadDashboard();

setInterval(loadDashboard, 10000);
