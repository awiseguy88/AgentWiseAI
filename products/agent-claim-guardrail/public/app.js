// Frontend app for Agent Claim Guardrail dashboard.
const API = '/api';

// State
let activeTab = 'scan';

// Tab navigation
document.querySelectorAll('.tab-link').forEach(link => {
  link.addEventListener('click', () => {
    const tab = link.dataset.tab;
    if (!tab) return;

    // Update UI tabs
    document.querySelectorAll('.tab-link').forEach(l => l.classList.remove('active'));
    link.classList.add('active');

    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById(tab).classList.add('active');

    activeTab = tab;
  });
});

// ---- Scan Playground ----
const scanBtn = document.getElementById('scan-btn');
const scanResult = document.getElementById('scan-result');
const scanError = document.getElementById('scan-error');

scanBtn.addEventListener('click', async () => {
  const team = document.getElementById('scan-team').value.trim();
  const answer = document.getElementById('scan-input').value.trim();

  if (!team || !answer) {
    scanError.textContent = 'Team and answer are required.';
    scanResult.innerHTML = '';
    return;
  }

  scanError.textContent = '';
  scanResult.innerHTML = '<em>Scanning...</em>';

  try {
    const res = await fetch(`${API}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, answer }),
    });

    if (!res.ok) throw new Error(`Scan failed: ${res.status}`);
    const data = await res.json();

    const verdictClass = data.verdict || 'allow';
    scanResult.className = `result ${verdictClass}`;
    scanResult.innerHTML = `
      <strong>Verdict:</strong> ${escapeHtml(data.verdict)}<br>
      ${data.ruleId ? `<strong>Rule:</strong> ${escapeHtml(data.ruleId)}<br>` : ''}
      ${data.reason ? `<strong>Reason:</strong> ${escapeHtml(data.reason)}<br>` : ''}
    `;
  } catch (err) {
    scanError.textContent = err.message || 'Scan failed.';
    scanResult.innerHTML = '';
  }
});

// ---- Policy Library ----
const addPolicyBtn = document.getElementById('add-policy-btn');
const policyResult = document.getElementById('policy-result');
const policyError = document.getElementById('policy-error');
const policyList = document.getElementById('policy-list');
const loadPoliciesBtn = document.getElementById('load-policies-btn');

addPolicyBtn.addEventListener('click', async () => {
  const team = document.getElementById('policy-team').value.trim();
  const phrase = document.getElementById('policy-phrase').value.trim();
  const severity = document.getElementById('policy-severity').value;
  const category = document.getElementById('policy-category').value;
  const description = document.getElementById('policy-description').value.trim();

  if (!team || !phrase || !description) {
    policyError.textContent = 'Team, phrase, and description are required.';
    return;
  }

  policyError.textContent = '';
  policyResult.innerHTML = '<em>Adding...</em>';

  try {
    const res = await fetch(`${API}/policies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: `policy-${Date.now()}`,
        team,
        phrase,
        severity,
        category,
        description,
        createdAt: new Date().toISOString(),
        createdBy: 'web-ui',
      }),
    });

    if (!res.ok) throw new Error(`Failed: ${res.status}`);
    const rule = await res.json();

    policyResult.className = 'result allow';
    policyResult.innerHTML = `<strong>Added:</strong> ${escapeHtml(rule.phrase)} (${rule.severity})`;

    document.getElementById('policy-phrase').value = '';
    document.getElementById('policy-description').value = '';

    loadPolicies(team);
  } catch (err) {
    policyError.textContent = err.message || 'Add failed.';
    policyResult.innerHTML = '';
  }
});

loadPoliciesBtn.addEventListener('click', () => {
  const team = document.getElementById('policy-team').value.trim();
  if (team) loadPolicies(team);
});

async function loadPolicies(team) {
  try {
    const res = await fetch(`${API}/policies/${encodeURIComponent(team)}`);
    if (!res.ok) throw new Error(`Failed: ${res.status}`);
    const policies = await res.json();

    policyList.innerHTML = '';
    if (!policies || policies.length === 0) {
      policyList.innerHTML = '<li class="empty">No policies for this team.</li>';
      return;
    }

    for (const p of policies) {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="answer">${escapeHtml(p.phrase)}</span>
        <div class="meta">
          <span class="verdict ${p.severity}">${p.severity}</span>
          <span>${escapeHtml(p.category)}</span>
          <span>${escapeHtml(p.createdBy || '?')}</span>
        </div>
        <div style="font-size:12px;color:#64748b">${escapeHtml(p.description || '')}</div>
      `;
      policyList.appendChild(li);
    }
  } catch (err) {
    policyError.textContent = err.message || 'Load failed.';
  }
}

// ---- Review Queue ----
const loadReviewBtn = document.getElementById('load-review-btn');
const reviewError = document.getElementById('review-error');
const reviewList = document.getElementById('review-list');

loadReviewBtn.addEventListener('click', () => {
  const team = document.getElementById('review-team').value.trim();
  if (team) loadReview(team);
});

async function loadReview(team) {
  try {
    const res = await fetch(`${API}/review/${encodeURIComponent(team)}`);
    if (!res.ok) throw new Error(`Failed: ${res.status}`);
    const items = await res.json();

    reviewList.innerHTML = '';
    if (!items || items.length === 0) {
      reviewList.innerHTML = '<div class="empty">No flagged answers for review.</div>';
      return;
    }

    for (const item of items) {
      const entry = item.entry;
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="answer">${escapeHtml(entry.answer)}</span>
        <div class="meta">
          <span class="verdict flag">flag</span>
          <span>${new Date(entry.timestamp).toLocaleString()}</span>
          <span>${escapeHtml(entry.submittedBy || '?')}</span>
        </div>
        <div style="font-size:12px;color:#64748b">${escapeHtml(item.reason || 'Flagged for review')}</div>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="review-btn" data-id="${escapeHtml(entry.id)}">Reviewed</button>
          <button class="dismiss-btn" data-id="${escapeHtml(entry.id)}">Dismiss</button>
        </div>
      `;
      reviewList.appendChild(li);
    }

    // Wire up review/dismiss buttons
    reviewList.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (id) alert(`Action on entry ${id} recorded (demo).`);
      });
    });
  } catch (err) {
    reviewError.textContent = err.message || 'Load failed.';
  }
}

// ---- Answer Log / Incident Replay ----
const loadAnswersBtn = document.getElementById('load-answers-btn');
const verifyLogBtn = document.getElementById('verify-log-btn');
const answersError = document.getElementById('answers-error');
const answersList = document.getElementById('answers-list');

loadAnswersBtn.addEventListener('click', () => {
  const team = document.getElementById('answers-team').value.trim();
  if (team) loadAnswers(team);
});

verifyLogBtn.addEventListener('click', async () => {
  try {
    const res = await fetch(`${API}/verify`);
    if (!res.ok) throw new Error(`Failed: ${res.status}`);
    const data = await res.json();
    answersError.textContent = data.valid ? 'Log integrity: VALID' : 'Log integrity: INVALID';
    answersError.style.background = data.valid ? '#dcfce7' : '#fee2e2';
    answersError.style.color = data.valid ? '#166534' : '#991b1b';
  } catch (err) {
    answersError.textContent = err.message || 'Verify failed.';
  }
});

async function loadAnswers(team) {
  try {
    const res = await fetch(`${API}/answers/${encodeURIComponent(team)}`);
    if (!res.ok) throw new Error(`Failed: ${res.status}`);
    const answers = await res.json();

    answersList.innerHTML = '';
    if (!answers || answers.length === 0) {
      answersList.innerHTML = '<div class="empty">No answers logged yet.</div>';
      return;
    }

    for (const entry of answers) {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="answer">${escapeHtml(entry.answer)}</span>
        <div class="meta">
          <span class="verdict ${entry.verdict || 'allow'}">${entry.verdict || 'allow'}</span>
          <span>${new Date(entry.timestamp).toLocaleString()}</span>
          <span>${escapeHtml(entry.submittedBy || '?')}</span>
          ${entry.ruleId ? `<span>Rule: ${escapeHtml(entry.ruleId)}</span>` : ''}
        </div>
      `;
      answersList.appendChild(li);
    }
  } catch (err) {
    answersError.textContent = err.message || 'Load failed.';
  }
}

// ---- Helpers ----
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}
