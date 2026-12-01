// CropCraft — app entry.

import { Settings, CropBox } from './types';
import { loadSettings, saveSettings, resetSettings } from './engine/settings';
import { loadImageFile, isSupportedFile } from './engine/image-loader';
import { clampBox, fullBox, enforceRatio, moveBox, resizeByHandle, setDimensions } from './engine/crop';
import { canvasToBlob, downloadBlob, drawCrop } from './engine/export';
import { initShell, showEmpty, showStage, setError, clearError, getToolbar, getCanvasWrap } from './ui/shell';
import { buildToolbar, updatePreview, makeDownloadFilename, ControlsRefs } from './ui/controls';
import { drawScene, hitHandle } from './ui/canvas-renderer';
import { initShortcuts } from './ui/shortcuts';

let settings = loadSettings();
let sourceImage: HTMLImageElement | null = null;
let cropBox: CropBox = { x: 0, y: 0, w: 0, h: 0 };
let controls: ControlsRefs | null = null;
let sourceName = 'cropcraft';
let canvas: HTMLCanvasElement | null = null;

// Display scale: CSS px per source px, capped so the canvas fits the viewport.
function computeScale(): number {
  if (!sourceImage) return 1;
  const maxW = Math.max(320, window.innerWidth - 100);
  return Math.min(maxW / sourceImage.naturalWidth, 1);
}

function renderCanvas(): void {
  if (!sourceImage || !canvas) return;
  drawScene(canvas, sourceImage, cropBox, computeScale());
}

function updateDimensions(): void {
  if (!controls) return;
  controls.widthInput.value = String(Math.round(cropBox.w));
  controls.heightInput.value = String(Math.round(cropBox.h));
  if (sourceImage) {
    updatePreview(controls.previewCtx, controls.previewCanvas, sourceImage, cropBox);
  }
}

function applyCrop(box: CropBox): void {
  if (!sourceImage) return;
  cropBox = clampBox(box, sourceImage.naturalWidth, sourceImage.naturalHeight);
  settings.crop = { ...cropBox };
  saveSettings(settings);
  renderCanvas();
  updateDimensions();
}

function buildCanvas(): void {
  const wrap = getCanvasWrap();
  wrap.innerHTML = '';
  canvas = document.createElement('canvas');
  canvas.id = 'canvas';
  wrap.appendChild(canvas);
  attachCanvasInteractions();
}

async function handleLoad(file: File): Promise<void> {
  clearError();
  if (!isSupportedFile(file)) {
    setError(`Unsupported file type: ${file.name || 'unknown'}. Please load a JPG, PNG, WebP, AVIF, BMP, or GIF.`);
    return;
  }
  try {
    sourceName = file.name.replace(/\.[^/.]+$/, '') || 'cropcraft';
    sourceImage = await loadImageFile(file);
    cropBox = fullBox(sourceImage.naturalWidth, sourceImage.naturalHeight);
    if (settings.ratio !== null) {
      cropBox = enforceRatio(cropBox, settings.ratio, sourceImage.naturalWidth, sourceImage.naturalHeight);
    }
    showStage();
    buildCanvas();
    buildToolbarForImage();
    applyCrop(cropBox);
  } catch {
    setError('Failed to load image. The file may be corrupt or the format unsupported.');
  }
}

function buildToolbarForImage(): void {
  const toolbar = getToolbar();
  toolbar.innerHTML = '';
  controls = buildToolbar(settings, sourceName);

  controls.ratioSelect.addEventListener('change', () => {
    const v = controls!.ratioSelect.value;
    settings.ratio = v === 'free' ? null : Number(v);
    if (settings.ratio !== null) {
      cropBox = enforceRatio(cropBox, settings.ratio, sourceImage!.naturalWidth, sourceImage!.naturalHeight);
      applyCrop(cropBox);
    }
  });

  const onDimChange = () => {
    const w = parseFloat(controls!.widthInput.value);
    const h = parseFloat(controls!.heightInput.value);
    if (!isNaN(w) && !isNaN(h)) {
      cropBox = setDimensions(cropBox, w, h, settings.ratio, sourceImage!.naturalWidth, sourceImage!.naturalHeight);
      applyCrop(cropBox);
    }
  };
  controls.widthInput.addEventListener('change', onDimChange);
  controls.heightInput.addEventListener('change', onDimChange);

  controls.formatSelect.addEventListener('change', () => {
    settings.format = controls!.formatSelect.value as Settings['format'];
    const showQ = settings.format === 'jpeg' || settings.format === 'webp';
    controls!.qualityInput.style.display = showQ ? 'inline-block' : 'none';
    controls!.qualityLabel.style.display = showQ ? 'inline-block' : 'none';
  });

  controls.qualityInput.addEventListener('input', () => {
    settings.quality = Number(controls!.qualityInput.value);
    saveSettings(settings);
  });

  controls.resetBtn.addEventListener('click', resetCrop);
  controls.downloadBtn.addEventListener('click', download);

  toolbar.classList.add('visible');
}

function resetCrop(): void {
  if (!sourceImage) return;
  cropBox = fullBox(sourceImage.naturalWidth, sourceImage.naturalHeight);
  if (settings.ratio !== null) {
    cropBox = enforceRatio(cropBox, settings.ratio, sourceImage.naturalWidth, sourceImage.naturalHeight);
  }
  applyCrop(cropBox);
}

async function download(): Promise<void> {
  if (!sourceImage || !controls) return;
  try {
    const out = document.createElement('canvas');
    drawCrop(sourceImage, cropBox, out);
    const blob = await canvasToBlob(out, settings.format, settings.quality);
    const name = makeDownloadFilename(settings, cropBox, sourceName);
    downloadBlob(blob, name);
  } catch {
    setError('Failed to export image. Please try a different format.');
  }
}

// Pointer drag/resize on the canvas.
function attachCanvasInteractions(): void {
  if (!canvas) return;
  let dragging = false;
  let mode: string | null = null;
  let startX = 0;
  let startY = 0;
  let initialBox: CropBox | null = null;

  function toSource(e: PointerEvent): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    const scale = computeScale();
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!sourceImage) return;
    const p = toSource(e);
    const handle = hitHandle(cropBox, p.x, p.y);
    if (handle) {
      dragging = true;
      mode = handle;
      startX = p.x;
      startY = p.y;
      initialBox = { ...cropBox };
      canvas!.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !initialBox || !sourceImage) return;
    const p = toSource(e);
    const dx = p.x - startX;
    const dy = p.y - startY;
    let next: CropBox;
    if (mode === 'move') {
      next = moveBox(initialBox, dx, dy, sourceImage.naturalWidth, sourceImage.naturalHeight);
    } else if (mode) {
      next = resizeByHandle(initialBox, mode, p.x, p.y, settings.ratio, sourceImage.naturalWidth, sourceImage.naturalHeight);
    } else {
      return;
    }
    applyCrop(next);
  });

  const end = () => { dragging = false; mode = null; initialBox = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

// File input + drag-drop.
function initInput(): void {
  const fileInput = document.getElementById('fileInput') as HTMLInputElement | null;
  fileInput?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) handleLoad(file);
  });

  document.body.addEventListener('dragover', (e) => { e.preventDefault(); });
  document.body.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) handleLoad(file);
  });
}

// Main bootstrap.
function main(): void {
  initShell(settings);
  initInput();
  initShortcuts(resetCrop, download);
  // A shared URL hash is applied once the user loads an image (crop settings
  // apply to the newly loaded image); no image data is ever placed in the URL.
  showEmpty();
}

document.addEventListener('DOMContentLoaded', main);