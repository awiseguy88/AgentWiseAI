/**
 * BarForge — main application UI and logic.
 */

import type { RenderedBarcode, SymbologyId } from './types';
import { SYMBOLOGIES } from './symbologies';
import { encode, validate } from './symbologies';
import { renderSVG, renderPNGDataURL, barcodeFileName } from './svgRenderer';
import { parseCSV, parseJSONBatch, generateSequence, buildBatchRows, renderBatch, zipSVGs } from './batch';
import { loadState, saveState, DEFAULT_STATE, type AppState } from './state';
import type { RenderOptions, BatchRow } from './types';

let state = loadState();

const PAGE_SIZE = 20;
let currentPage = 1;
let lastRendered: RenderedBarcode[] = [];

const $ = (id: string): any => document.getElementById(id);

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
}

function render(): void {
  // Symbology select.
  const sel = $('symbologySelect');
  sel.innerHTML = SYMBOLOGIES.map(
    (s) => `<option value="${s.id}"${s.id === state.symbology ? ' selected' : ''}>${s.label}</option>`,
  ).join('');

  // Value input.
  const val = $('valueInput');
  val.value = state.value;
  val.placeholder = SYMBOLOGIES.find((s) => s.id === state.symbology)?.hint ?? '';

  // Options.
  $('moduleWidth').value = String(state.options.moduleWidth);
  $('barHeight').value = String(state.options.barHeight);
  $('dpiSelect').value = String(state.options.dpi);
  $('rotationSelect').value = String(state.options.rotation);
  const qz = $('quietZone');
  if (typeof state.options.quietZone === 'number') {
    qz.value = String(state.options.quietZone);
  } else {
    qz.value = '';
  }
  $('showText').checked = state.options.showText;
  $('fontFamily').value = state.options.fontFamily;
  $('fontSize').value = String(state.options.fontSize);

  // MSI mode.
  const msiMode = $('msiMode');
  msiMode.value = state.msiMode;
  msiMode.style.display = state.symbology === 'msi' ? 'inline-block' : 'none';

  // Batch mode.
  const bm = $('batchMode');
  bm.value = state.batchMode;
  updateBatchUI();

  // Generate and preview.
  generatePreview();
}

function updateBatchUI(): void {
  const mode = state.batchMode;
  const single = $('singleMode');
  const csv = $('csvMode');
  const json = $('jsonMode');
  const seq = $('sequenceMode');
  single.style.display = mode === 'single' ? 'block' : 'none';
  csv.style.display = mode === 'csv' ? 'block' : 'none';
  json.style.display = mode === 'json' ? 'block' : 'none';
  seq.style.display = mode === 'sequence' ? 'block' : 'none';

  if (mode === 'csv') {
    $('csvText').value = state.csvText;
    $('csvColumn').value = state.csvColumn;
  }
  if (mode === 'json') {
    $('jsonText').value = state.jsonText;
    $('jsonField').value = state.jsonField;
  }
  if (mode === 'sequence') {
    const sc = state.sequenceConfig;
    $('seqPrefix').value = sc.prefix;
    $('seqStart').value = String(sc.start);
    $('seqEnd').value = String(sc.end);
    $('seqIncrement').value = String(sc.increment);
    $('seqPad').value = String(sc.pad);
    $('seqSuffix').value = sc.suffix;
  }
}

function generatePreview(): void {
  const single = $('singleMode');
  const preview = $('preview');
  const pagination = $('pagination');
  const errorEl = $('error');

  errorEl.textContent = '';
  preview.innerHTML = '';
  pagination.innerHTML = '';
  lastRendered = [];

  try {
    let rows: BatchRow[] = [];

    if (state.batchMode === 'single') {
      const issues = validate(state.value, state.symbology);
      if (issues.length > 0) {
        showError(issues[0].message);
        return;
      }
      rows = buildBatchRows([state.value], { symbology: state.symbology });
    } else if (state.batchMode === 'csv') {
      const { headers, rows: csvRows } = parseCSV(state.csvText);
      if (!headers.includes(state.csvColumn)) {
        showError(`CSV column "${state.csvColumn}" not found. Columns: ${headers.join(', ')}`);
        return;
      }
      rows = csvRows.map((r, i) => ({
        value: r[state.csvColumn] ?? '',
        label: `Row ${i + 1}`,
      })).filter((r) => r.value.length > 0);
    } else if (state.batchMode === 'json') {
      const items = parseJSONBatch(state.jsonText);
      if (!items.length || !(state.jsonField in items[0])) {
        showError(`JSON field "${state.jsonField}" not found in objects`);
        return;
      }
      rows = items.map((item, i) => ({
        value: item[state.jsonField] ?? '',
        label: `Item ${i + 1}`,
      })).filter((r) => r.value.length > 0);
    } else if (state.batchMode === 'sequence') {
      const values = generateSequence(state.sequenceConfig);
      rows = buildBatchRows(values);
    }

    lastRendered = renderBatch(rows, state.options, state.msiMode);
    renderPage(currentPage);
    renderPagination();
  } catch (err) {
    showError((err as Error).message);
  }
}

function showError(msg: string): void {
  $('error').textContent = msg;
}

function renderPage(page: number): void {
  const preview = $('preview');
  preview.innerHTML = '';
  const start = (page - 1) * PAGE_SIZE;
  const pageItems = lastRendered.slice(start, start + PAGE_SIZE);
  pageItems.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = 'barcode-item';
    if (item.error) {
      div.classList.add('error');
      div.innerHTML = `
        <div class="barcode-label">${escapeHtml(item.label)}</div>
        <div class="barcode-error">${escapeHtml(item.error.message)}</div>
      `;
    } else {
      div.innerHTML = `
        <div class="barcode-label">${escapeHtml(item.label)}</div>
        <div class="barcode-svg">${item.svg}</div>
        <div class="barcode-actions">
          <button data-action="download-svg" data-index="${start + idx}">Download SVG</button>
          <button data-action="download-png" data-index="${start + idx}">Download PNG</button>
        </div>
      `;
    }
    preview.appendChild(div);
  });
}

function renderPagination(): void {
  const pagination = $('pagination');
  const totalPages = Math.ceil(lastRendered.length / PAGE_SIZE);
  if (totalPages <= 1) return;
  const btns = [];
  for (let p = 1; p <= totalPages; p++) {
    btns.push(
      `<button class="${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`,
    );
  }
  pagination.innerHTML = btns.join('');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function handleDownload(action: string, index: number): void {
  const item = lastRendered[index];
  if (!item || item.error) return;
  if (action === 'download-svg') {
    const blob = new Blob([item.svg], { type: 'image/svg+xml' });
    downloadBlob(blob, `${item.fileName}.svg`);
  } else if (action === 'download-png') {
    const encoded = encode(item.value, item.symbology, state.msiMode);
    const png = renderPNGDataURL(encoded, state.options);
    if (png) {
      const byteString = atob(png.split(',')[1]);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      downloadBlob(new Blob([ia], { type: 'image/png' }), `${item.fileName}.png`);
    } else {
      showError('PNG generation not available in this environment');
    }
  }
}

function downloadAll(): void {
  const valid = lastRendered.filter((r) => !r.error);
  if (valid.length === 0) return;
  const files = valid.map((r) => ({ name: `${r.fileName}.svg`, content: r.svg }));
  const zip = zipSVGs(files);
  downloadBlob(new Blob([zip as any], { type: "application/zip" }), 'barcodes.zip');
}

function handleInputChange(): void {
  state = { ...loadState() }; // refresh from storage
  state.value = ($('valueInput') as HTMLInputElement).value;
  state.symbology = ($('symbologySelect') as HTMLSelectElement).value as SymbologyId;
  state.msiMode = ($('msiMode') as HTMLSelectElement).value as 'none' | 'mod10' | 'mod11';
  state.options.moduleWidth = Number(($('moduleWidth') as HTMLInputElement).value);
  state.options.barHeight = Number(($('barHeight') as HTMLInputElement).value);
  state.options.dpi = Number(($('dpiSelect') as HTMLSelectElement).value) as 72 | 96 | 150 | 300 | 600;
  state.options.rotation = Number(($('rotationSelect') as HTMLSelectElement).value) as 0 | 90 | 180 | 270;
  const qzVal = ($('quietZone') as HTMLInputElement).value;
  state.options.quietZone = qzVal === '' ? 'auto' : Number(qzVal);
  state.options.showText = ($('showText') as HTMLInputElement).checked;
  state.options.fontFamily = ($('fontFamily') as HTMLInputElement).value;
  state.options.fontSize = Number(($('fontSize') as HTMLInputElement).value);
  state.batchMode = ($('batchMode') as HTMLSelectElement).value as AppState['batchMode'];
  state.csvText = ($('csvText') as HTMLTextAreaElement).value;
  state.csvColumn = ($('csvColumn') as HTMLInputElement).value;
  state.jsonText = ($('jsonText') as HTMLTextAreaElement).value;
  state.jsonField = ($('jsonField') as HTMLInputElement).value;
  state.sequenceConfig = {
    prefix: ($('seqPrefix') as HTMLInputElement).value,
    start: Number(($('seqStart') as HTMLInputElement).value),
    end: Number(($('seqEnd') as HTMLInputElement).value),
    increment: Number(($('seqIncrement') as HTMLInputElement).value),
    pad: Number(($('seqPad') as HTMLInputElement).value),
    suffix: ($('seqSuffix') as HTMLInputElement).value,
  };
  saveState(state);
  currentPage = 1;
  render();
}

function setupEventListeners(): void {
  // Generate on any input change.
  document.querySelectorAll('input, select, textarea').forEach((el) => {
    el.addEventListener('input', handleInputChange);
    el.addEventListener('change', handleInputChange);
  });

  // Batch mode switch.
  ($('batchMode') as HTMLSelectElement).addEventListener('change', () => {
    handleInputChange();
  });

  // Pagination clicks.
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.matches('[data-page]')) {
      currentPage = Number(target.getAttribute('data-page'));
      renderPage(currentPage);
      renderPagination();
    }
    if (target.matches('[data-action="download-svg"]') || target.matches('[data-action="download-png"]')) {
      const action = target.getAttribute('data-action')!;
      const index = Number(target.getAttribute('data-index')!);
      handleDownload(action, index);
    }
  });

  // Download all / ZIP.
  ($('downloadAll') as HTMLButtonElement).addEventListener('click', downloadAll);

  // Keyboard shortcuts: Ctrl+Enter generate, Ctrl+S download all, Esc clear.
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleInputChange();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      downloadAll();
    }
    if (e.key === 'Escape') {
      ($('valueInput') as HTMLInputElement).value = '';
      state.value = '';
      saveState(state);
      handleInputChange();
    }
  });

  // Drag & drop CSV/JSON file.
  ['csvText', 'jsonText'].forEach((id) => {
    const el = $(id);
    el.addEventListener('dragover', (e: any) => e.preventDefault());
    el.addEventListener('drop', (e: any) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        el.value = reader.result as string;
        if (id === 'csvText') state.csvText = reader.result as string;
        else state.jsonText = reader.result as string;
        saveState(state);
        handleInputChange();
      };
      reader.readAsText(file);
    });
  });
}

function renderApp(): void {
  const app = $('app');
  app.innerHTML = `
    <header class="app-header">
      <h1>BarForge</h1>
      <p class="subtitle">1D Barcode Generator Studio</p>
    </header>
    <main class="app-main">
      <section class="panel controls">
        <div class="control-row">
          <label for="symbologySelect">Symbology</label>
          <select id="symbologySelect"></select>
        </div>
        <div class="control-row" id="singleMode">
          <label for="valueInput">Value</label>
          <input type="text" id="valueInput" placeholder="Enter value" />
        </div>
        <div class="control-row" id="csvMode" style="display:none">
          <label for="csvText">CSV (paste or drop file)</label>
          <textarea id="csvText" rows="4"></textarea>
        </div>
        <div class="control-row" id="csvModeOptions" style="display:none">
          <label for="csvColumn">Value Column</label>
          <input type="text" id="csvColumn" value="value" />
        </div>
        <div class="control-row" id="jsonMode" style="display:none">
          <label for="jsonText">JSON Array (paste or drop file)</label>
          <textarea id="jsonText" rows="4"></textarea>
        </div>
        <div class="control-row" id="jsonModeOptions" style="display:none">
          <label for="jsonField">Value Field</label>
          <input type="text" id="jsonField" value="value" />
        </div>
        <div class="control-row" id="sequenceMode" style="display:none">
          <label>Sequence Generator</label>
          <div class="sequence-grid">
            <div><label for="seqPrefix">Prefix</label><input id="seqPrefix" type="text" /></div>
            <div><label for="seqStart">Start</label><input id="seqStart" type="number" /></div>
            <div><label for="seqEnd">End</label><input id="seqEnd" type="number" /></div>
            <div><label for="seqIncrement">Increment</label><input id="seqIncrement" type="number" min="1" /></div>
            <div><label for="seqPad">Zero Pad</label><input id="seqPad" type="number" min="0" /></div>
            <div><label for="seqSuffix">Suffix</label><input id="seqSuffix" type="text" /></div>
          </div>
        </div>
        <div class="control-row">
          <label for="batchMode">Batch Mode</label>
          <select id="batchMode">
            <option value="single">Single</option>
            <option value="csv">CSV Batch</option>
            <option value="json">JSON Batch</option>
            <option value="sequence">Sequence</option>
          </select>
        </div>
        <div class="control-row msi-row" style="display:none">
          <label for="msiMode">MSI Check</label>
          <select id="msiMode">
            <option value="none">None</option>
            <option value="mod10">Mod 10</option>
            <option value="mod11">Mod 11</option>
          </select>
        </div>
        <hr />
        <h3>Rendering Options</h3>
        <div class="control-row">
          <label for="moduleWidth">Module Width (px)</label>
          <input type="range" id="moduleWidth" min="1" max="4" />
          <output id="moduleWidthVal">2</output>
        </div>
        <div class="control-row">
          <label for="barHeight">Bar Height (px)</label>
          <input type="range" id="barHeight" min="20" max="200" />
          <output id="barHeightVal">80</output>
        </div>
        <div class="control-row">
          <label for="dpiSelect">DPI</label>
          <select id="dpiSelect">
            <option value="72">72</option>
            <option value="96">96</option>
            <option value="150">150</option>
            <option value="300" selected>300</option>
            <option value="600">600</option>
          </select>
        </div>
        <div class="control-row">
          <label for="rotationSelect">Rotation</label>
          <select id="rotationSelect">
            <option value="0">0°</option>
            <option value="90">90°</option>
            <option value="180">180°</option>
            <option value="270">270°</option>
          </select>
        </div>
        <div class="control-row">
          <label for="quietZone">Quiet Zone (mm, blank=auto)</label>
          <input type="number" id="quietZone" min="0" step="0.1" placeholder="auto" />
        </div>
        <div class="control-row">
          <label for="showText">Show Human-Readable</label>
          <input type="checkbox" id="showText" checked />
        </div>
        <div class="control-row">
          <label for="fontFamily">Font Family</label>
          <input type="text" id="fontFamily" value="monospace" />
        </div>
        <div class="control-row">
          <label for="fontSize">Font Size (px)</label>
          <input type="number" id="fontSize" min="6" max="48" value="12" />
        </div>
        <div class="actions">
          <button id="downloadAll" class="primary">Download All (ZIP)</button>
        </div>
        <div id="error" class="error"></div>
      </section>
      <section class="panel preview">
        <h2>Preview</h2>
        <div id="preview" class="preview-grid"></div>
        <div id="pagination" class="pagination"></div>
      </section>
    </main>
    <footer class="app-footer">
      <p>Your data never leaves your browser. Works offline.</p>
    </footer>
  `;
  setupEventListeners();
  render();
}

export function init(): void {
  renderApp();
}