// Shareable URL hash encoding crop settings (no image data).

import { CropBox, Settings } from '../types';

export function encodeHash(settings: Settings): string {
  const box = settings.crop;
  const params: [string, string][] = [
    ['v', '1'],
    ['x', Math.round(box.x).toString()],
    ['y', Math.round(box.y).toString()],
    ['w', Math.round(box.w).toString()],
    ['h', Math.round(box.h).toString()],
    ['r', settings.ratio === null ? 'free' : settings.ratio.toString()],
    ['f', settings.format],
    ['q', settings.quality.toString()],
  ];
  const encoded = params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return `#crop/${encoded}`;
}

export function decodeHash(hash: string): Partial<Settings> | null {
  const m = hash.match(/^#crop\/(.*)$/);
  if (!m) return null;
  const qs = m[1];
  const map: Record<string, string> = {};
  qs.split('&').forEach((pair) => {
    const eq = pair.indexOf('=');
    if (eq === -1) return;
    map[decodeURIComponent(pair.slice(0, eq))] = decodeURIComponent(pair.slice(eq + 1));
  });
  const ratio = map.r === 'free' ? null : Number(map.r);
  return {
    crop: {
      x: Number(map.x) || 0,
      y: Number(map.y) || 0,
      w: Number(map.w) || 0,
      h: Number(map.h) || 0,
    },
    ratio: Number.isNaN(ratio!) ? null : ratio,
    format: map.f === 'original' || map.f === 'png' || map.f === 'jpeg' || map.f === 'webp' ? map.f : 'original',
    quality: Number(map.q) || 80,
  };
}