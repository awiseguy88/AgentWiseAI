import type { Curve } from '../types';
import { clamp01, round3 } from './bezier';

export function encodePermalink(curve: Curve): string {
  const p = {
    p1x: round3(curve.p1x),
    p1y: round3(curve.p1y),
    p2x: round3(curve.p2x),
    p2y: round3(curve.p2y),
  };
  return `?curve=${p.p1x},${p.p1y},${p.p2x},${p.p2y}`;
}

export function decodePermalink(search: string): Curve | null {
  const m = search.match(/[?&]curve=([^&#]+)/);
  if (!m) return null;
  const parts = m[1].split(',').map(Number);
  if (parts.length !== 4) return null;
  const [p1x, p1y, p2x, p2y] = parts;
  if (parts.some((v) => !Number.isFinite(v))) return null;
  // clamp X to [0,1] on load (Y stays unbounded)
  return {
    p1x: clamp01(p1x),
    p1y: p1y,
    p2x: clamp01(p2x),
    p2y: p2y,
  };
}

export function currentPermalink(): string {
  return encodePermalink({
    p1x: 0.25, p1y: 0.1, p2x: 0.25, p2y: 1,
  });
}