/**
 * BarForge — SVG & PNG rendering.
 *
 * Renders an encoded module pattern into an SVG document and, when a canvas is
 * available, into a PNG raster at a requested DPI. All logic is deterministic
 * and dependency-free.
 */

import type { EncodedBarcode, RenderOptions } from './types';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function mmToPx(mm: number, dpi: number): number {
  return (mm / 25.4) * dpi;
}

/** Convert a quiet zone spec into pixels given module width and dpi. */
export function quietZonePx(quietZone: 'auto' | number, moduleWidth: number, dpi: number): number {
  if (quietZone === 'auto') return moduleWidth * 10;
  return mmToPx(quietZone, dpi);
}

/** Build the SVG document for an encoded barcode. */
export function renderSVG(
  encoded: EncodedBarcode,
  opts: RenderOptions,
): string {
  const { modules, quietZone: qzModules, text } = encoded;
  const moduleWidth = opts.moduleWidth;
  const barHeight = opts.barHeight;
  const qzPx = quietZonePx(opts.quietZone, moduleWidth, opts.dpi);

  const barCount = modules.length;
  const width = qzPx * 2 + barCount * moduleWidth;
  const height = barHeight;

  // Compute viewBox and transform for rotation.
  let viewBox = `0 0 ${width} ${height}`;
  let transform = '';
  let svgWidth = width;
  let svgHeight = height;
  if (opts.rotation === 90 || opts.rotation === 270) {
    viewBox = `0 0 ${height} ${width}`;
    svgWidth = height;
    svgHeight = width;
    transform = `rotate(${opts.rotation}) translate(${
      opts.rotation === 90 ? `-${height} 0` : `0 -${width}`
    })`;
  } else if (opts.rotation === 180) {
    transform = `rotate(180 ${width / 2} ${height / 2})`;
  }

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="${SVG_NS}" width="${svgWidth}" height="${svgHeight}" viewBox="${viewBox}" role="img" aria-label="Barcode">`,
  );
  if (transform) parts.push(`<g transform="${transform}">`);
  // Background / quiet zone.
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${height}" fill="white" />`,
  );
  // Bars.
  const barRects: string[] = [];
  let x = qzPx;
  modules.forEach((isBar, i) => {
    if (!isBar) {
      x += moduleWidth;
      return;
    }
    // Merge consecutive bars into one rect to keep output compact.
    let run = 1;
    while (i + run < modules.length && modules[i + run]) run++;
    barRects.push(
      `<rect x="${x}" y="0" width="${run * moduleWidth}" height="${barHeight}" fill="black" />`,
    );
    x += run * moduleWidth;
    i += run - 1;
  });
  parts.push(`<g fill="black">${barRects.join('')}</g>`);
  if (transform) parts.push('</g>');

  // Human readable text.
  if (opts.showText && text) {
    const textY = barHeight + opts.fontSize + 6;
    const textHeight = barHeight + opts.fontSize + 16;
    // Adjust viewBox height if we added text (already accounted via height? we keep barHeight only; extend).
    parts.push(
      `<text x="${width / 2}" y="${textY}" font-family="${escapeXml(
        opts.fontFamily,
      )}" font-size="${opts.fontSize}" text-anchor="middle" fill="black">${escapeXml(
        text,
      )}</text>`,
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

/** Escape XML special characters. */
function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Build a filename for a rendered barcode. */
export function barcodeFileName(label: string, symbology: string): string {
  const safe = label.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'barcode';
  return `${safe}-${symbology}`;
}

/**
 * Render an encoded barcode to a PNG Data URL using an offscreen canvas.
 * Returns null when no canvas is available (e.g. Node without canvas shim).
 */
export function renderPNGDataURL(
  encoded: EncodedBarcode,
  opts: RenderOptions,
): string | null {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return null;
  }
  const moduleWidth = opts.moduleWidth;
  const barHeight = opts.barHeight;
  const qzPx = quietZonePx(opts.quietZone, moduleWidth, opts.dpi);
  const barCount = encoded.modules.length;
  const width = qzPx * 2 + barCount * moduleWidth;
  const height = barHeight;

  // Scale factor for requested DPI relative to a 96dpi CSS canvas.
  const scale = opts.dpi / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  let x = qzPx * scale;
  const mw = moduleWidth * scale;
  encoded.modules.forEach((isBar, i) => {
    if (!isBar) {
      x += mw;
      return;
    }
    let run = 1;
    while (i + run < encoded.modules.length && encoded.modules[i + run]) run++;
    ctx.fillRect(x, 0, run * mw, canvas.height);
    x += run * mw;
    i += run - 1;
  });
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Estimate PNG pixel dimensions for a barcode at the given DPI (for validation
 * of AT-09 style checks without requiring a real canvas).
 */
export function pngDimensions(encoded: EncodedBarcode, opts: RenderOptions): {
  width: number;
  height: number;
} {
  const moduleWidth = opts.moduleWidth;
  const barHeight = opts.barHeight;
  const qzPx = quietZonePx(opts.quietZone, moduleWidth, opts.dpi);
  const width = qzPx * 2 + encoded.modules.length * moduleWidth;
  const height = barHeight;
  const scale = opts.dpi / 96;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}