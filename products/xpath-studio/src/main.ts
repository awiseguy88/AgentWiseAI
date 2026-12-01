import './styles.css';
import { parseXml, serializeXml, namespaceGuidanceHint } from './core/xml';
import { evaluateXPath, NAMESPACE_GUIDANCE } from './core/xpath';
import { loadSettings, saveSettings } from './state/settings';
import type { EvalResult, Settings } from './types';

const app = document.getElementById('app')!;

const saved = loadSettings();

let xml = saved?.xml ?? '';
let query = saved?.query ?? '';
let pretty = saved?.prettyPrint ?? false;
let theme = saved?.theme ?? 'light';
let evalResult: EvalResult = { kind: 'scalar', values: [], count: 0 };

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const debounce = (fn: () => void, ms: number): void => {
  window.setTimeout(fn, ms);
};

function applyTheme(t: string): void {
  theme = t as 'light' | 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  saveSettings({ xml, query, prettyPrint: pretty, theme });
}

function setResultState(loading: boolean): void {
  const badge = document.getElementById('match-badge');
  const panel = document.getElementById('result-panel');
  const count = evalResult.count;
  if (badge) {
    if (loading) badge.textContent = '…';
    else if (evalResult.error) badge.textContent = 'Error';
    else badge.textContent = `${count} ${count === 1 ? 'match' : 'matches'}`;
  }
  if (panel) panel.setAttribute('aria-busy', loading ? 'true' : 'false');
}

function renderResults(): void {
  const output = document.getElementById('result-output');
  const hint = document.getElementById('namespace-hint');
  if (!output) return;
  if (evalResult.error) {
    output.innerHTML = `<p class="error-message">${escapeHtml(evalResult.error)}</p>`;
    if (hint) hint.hidden = true;
    setResultState(false);
    return;
  }
  const values = evalResult.values;
  if (values.length === 0) {
    output.innerHTML = `<p class="empty">0 matches</p>`;
    if (hint) hint.hidden = false;
  } else {
    const items = values
      .map((v, i) => `<div class="result-line" data-index="${i}">${escapeHtml(v)}</div>`)
      .join('');
    output.innerHTML = items;
    if (hint) hint.hidden = true;
  }
  setResultState(false);
}

function evaluate(): void {
  const { doc, error } = parseXml(xml);
  if (error) {
    evalResult = { kind: 'scalar', values: [], count: 0, error };
    renderResults();
    return;
  }
  const result = evaluateXPath(doc!, xml, query);
  evalResult = result;
  renderResults();
}

function renderShell(): void {
  app.innerHTML = `
    <div class="container">
      <header class="app-header">
        <div>
          <h1>XPath Studio</h1>
          <p class="subtitle">Browser-only XPath 1.0 query tool — evaluate XPath expressions against XML.</p>
        </div>
        <p class="privacy" aria-label="Privacy statement">🔒 Your data never leaves your browser</p>
        <button id="theme-toggle" class="theme-toggle" title="Toggle dark/light theme">${theme === 'dark' ? '☀️ Light' : '🌙 Dark'}</button>
      </header>

      <div class="grid">
        <section class="panel" aria-labelledby="xml-heading">
          <h2 id="xml-heading">XML Input</h2>
          <label for="xml-input">Paste or type XML text</label>
          <textarea id="xml-input" class="xml-input" spellcheck="false" placeholder="Paste or type XML text here">${escapeHtml(xml)}</textarea>

          <div class="actions">
            <label class="file-label" for="file-upload">Upload .xml / .txt file</label>
            <input id="file-upload" type="file" accept=".xml,.txt,text/xml,text/plain" hidden />
            <label class="pretty-label">
              <input id="pretty-toggle" type="checkbox" ${pretty ? 'checked' : ''} />
              Pretty-print XML
            </label>
            <button type="button" id="clear-btn">Clear</button>
          </div>

          <div class="examples-row">
            <label for="examples-select">Examples</label>
            <select id="examples-select">
              <option value="">-- select sample --</option>
              <option value="sample-library">Sample library (plain)</option>
              <option value="sample-namespaced">Sample library (default namespace)</option>
              <option value="test-queries">Test queries (copy into query box)</option>
            </select>
          </div>

          <div id="xml-error" class="error-message" aria-live="polite"></div>
          <div id="namespace-guidance" class="guidance" aria-live="polite">${escapeHtml(NAMESPACE_GUIDANCE)}</div>
        </section>

        <section class="panel" aria-labelledby="query-heading">
          <h2 id="query-heading">XPath Query</h2>
          <label for="query-input">Enter XPath expression</label>
          <input id="query-input" class="query-input" type="text" spellcheck="false" value="${escapeHtml(query)}" placeholder="e.g. //item" />

          <div class="actions">
            <button type="button" id="eval-btn" class="primary">Evaluate</button>
            <button type="button" id="copy-btn">Copy result</button>
            <button type="button" id="copy-xml-btn">Copy formatted XML</button>
          </div>

          <div class="shortcut-hint">
            <span class="kbd">Ctrl</span>+<span class="kbd">Enter</span> evaluate ·
            <span class="kbd">Ctrl</span>+<span class="kbd">S</span> copy ·
            <span class="kbd">Esc</span> clear
          </div>

          <div class="result-bar">
            <span id="match-badge" class="badge">0 matches</span>
          </div>
          <div id="result-panel" class="result-panel" aria-labelledby="result-heading">
            <div id="result-output"></div>
            <p id="namespace-hint" class="namespace-hint">${escapeHtml(namespaceGuidanceHint())}</p>
          </div>
        </section>
      </div>

      <footer class="app-footer">
        <p>Privacy: <strong>Your data never leaves your browser.</strong> This tool runs entirely client-side with no network calls after the static bundle loads.</p>
        <p>Keyboard: <span class="kbd">Ctrl</span>+<span class="kbd">Enter</span> Evaluate · <span class="kbd">Ctrl</span>+<span class="kbd">S</span> Copy result · <span class="kbd">Esc</span> Clear</p>
        <p>AaronWiseAI — <a href="https://aaronwiseai.com/">https://aaronwiseai.com/</a></p>
      </footer>
    </div>`;

  // Bind events
  const xmlInput = document.getElementById('xml-input') as HTMLTextAreaElement;
  const queryInput = document.getElementById('query-input') as HTMLInputElement;
  const fileUpload = document.getElementById('file-upload') as HTMLInputElement;
  const prettyToggle = document.getElementById('pretty-toggle') as HTMLInputElement;
  const examplesSelect = document.getElementById('examples-select') as HTMLSelectElement;
  const xmlError = document.getElementById('xml-error')!;
  const namespaceGuidance = document.getElementById('namespace-guidance')!;

  xmlInput.addEventListener('input', () => {
    xml = xmlInput.value;
    saveSettings({ xml, query, prettyPrint: pretty, theme });
    debounce(() => {
      setResultState(true);
      evaluate();
    }, 250);
  });

  queryInput.addEventListener('input', () => {
    query = queryInput.value;
    saveSettings({ xml, query, prettyPrint: pretty, theme });
    debounce(() => {
      setResultState(true);
      evaluate();
    }, 200);
  });

  prettyToggle.addEventListener('change', () => {
    pretty = prettyToggle.checked;
    saveSettings({ xml, query, prettyPrint: pretty, theme });
    if (pretty && xml.trim()) {
      const { doc } = parseXml(xml);
      if (doc) {
        xmlInput.value = serializeXml(doc.documentElement, true);
        xml = xmlInput.value;
      }
    }
  });

  fileUpload.addEventListener('change', () => {
    const file = fileUpload.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target?.result ?? '');
      xmlInput.value = text;
      xml = text;
      saveSettings({ xml, query, prettyPrint: pretty, theme });
      evaluate();
    };
    reader.readAsText(file);
  });

  examplesSelect.addEventListener('change', () => {
    const v = examplesSelect.value;
    if (!v) return;
    if (v === 'test-queries') {
      // copy to query box
      const txt = '//item\n//item/@id\n//item/text()\ncount(//item)\n//title\ncount(//item/@id)\ntrue(count(//item) &gt; 0)';
      queryInput.value = '//item';
      query = '//item';
      // The select is mainly informational; set first example query
      saveSettings({ xml, query, prettyPrint: pretty, theme });
      evaluate();
      return;
    }
    if (v === 'sample-library') {
      xmlInput.value = SAMPLE_LIBRARY_XML_PLACEHOLDER;
    } else if (v === 'sample-namespaced') {
      xmlInput.value = SAMPLE_NAMESPACED_XML_PLACEHOLDER;
    }
    xml = xmlInput.value;
    saveSettings({ xml, query, prettyPrint: pretty, theme });
    evaluate();
  });

  document.getElementById('clear-btn')!.addEventListener('click', () => {
    xml = '';
    query = '';
    pretty = false;
    xmlInput.value = '';
    queryInput.value = '';
    (prettyToggle as HTMLInputElement).checked = false;
    evalResult = { kind: 'scalar', values: [], count: 0 };
    saveSettings({ xml, query, prettyPrint: pretty, theme });
    renderResults();
    xmlInput.focus();
  });

  document.getElementById('eval-btn')!.addEventListener('click', () => {
    setResultState(true);
    evaluate();
  });

  document.getElementById('copy-btn')!.addEventListener('click', () => {
    const text = evalResult.values.join('\n');
    navigator.clipboard?.writeText(text);
  });

  document.getElementById('copy-xml-btn')!.addEventListener('click', () => {
    if (!xml.trim()) return;
    const { doc } = parseXml(xml);
    if (doc) {
      const out = serializeXml(doc.documentElement, pretty);
      navigator.clipboard?.writeText(out);
    }
  });

  const themeBtn = document.getElementById('theme-toggle')!;
  themeBtn.addEventListener('click', () => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
    themeBtn.textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      setResultState(true);
      evaluate();
    }
    if (e.ctrlKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      const text = evalResult.values.join('\n');
      navigator.clipboard?.writeText(text);
    }
    if (e.key === 'Escape') {
      document.getElementById('clear-btn')!.click();
    }
  });
}

// Placeholders replaced at render time by inline constants
const SAMPLE_LIBRARY_XML_PLACEHOLDER = `<?xml version="1.0" encoding="UTF-8"?>\n<library>\n  <item id="1">\n    <title>A Wild Sheep Chase</title>\n    <author>Haruki Murakami</author>\n    <year>1982</year>\n  </item>\n  <item id="2">\n    <title>The Trial</title>\n    <author>Franz Kafka</author>\n    <year>1925</year>\n  </item>\n  <item id="3">\n    <title>Mrs. Dalloway</title>\n    <author>Virginia Woolf</author>\n    <year>1925</year>\n  </item>\n</library>`;

const SAMPLE_NAMESPACED_XML_PLACEHOLDER = `<?xml version="1.0" encoding="UTF-8"?>\n<library xmlns="http://example.com/library">\n  <item id="1">\n    <title>A Wild Sheep Chase</title>\n    <author>Haruki Murakami</author>\n  </item>\n  <item id="2">\n    <title>The Trial</title>\n    <author>Franz Kafka</author>\n  </item>\n</library>`;

// Init
applyTheme(theme);
renderShell();
evaluate();