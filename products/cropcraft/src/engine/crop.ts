// Crop box math: drag, resize handles, clamping, aspect ratio presets.

import { CropBox } from '../types';

export interface Handle {
  name: string;
  cursor: string;
}

export const HANDLES: Handle[] = [
  { name: 'nw', cursor: 'nwse-resize' },
  { name: 'n', cursor: 'ns-resize' },
  { name: 'ne', cursor: 'nesw-resize' },
  { name: 'e', cursor: 'ew-resize' },
  { name: 'se', cursor: 'nwse-resize' },
  { name: 's', cursor: 'ns-resize' },
  { name: 'sw', cursor: 'nesw-resize' },
  { name: 'w', cursor: 'ew-resize' },
];

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function fullBox(w: number, h: number): CropBox {
  return { x: 0, y: 0, w, h };
}

// Enforce aspect ratio on a crop box, given a target ratio (w/h) or null (free).
export function enforceRatio(box: CropBox, ratio: number | null, imgW: number, imgH: number): CropBox {
  if (!ratio) return clampBox(box, imgW, imgH);
  // keep center stable by adjusting w,h
  let { x, y, w, h } = box;
  // adjust dimensions to ratio while preserving center
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = ratio;
  if (w / h > r) {
    w = h * r;
  } else {
    h = w / r;
  }
  x = cx - w / 2;
  y = cy - h / 2;
  return clampBox({ x, y, w, h }, imgW, imgH);
}

export function clampBox(box: CropBox, imgW: number, imgH: number): CropBox {
  const min = 10;
  let { x, y, w, h } = box;
  w = clamp(w, min, imgW);
  h = clamp(h, min, imgH);
  x = clamp(x, 0, imgW - w);
  y = clamp(y, 0, imgH - h);
  return { x, y, w, h };
}

// Move crop box by dx,dy (source px), clamped to image bounds.
export function moveBox(box: CropBox, dx: number, dy: number, imgW: number, imgH: number): CropBox {
  return clampBox({ x: box.x + dx, y: box.y + dy, w: box.w, h: box.h }, imgW, imgH);
}

// Resize by handle name, given new x/y (source px) for that handle anchor.
export function resizeByHandle(box: CropBox, handle: string, anchorX: number, anchorY: number, ratio: number | null, imgW: number, imgH: number): CropBox {
  let { x, y, w, h } = box;
  switch (handle) {
    case 'nw': w += x - anchorX; h += y - anchorY; x = anchorX; y = anchorY; break;
    case 'n': h += y - anchorY; y = anchorY; break;
    case 'ne': w = anchorX - x; h += y - anchorY; y = anchorY; break;
    case 'e': w = anchorX - x; break;
    case 'se': w = anchorX - x; h = anchorY - y; break;
    case 's': h = anchorY - y; break;
    case 'sw': w += x - anchorX; x = anchorX; h = anchorY - y; break;
    case 'w': w += x - anchorX; x = anchorX; break;
  }
  if (w < 10) { w = 10; }
  if (h < 10) { h = 10; }
  const res = enforceRatio({ x, y, w, h }, ratio, imgW, imgH);
  return res;
}

// Sync crop box from width/height inputs.
export function setDimensions(box: CropBox, w: number, h: number, ratio: number | null, imgW: number, imgH: number): CropBox {
  return clampBox(enforceRatio({ x: box.x, y: box.y, w, h }, ratio, imgW, imgH), imgW, imgH);
}

// Parse custom ratio "w:h" -> number or null.
export function parseRatio(input: string): number | null {
  const m = input.match(/^\s*([\d.]+)\s*[:/]\s*([\d.]+)\s*$/);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  if (b === 0) return null;
  return a / b;
}