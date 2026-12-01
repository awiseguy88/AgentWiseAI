import type { Curve, LibraryCurve, Point } from '../types';
import { CurveCanvas } from './canvas';
import { AnimationPreview } from './preview';
import { toCss, hasOutOfRangeY, progressAtX, round3 } from '../core/bezier';
import {
  loadLibrary,
  saveLibrary,
  addCurve,
  renameCurve,
  deleteCurve,
  type CurveLibrary,
} from '../core/store';
import { encodePermalink, decodePermalink } from '../core/permalink';
import { DEFAULT_CURVE, FIXTURES } from '../core/bezier';

const STORAGE_LIB = 'curveforge-library-v1';
const TOAST_MS = 3200;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void, className = 'cf-btn'): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export function mountCurveforge(root: HTMLElement): void {
  root.innerHTML = '';

  // ---------- state ----------
  let curve: Curve = { ...DEFAULT_CURVE };
  let library: CurveLibrary = loadLibrary();
  let compare = false;
  let durationMs = 1000;
  let selected: 'p1' | 'p2' | null = 'p1';

  // Seed fixtures when the library is empty (first run).
  if (Object.keys(library.curves).length === 0) {
    FIXTURES.forEach((f) => {
      addCurve(library, f.curve);
      const id = library.defaultId;
      renameCurve(library, id, f.name);
    });
  }

  // ---------- layout ----------
  const header = el('header', 'cf-header');
  const title = el('h1', 'cf-title', 'CurveForge');
  const subtitle = el('p', 'cf-subtitle', 'CSS cubic-bezier easing curve editor');
  header.append(title, subtitle);

  const main = el('main', 'cf-main');

  // Left column: canvas + readouts + controls
  const left = el('section', 'cf-left');

  const canvasWrap = el('div', 'cf-canvas-wrap');
  const canvasEl = el('canvas', 'cf-canvas');
  canvasEl.tabIndex = 0;
  canvasEl.setAttribute('role', 'application');
  canvasEl.setAttribute(
    'aria-label',
    'Easing curve editor. Press 1 or 2 to select a control point, then use arrow keys to nudge it.',
  );
  canvasWrap.appendChild(canvasEl);

  const hoverRow = el('div', 'cf-hover', 'Hover the curve to inspect (x, y) and progress.');
  const warning = el('div', 'cf-warning', '⚠ Control point Y is outside 0–1 (overshoot/undershoot).');
  warning.hidden = true;

  const cssRow = el('div', 'cf-css-row');
  const cssOut = el('code', 'cf-css', toCss(curve));
  const copyCssBtn = button('Copy CSS', () => copyText(toCss(curve), 'CSS snippet copied'));
  cssRow.append(cssOut, copyCssBtn);

  const linkRow = el('div', 'cf-link-row');
  const linkOut = el('code', 'cf-link', '');
  const copyLinkBtn = button('Copy link', () => copyText(permalinkUrl(), 'Permalink copied'));
  linkRow.append(linkOut, copyLinkBtn);

  const controls = el('div', 'cf-controls');
  const playBtn = button('▶ Play', () => preview.play());
  const pauseBtn = button('❚❚ Pause', () => preview.pause());
  const restartBtn = button('↺ Restart', () => preview.restart());
  const durationInput = el('input', 'cf-duration');
  durationInput.type = 'number';
  durationInput.min = '200';
  durationInput.max = '10000';
  durationInput.step = '100';
  durationInput.value = String(durationMs);
  durationInput.setAttribute('aria-label', 'Animation duration in milliseconds');
  durationInput.addEventListener('change', () => {
    durationMs = Number(durationInput.value) || 1000;
    preview.setDuration(durationMs);
  });
  controls.append(playBtn, pauseBtn, restartBtn, el('span', 'cf-label', 'Duration (ms)'), durationInput);

  const previewWrap = el('div', 'cf-preview-wrap');

  left.append(canvasWrap, hoverRow, warning, cssRow, linkRow, controls, previewWrap);

  // Right column: library
  const right = el('aside', 'cf-right');
  const libTitle = el('h2', 'cf-h2', 'Library');
  const libList = el('ul', 'cf-lib-list');
  const libActions = el('div', 'cf-lib-actions');
  const saveBtn = button('Save current curve', () => {
    const id = addCurve(library, curve);
    renameCurve(library, id, curveName());
    renderLibrary();
    toast('Curve saved to library');
  });
  const exportBtn = button('Export JSON', () => exportLibrary());
  const importInput = el('input', 'cf-file');
  importInput.type = 'file';
  importInput.accept = 'application/json,.json';
  importInput.hidden = true;
  importInput.addEventListener('change', () => importLibrary(importInput));
  const importBtn = button('Import JSON', () => importInput.click());
  const compareBtn = button('Compare: off', () => {
    compare = !compare;
    compareBtn.textContent = `Compare: ${compare ? 'on' : 'off'}`;
    compareBtn.classList.toggle('cf-btn--active', compare);
    if (compare) {
      const curves: Record<string, Curve> = {};
      Object.values(library.curves).forEach((c) => {
        curves[c.id] = c;
      });
      preview.showGhosts(curves);
      toast('Compare mode: library curves overlaid as ghosts');
    } else {
      preview.hideGhosts();
    }
  });
  libActions.append(saveBtn, exportBtn, importBtn, importInput, compareBtn);

  const fixturesTitle = el('h3', 'cf-h3', 'Fixtures');
  const fixturesList = el('ul', 'cf-fixtures');
  FIXTURES.forEach((f) => {
    const li = el('li', 'cf-fixture');
    const b = button(f.name, () => {
      curve = { ...f.curve };
      applyCurve();
      toast(`Loaded fixture: ${f.name}`);
    });
    li.appendChild(b);
    fixturesList.appendChild(li);
  });

  right.append(libTitle, libList, libActions, fixturesTitle, fixturesList);

  main.append(left, right);

  const toastArea = el('div', 'cf-toasts');
  toastArea.setAttribute('aria-live', 'polite');

  const footer = el('footer', 'cf-footer');
  footer.append(
    el('span', '', 'Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/'),
  );

  root.append(header, main, toastArea, footer);

  // ---------- core objects ----------
  const canvas = new CurveCanvas(canvasEl, curve);
  const preview = new AnimationPreview(previewWrap);

  canvas.setHandlers({
    onCurveChange: (p1x, p1y, p2x, p2y) => {
      curve = { p1x, p1y, p2x, p2y };
      syncCurveUI();
    },
    onHoverChange: (point: Point | null) => {
      if (!point) {
        hoverRow.textContent = 'Hover the curve to inspect (x, y) and progress.';
        return;
      }
      const x = round3(point.x);
      const y = round3(point.y);
      const pct = Math.round(progressAtX(curve, x) * 1000) / 10;
      hoverRow.textContent = `(${x}, ${y}) — ${pct}% progress`;
    },
  });
  canvas.select(selected);

  preview.setHandlers({
    onProgress: (p) => {
      // reserved for future readouts
      void p;
    },
  });
  preview.setCurve(curve);
  preview.setDuration(durationMs);

  // ---------- keyboard ----------
  canvasEl.addEventListener('keydown', (evt: KeyboardEvent) => {
    if (evt.key === '1') {
      selected = 'p1';
      canvas.select('p1');
      toast('Selected control point 1');
      evt.preventDefault();
      return;
    }
    if (evt.key === '2') {
      selected = 'p2';
      canvas.select('p2');
      toast('Selected control point 2');
      evt.preventDefault();
      return;
    }
    const step = evt.shiftKey ? 0.1 : 0.01;
    let dx = 0;
    let dy = 0;
    if (evt.key === 'ArrowLeft') dx = -step;
    else if (evt.key === 'ArrowRight') dx = step;
    else if (evt.key === 'ArrowUp') dy = step;
    else if (evt.key === 'ArrowDown') dy = -step;
    else return;
    evt.preventDefault();
    if (!selected) {
      toast('Press 1 or 2 to select a control point first');
      return;
    }
    if (selected === 'p1') {
      curve = {
        ...curve,
        p1x: clamp(curve.p1x + dx, 0, 1),
        p1y: curve.p1y + dy,
      };
    } else {
      curve = {
        ...curve,
        p2x: clamp(curve.p2x + dx, 0, 1),
        p2y: curve.p2y + dy,
      };
    }
    applyCurve();
  });

  // ---------- permalinks ----------
  function permalinkUrl(): string {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}${encodePermalink(curve)}`;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.has('curve')) {
    const loaded = decodePermalink(window.location.search);
    if (loaded) {
      curve = loaded;
      if (hasOutOfRangeY(curve)) {
        // warning element is shown by syncCurveUI
      }
      toast('Loaded curve from link');
    } else {
      toast('Invalid curve link — loaded default curve');
    }
  }

  // ---------- render helpers ----------
  function applyCurve(): void {
    canvas.setCurve(curve);
    preview.setCurve(curve);
    syncCurveUI();
  }

  function syncCurveUI(): void {
    cssOut.textContent = toCss(curve);
    linkOut.textContent = encodePermalink(curve);
    warning.hidden = !hasOutOfRangeY(curve);
    if (hasOutOfRangeY(curve)) {
      warning.textContent = '⚠ Control point Y is outside 0–1 (overshoot/undershoot).';
    }
  }

  function curveName(): string {
    const css = toCss(curve);
    const existing = Object.values(library.curves).find((c) => toCss(c) === css);
    return existing ? existing.name : `Curve ${Object.keys(library.curves).length + 1}`;
  }

  function renderLibrary(): void {
    libList.innerHTML = '';
    Object.values(library.curves).forEach((entry) => {
      libList.appendChild(libraryRow(entry));
    });
  }

  function libraryRow(entry: LibraryCurve): HTMLLIElement {
    const li = el('li', 'cf-lib-item');
    const nameBtn = button(entry.name, () => {
      curve = { p1x: entry.p1x, p1y: entry.p1y, p2x: entry.p2x, p2y: entry.p2y };
      applyCurve();
      toast(`Loaded: ${entry.name}`);
    }, 'cf-btn cf-btn--link');
    const meta = el('span', 'cf-lib-meta', toCss(entry));
    const renameBtn = button('Rename', () => {
      const next = window.prompt('New name', entry.name);
      if (next !== null && next.trim() !== '') {
        renameCurve(library, entry.id, next.trim());
        renderLibrary();
      }
    }, 'cf-btn cf-btn--mini');
    const delBtn = button('Delete', () => {
      deleteCurve(library, entry.id);
      renderLibrary();
      toast(`Deleted: ${entry.name}`);
    }, 'cf-btn cf-btn--mini cf-btn--danger');
    li.append(nameBtn, meta, renameBtn, delBtn);
    return li;
  }

  function exportLibrary(): void {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      curves: Object.values(library.curves).map((c) => ({
        name: c.name,
        p1x: c.p1x,
        p1y: c.p1y,
        p2x: c.p2x,
        p2y: c.p2y,
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a');
    a.href = url;
    a.download = 'curveforge-library.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Library exported as JSON');
  }

  function importLibrary(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const curves = Array.isArray(data.curves) ? data.curves : [];
        let count = 0;
        curves.forEach((c: Record<string, unknown>) => {
          const p1x = Number(c.p1x);
          const p1y = Number(c.p1y);
          const p2x = Number(c.p2x);
          const p2y = Number(c.p2y);
          if (![p1x, p1y, p2x, p2y].every(Number.isFinite)) return;
          const id = addCurve(library, {
            p1x: clamp(p1x, 0, 1),
            p1y,
            p2x: clamp(p2x, 0, 1),
            p2y,
          });
          const name = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `Imported ${count + 1}`;
          renameCurve(library, id, name);
          count += 1;
        });
        renderLibrary();
        toast(`Imported ${count} curve${count === 1 ? '' : 's'}`);
      } catch {
        toast('Import failed: invalid JSON');
      }
      input.value = '';
    };
    reader.readAsText(file);
  }

  function toast(message: string): void {
    const t = el('div', 'cf-toast', message);
    toastArea.appendChild(t);
    window.setTimeout(() => t.remove(), TOAST_MS);
  }

  async function copyText(text: string, success: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      toast(success);
    } catch {
      toast('Copy failed — clipboard unavailable');
    }
  }

  function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // ---------- boot ----------
  renderLibrary();
  syncCurveUI();
  canvas.setSize(canvasWrap.clientWidth || 640, canvasWrap.clientHeight || 420);

  // Responsive canvas sizing
  const ro = new ResizeObserver(() => {
    canvas.setSize(canvasWrap.clientWidth, canvasWrap.clientHeight);
  });
  ro.observe(canvasWrap);

  // Reduced motion listener
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onMq = (): void => preview.setReducedMotion(mq.matches);
  mq.addEventListener('change', onMq);
  onMq();

  void STORAGE_LIB; // referenced for clarity of the storage key
  void saveLibrary;
}