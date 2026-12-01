export interface Curve {
  /** Control point 1 x in [0, 1]. */
  p1x: number;
  /** Control point 1 y (unbounded). */
  p1y: number;
  /** Control point 2 x in [0, 1]. */
  p2x: number;
  /** Control point 2 y (unbounded). */
  p2y: number;
}

export interface LibraryCurve extends Curve {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export type HandleId = 'p1' | 'p2';

export interface Point {
  x: number;
  y: number;
}