import type { Curve, Point } from '../types';

export const DEFAULT_CURVE: Curve = { p1x: 0.25, p1y: 0.1, p2x: 0.25, p2y: 1 };

export const FIXTURES: ReadonlyArray<{ name: string; curve: Curve }> = [
  { name: 'Ease-out', curve: DEFAULT_CURVE },
  { name: 'Bounce', curve: { p1x: 0.34, p1y: 1.56, p2x: 0.64, p2y: 1 } },
  { name: 'Sharp entry', curve: { p1x: 0.55, p1y: 0.055, p2x: 0.675, p2y: 0.19 } },
];

export function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Evaluate the cubic Bezier for one axis at parameter t in [0, 1]. */
export function axisAt(t: number, a: number, b: number): number {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return 3 * mt2 * t * a + 3 * mt * t2 * b + t2 * t;
}

/** Evaluate the cubic Bezier point at parameter t in [0, 1]. */
export function pointAt(curve: Curve, t: number): Point {
  return {
    x: axisAt(t, curve.p1x, curve.p2x),
    y: axisAt(t, curve.p1y, curve.p2y),
  };
}

/**
 * Find the parameter t whose x equals targetX, using deterministic bisection.
 * X is monotone non-decreasing when control points lie in [0, 1], so bisection
 * converges to a fixed tolerance without any randomness.
 */
export function solveTForX(curve: Curve, targetX: number, tolerance = 1e-7): number {
  const target = clamp01(targetX);
  let lo = 0;
  let hi = 1;
  // Fixed iteration count keeps this deterministic and bounded.
  for (let i = 0; i < 64; i += 1) {
    const mid = (lo + hi) / 2;
    const x = pointAt(curve, mid).x;
    if (x < target) lo = mid;
    else hi = mid;
    if (hi - lo < tolerance) break;
  }
  return (lo + hi) / 2;
}

/** Progress y for an input x (time fraction), using solveTForX. */
export function progressAtX(curve: Curve, targetX: number): number {
  return pointAt(curve, solveTForX(curve, targetX)).y;
}

/** Sample the curve into N+1 points for path rendering (deterministic). */
export function samplePath(curve: Curve, segments = 256): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= segments; i += 1) {
    pts.push(pointAt(curve, i / segments));
  }
  return pts;
}

/** Nearest sample point to a canvas-space point, plus its distance. */
export function nearestSample(
  curve: Curve,
  target: Point,
  segments = 512,
): { point: Point; distance: number } {
  let best = pointAt(curve, 0);
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= segments; i += 1) {
    const p = pointAt(curve, i / segments);
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { point: best, distance: bestDist };
}

/** CSS cubic-bezier() snippet for a curve. */
export function toCss(curve: Curve, digits = 3): string {
  const f = (v: number): string => {
    const rounded = Number(v.toFixed(digits));
    return Object.is(rounded, -0) ? '0' : String(rounded);
  };
  return `cubic-bezier(${f(curve.p1x)}, ${f(curve.p1y)}, ${f(curve.p2x)}, ${f(curve.p2y)})`;
}

/** True when either control point y is outside [0, 1] (overshoot/undershoot). */
export function hasOutOfRangeY(curve: Curve): boolean {
  return curve.p1y < 0 || curve.p1y > 1 || curve.p2y < 0 || curve.p2y > 1;
}

/** Round a value to 3 decimals for display and storage. */
export function round3(v: number): number {
  return Number(v.toFixed(3));
}