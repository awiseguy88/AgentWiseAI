import { describe, it, expect } from 'vitest';
import {
  pointAt,
  axisAt,
  solveTForX,
  progressAtX,
  samplePath,
  toCss,
  hasOutOfRangeY,
  round3,
  DEFAULT_CURVE,
  FIXTURES,
} from '../src/core/bezier';

describe('cubic bezier core', () => {
  it('starts at (0, 0) and ends at (1, 1)', () => {
    expect(pointAt(DEFAULT_CURVE, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAt(DEFAULT_CURVE, 1)).toEqual({ x: 1, y: 1 });
  });

  it('x is monotone non-decreasing for in-range control points', () => {
    const pts = samplePath(DEFAULT_CURVE, 128);
    for (let i = 1; i < pts.length; i += 1) {
      expect(pts[i].x).toBeGreaterThanOrEqual(pts[i - 1].x);
    }
    expect(pts[0].x).toBe(0);
    expect(pts[pts.length - 1].x).toBe(1);
  });

  it('solveTForX round-trips deterministically', () => {
    for (const x of [0, 0.1, 0.333, 0.5, 0.777, 1]) {
      const t = solveTForX(DEFAULT_CURVE, x);
      expect(pointAt(DEFAULT_CURVE, t).x).toBeCloseTo(x, 6);
      const t2 = solveTForX(DEFAULT_CURVE, x);
      expect(t2).toBe(t); // deterministic, fixed iteration
    }
  });

  it('clamps out-of-domain x requests', () => {
    expect(solveTForX(DEFAULT_CURVE, -5)).toBeGreaterThanOrEqual(0);
    expect(solveTForX(DEFAULT_CURVE, 5)).toBeLessThanOrEqual(1);
  });

  it('progressAtX returns 0 at x=0 and 1 at x=1', () => {
    expect(progressAtX(DEFAULT_CURVE, 0)).toBeCloseTo(0, 6);
    expect(progressAtX(DEFAULT_CURVE, 1)).toBeCloseTo(1, 6);
  });

  it('toCss formats the curve', () => {
    expect(toCss(DEFAULT_CURVE)).toBe('cubic-bezier(0.25, 0.1, 0.25, 1)');
    expect(toCss({ p1x: 0.55, p1y: 0.055, p2x: 0.675, p2y: 0.19 })).toBe(
      'cubic-bezier(0.55, 0.055, 0.675, 0.19)',
    );
  });

  it('detects out-of-range Y', () => {
    expect(hasOutOfRangeY(DEFAULT_CURVE)).toBe(false);
    expect(hasOutOfRangeY(FIXTURES[1].curve)).toBe(true); // bounce has p1y = 1.56
    expect(hasOutOfRangeY({ p1x: 0.5, p1y: 1.0001, p2x: 0.5, p2y: 0.5 })).toBe(true);
    expect(hasOutOfRangeY({ p1x: 0.5, p1y: -0.2, p2x: 0.5, p2y: 0.5 })).toBe(true);
  });

  it('round3 rounds to three decimals', () => {
    expect(round3(0.12345)).toBe(0.123);
    expect(round3(0.9999)).toBe(1);
  });

  it('fixtures match the approved values', () => {
    expect(FIXTURES.map((f) => f.name)).toEqual(['Ease-out', 'Bounce', 'Sharp entry']);
    expect(FIXTURES[0].curve).toEqual(DEFAULT_CURVE);
    expect(FIXTURES[1].curve).toEqual({ p1x: 0.34, p1y: 1.56, p2x: 0.64, p2y: 1 });
    expect(FIXTURES[2].curve).toEqual({ p1x: 0.55, p1y: 0.055, p2x: 0.675, p2y: 0.19 });
  });

  it('sampling is deterministic (no randomness)', () => {
    const a = samplePath(DEFAULT_CURVE, 200);
    const b = samplePath(DEFAULT_CURVE, 200);
    expect(a).toEqual(b);
  });
});

describe('axisAt', () => {
  it('is the Bernstein cubic for one axis', () => {
    expect(axisAt(0, 0.25, 0.25)).toBe(0);
    expect(axisAt(1, 0.25, 0.25)).toBe(1);
    expect(axisAt(0.5, 0, 1)).toBeCloseTo(0.5, 10);
  });
});