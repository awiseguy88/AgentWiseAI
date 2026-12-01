// UI controls: toolbar with aspect ratios, format, quality, width/height, reset, download.

import { Settings, DEFAULT_RATIOS } from '../types';
import { formatList, qualityVisible, extension } from '../engine/formats';
import { buildFilename } from '../engine/filename';

export interface ControlsRefs {
  ratioSelect: HTMLSelectElement;
  customRatio: HTMLInputElement;
  widthInput: HTMLInputElement;
  heightInput: HTMLInputElement;
  formatSelect: HTMLSelectElement;
  qualityInput: HTMLInputElement;
  qualityLabel: HTMLElement;
  patternSelect: HTMLSelectElement;
  patternCustom: HTMLInputElement;
  resetBtn: HTMLButtonElement;
  downloadBtn: HTMLButtonElement;
  previewCanvas: HTMLCanvasElement;
  previewCtx: CanvasRenderingContext2D;
}

export function buildToolbar(settings: Settings, imageName: string): ControlsRefs {
  const toolbar = document.getElementById('toolbar')!;
  toolbar.innerHTML = '';

  // Group 1: aspect ratio
  const ratioGroup = document.createElement('div');
  ratioGroup.className = 'toolbar-group';
  const ratioLabel = document.createElement('span');
  ratioLabel.className = 'label';
  ratioLabel.textContent = 'Aspect Ratio';
  const ratioSelect = document.createElement('select');
  ratioSelect.id = 'ratioSelect';
  for (const r of DEFAULT_RATIOS) {
    const opt = document.createElement('option');
    opt.value = r.ratio === null ? 'free' : r.ratio.toString();
    opt.textContent = r.label;
    opt.selected = r.ratio === settings.ratio;
    ratioSelect.appendChild(opt);
  }
  ratioSelect.addEventListener('change', () => {
    const v = ratioSelect.value;
    settings.ratio = v === 'free' ? null : Number(v);
    if (v === 'free') settings.customRatio = '';
    updateRatioInputs();
  });
  ratioGroup.appendChild(ratioLabel);
  ratioGroup.appendChild(ratioSelect);

  const customRatio = document.createElement('input');
  customRatio.type = 'text';
  customRatio.id = 'customRatio';
  customRatio.placeholder = 'e.g. 4:3 or 16/9';
  customRatio.value = settings.customRatio;
  customRatio.style.display = 'none';
  customRatio.addEventListener('change', () => {
    const r = parseRatio(customRatio.value);
    if (r !== null) {
      settings.ratio = r;
      settings.customRatio = customRatio.value;
      ratioSelect.value = r.toString();
      updateRatioInputs();
    }
  });
  ratioGroup.appendChild(customRatio);

  function updateRatioInputs() {
    customRatio.style.display = settings.ratio === null ? 'block' : 'none';
  }
  updateRatioInputs();
  toolbar.appendChild(ratioGroup);

  // Group 2: width/height
  const dimGroup = document.createElement('div');
  dimGroup.className = 'toolbar-group';
  const dimLabel = document.createElement('span');
  dimLabel.className = 'label';
  dimLabel.textContent = 'Size (px)';
  const widthInput = document.createElement('input');
  widthInput.type = 'number';
  widthInput.min = '1';
  widthInput.id = 'widthInput';
  widthInput.placeholder = 'W';
  const heightInput = document.createElement('input');
  heightInput.type = 'number';
  heightInput.min = '1';
  heightInput.id = 'heightInput';
  heightInput.placeholder = 'H';
  dimGroup.appendChild(dimLabel);
  dimGroup.appendChild(widthInput);
  dimGroup.appendChild(heightInput);
  toolbar.appendChild(dimGroup);

  // Group 3: format/quality
  const fmtGroup = document.createElement('div');
  fmtGroup.className = 'toolbar-group';
  const fmtLabel = document.createElement('span');
  fmtLabel.className = 'label';
  fmtLabel.textContent = 'Format';
  const formatSelect = document.createElement('select');
  formatSelect.id = 'formatSelect';
  for (const f of formatList()) {
    const opt = document.createElement('option');
    opt.value = f.value;
    opt.textContent = f.label + (f.supported ? '' : ' (unsupported)');
    opt.disabled = !f.supported;
    opt.selected = f.value === settings.format;
    formatSelect.appendChild(opt);
  }
  fmtGroup.appendChild(fmtLabel);
  fmtGroup.appendChild(formatSelect);

  const qualityLabel = document.createElement('label');
  qualityLabel.className = 'label';
  qualityLabel.id = 'qualityLabel';
  qualityLabel.textContent = 'Quality';
  const qualityInput = document.createElement('input');
  qualityInput.type = 'range';
  qualityInput.min = '1';
  qualityInput.max = '100';
  qualityInput.id = 'qualityInput';
  qualityInput.value = String(settings.quality);
  qualityInput.style.display = qualityVisible(settings.format) ? 'inline-block' : 'none';
  fmtGroup.appendChild(qualityLabel);
  fmtGroup.appendChild(qualityInput);
  toolbar.appendChild(fmtGroup);

  formatSelect.addEventListener('change', () => {
    settings.format = formatSelect.value as Settings['format'];
    qualityInput.style.display = qualityVisible(settings.format) ? 'inline-block' : 'none';
    qualityLabel.style.display = qualityVisible(settings.format) ? 'inline-block' : 'none';
  });

  // Group 4: filename pattern
  const patternGroup = document.createElement('div');
  patternGroup.className = 'toolbar-group';
  const patternLabel = document.createElement('span');
  patternLabel.className = 'label';
  patternLabel.textContent = 'Filename';
  const patternSelect = document.createElement('select');
  patternSelect.id = 'patternSelect';
  const patterns = [
    { value: 'original', label: 'original_name' },
    { value: 'crop', label: 'cropcraft_{width}x{height}' },
    { value: 'sequential', label: 'cropcraft_xxx' },
    { value: 'custom', label: 'custom' },
  ];
  for (const p of patterns) {
    const opt = document.createElement('option');
    opt.value = p.value;
    opt.textContent = p.label;
    opt.selected = p.value === settings.filenamePattern;
    patternSelect.appendChild(opt);
  }
  const patternCustom = document.createElement('input');
  patternCustom.type = 'text';
  patternCustom.id = 'patternCustom';
  patternCustom.placeholder = 'custom name';
  patternCustom.value = settings.filenameCustom;
  patternCustom.style.display = settings.filenamePattern === 'custom' ? 'inline-block' : 'none';
  patternSelect.addEventListener('change', () => {
    settings.filenamePattern = patternSelect.value as Settings['filenamePattern'];
    patternCustom.style.display = settings.filenamePattern === 'custom' ? 'inline-block' : 'none';
  });
  patternCustom.addEventListener('input', () => {
    settings.filenameCustom = patternCustom.value;
  });
  patternGroup.appendChild(patternLabel);
  patternGroup.appendChild(patternSelect);
  patternGroup.appendChild(patternCustom);
  toolbar.appendChild(patternGroup);

  // Group 5: actions
  const actionGroup = document.createElement('div');
  actionGroup.className = 'toolbar-group';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.id = 'resetBtn';
  resetBtn.className = 'secondary';
  resetBtn.textContent = 'Reset';
  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.id = 'downloadBtn';
  downloadBtn.textContent = 'Download';
  actionGroup.appendChild(resetBtn);
  actionGroup.appendChild(downloadBtn);
  toolbar.appendChild(actionGroup);

  // Preview canvas
  const previewCanvas = document.createElement('canvas');
  previewCanvas.id = 'preview';
  previewCanvas.width = 160;
  previewCanvas.height = 160;
  previewCanvas.style.border = '1px solid var(--border)';
  previewCanvas.style.borderRadius = '4px';
  const previewWrap = document.createElement('div');
  previewWrap.style.marginTop = '8px';
  previewWrap.style.display = 'flex';
  previewWrap.style.alignItems = 'center';
  previewWrap.style.gap = '8px';
  previewWrap.appendChild(previewCanvas);
  toolbar.appendChild(previewWrap);

  const previewCtx = previewCanvas.getContext('2d')!;

  return {
    ratioSelect,
    customRatio,
    widthInput,
    heightInput,
    formatSelect,
    qualityInput,
    qualityLabel,
    patternSelect,
    patternCustom,
    resetBtn,
    downloadBtn,
    previewCanvas,
    previewCtx,
  };
}

// Update live preview.
export function updatePreview(
  previewCtx: CanvasRenderingContext2D,
  previewCanvas: HTMLCanvasElement,
  image: HTMLImageElement | HTMLCanvasElement,
  box: { x: number; y: number; w: number; h: number },
): void {
  const scale = Math.min(160 / box.w, 160 / box.h, 1);
  previewCanvas.width = Math.max(1, Math.round(box.w * scale));
  previewCanvas.height = Math.max(1, Math.round(box.h * scale));
  previewCtx.drawImage(image, box.x, box.y, box.w, box.h, 0, 0, previewCanvas.width, previewCanvas.height);
}

// Generate download filename.
export function makeDownloadFilename(settings: Settings, box: { w: number; h: number }, sourceName: string): string {
  const ext = settings.format === 'original' ? 'png' : settings.format === 'jpeg' ? 'jpg' : settings.format === 'webp' ? 'webp' : 'png';
  return buildFilename(ext, settings.filenamePattern, settings.filenameCustom, sourceName, box.w, box.h);
}

// Parse custom ratio input helper.
function parseRatio(input: string): number | null {
  const m = input.match(/^\s*([\d.]+)\s*[:/]\s*([\d.]+)\s*$/);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  if (b === 0) return null;
  return a / b;
}