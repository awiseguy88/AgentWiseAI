// Export: render crop region to canvas and download via canvas.toBlob.

import { OutputFormat } from '../types';
import { extension } from './formats';

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  format: OutputFormat;
}

// Render the crop region of `image` into `canvas` (already sized to crop w/h).
export function drawCrop(image: HTMLImageElement | HTMLCanvasElement, box: { x: number; y: number; w: number; h: number }, canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  canvas.width = Math.max(1, Math.round(box.w));
  canvas.height = Math.max(1, Math.round(box.h));
  ctx.drawImage(image, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
}

// Download canvas content as a file via toBlob.
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Build a Blob from canvas with format/quality.
export async function canvasToBlob(canvas: HTMLCanvasElement, format: OutputFormat, quality: number): Promise<Blob> {
  const mime = format === 'original' ? 'image/png' : formatToMime(format);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))),
      mime,
      quality / 100,
    );
  });
}

export function formatToMime(format: OutputFormat): string {
  switch (format) {
    case 'jpeg': return 'image/jpeg';
    case 'webp': return 'image/webp';
    default: return 'image/png';
  }
}

// Filename for download.
export function buildFilename(format: OutputFormat, box: { w: number; h: number }, pattern: string, custom: string, index = 0): string {
  const ext = extension(format);
  const base = custom || 'cropcraft';
  let name: string;
  switch (pattern) {
    case 'crop':
      name = `${base}_${Math.round(box.w)}x${Math.round(box.h)}`;
      break;
    case 'sequential':
      name = `${base}_${String(index).padStart(3, '0')}`;
      break;
    case 'custom':
      name = base;
      break;
    default:
      name = `${base}_${Math.round(box.w)}x${Math.round(box.h)}`;
  }
  return `${name}.${ext}`;
}