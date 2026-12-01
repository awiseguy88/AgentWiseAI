// Canvas renderer: source image + crop rectangle overlay + resize handles.

import { CropBox } from '../types';

export const HANDLE_SIZE = 10;

export function drawScene(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  box: CropBox,
  scale: number,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  // dim outside crop region
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.clearRect(box.x * scale, box.y * scale, box.w * scale, box.h * scale);

  // crop border
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x * scale, box.y * scale, box.w * scale, box.h * scale);

  // handles
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1;
  const hs = HANDLE_SIZE;
  const positions: [number, number][] = [
    [box.x, box.y],
    [box.x + box.w / 2, box.y],
    [box.x + box.w, box.y],
    [box.x + box.w, box.y + box.h / 2],
    [box.x + box.w, box.y + box.h],
    [box.x + box.w / 2, box.y + box.h],
    [box.x, box.y + box.h],
    [box.x, box.y + box.h / 2],
  ];
  for (const [px, py] of positions) {
    ctx.fillRect(px * scale - hs / 2, py * scale - hs / 2, hs, hs);
    ctx.strokeRect(px * scale - hs / 2, py * scale - hs / 2, hs, hs);
  }
}

// Hit test for handle name given pointer (source px) and crop box. Returns handle name or null.
export function hitHandle(box: CropBox, px: number, py: number, tol = 8): string | null {
  const hs = tol;
  const corners: [string, number, number][] = [
    ['nw', box.x, box.y],
    ['n', box.x + box.w / 2, box.y],
    ['ne', box.x + box.w, box.y],
    ['e', box.x + box.w, box.y + box.h / 2],
    ['se', box.x + box.w, box.y + box.h],
    ['s', box.x + box.w / 2, box.y + box.h],
    ['sw', box.x, box.y + box.h],
    ['w', box.x, box.y + box.h / 2],
  ];
  for (const [name, hx, hy] of corners) {
    if (Math.abs(px - hx) <= hs && Math.abs(py - hy) <= hs) return name;
  }
  // inside box => move
  if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
    return 'move';
  }
  return null;
}