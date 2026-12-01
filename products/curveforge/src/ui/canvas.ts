import type { Curve, Point } from '../types';
import { pointAt } from '../core/bezier';

const GRID_COLOR = '#e2e8f0';
const AXIS_COLOR = '#94a3b8';
const CURVE_COLOR = '#0f172a';
const HANDLE_COLOR = '#0f172a';
const HANDLE_ACTIVE = '#2563eb';
const HANDLE_RADIUS = 8;
const HANDLE_HOVER_PX = 14;
const CURVE_PX = 4;
const HOVER_DOT_COLOR = '#1e293b';
const PADDING_Y = 0.3;
const HIT_RADIUS_DATA = 0.08;
const HOVER_TOLERANCE_DATA = 0.03;
const SAMPLES = 512;

export interface CanvasHandlers {
  onCurveChange?: (p1x: number, p1y: number, p2x: number, p2y: number) => void;
  onHoverChange?: (point: Point | null) => void;
}

/**
 * Renders a cubic Bezier editor on a canvas. Coordinates are mapped between
 * a unit X square and an auto-fit Y range (unbounded Y supported) to canvas
 * pixels. All rendering is deterministic: fixed sampling, no random values.
 */
export class CurveCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private curve: Curve;
  private selected: 'p1' | 'p2' | null = null;
  private hoverPoint: Point | null = null;
  private handlers: CanvasHandlers = {};
  private boundDown = this.onPointerDown.bind(this);
  private boundMove = this.onPointerMove.bind(this);
  private boundUp = this.onPointerUp.bind(this);
  private boundLeave = this.onPointerLeave.bind(this);
  private dpr = window.devicePixelRatio || 1;
  private cssW = 0;
  private cssH = 0;
  private mx = 0; // horizontal margin (css px)
  private my = 0; // vertical margin (css px)
  private sx = 1; // css px per x unit
  private sy = 1; // css px per y unit (flipped)
  private minY = 0;

  constructor(canvas: HTMLCanvasElement, curve: Curve) {
    this.canvas = canvas;
    this.curve = curve;
    this.resize();
  }

  setCurve(curve: Curve): void {
    this.curve = curve;
    this.fit();
    this.draw();
  }

  setHandlers(handlers: CanvasHandlers): void {
    this.handlers = handlers;
  }

  select(handle: 'p1' | 'p2' | null): void {
    this.selected = handle;
    this.draw();
  }

  getSelected(): 'p1' | 'p2' | null {
    return this.selected;
  }

  setSize(width: number, height: number): void {
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.resize();
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * this.dpr));
    const h = Math.max(1, Math.round(rect.height * this.dpr));
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) this.ctx.scale(this.dpr, this.dpr);
    this.cssW = rect.width;
    this.cssH = rect.height;
    this.fit();
    this.draw();
  }

  private fit(): void {
    const ys = [0, 1, this.curve.p1y, this.curve.p2y];
    this.minY = Math.min(...ys) - PADDING_Y;
    const maxY = Math.max(...ys) + PADDING_Y;
    const rangeY = maxY - this.minY || 1;
    this.mx = this.cssW * 0.06;
    this.my = this.cssH * 0.06;
    this.sx = (this.cssW - 2 * this.mx) / 1;
    this.sy = (this.cssH - 2 * this.my) / rangeY;
  }

  private dataToPx(p: Point): { x: number; y: number } {
    return {
      x: this.mx + p.x * this.sx,
      y: this.cssH - this.my - (p.y - this.minY) * this.sy,
    };
  }

  private pxToData(px: number, py: number): Point {
    const x = (px - this.mx) / this.sx;
    const y = this.minY + (this.cssH - this.my - py) / this.sy;
    return { x, y };
  }

  draw(): void {
    if (!this.ctx) return;
    const { ctx } = this;
    const P1 = this.dataToPx({ x: this.curve.p1x, y: this.curve.p1y });
    const P2 = this.dataToPx({ x: this.curve.p2x, y: this.curve.p2y });
    const O = this.dataToPx({ x: 0, y: 0 });

    ctx.clearRect(0, 0, this.cssW, this.cssH);

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    // Vertical grid lines at x = 0, 0.25, ..., 1
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gi = 0; gi <= 4; gi += 1) {
      const p = this.dataToPx({ x: gi / 4, y: 0 });
      ctx.moveTo(Math.round(p.x) + 0.5, this.my);
      ctx.lineTo(Math.round(p.x) + 0.5, this.cssH - this.my);
    }
    // Horizontal grid lines across the fitted Y range
    const maxY = Math.max(1, this.curve.p1y, this.curve.p2y) + PADDING_Y;
    const step = (maxY - this.minY) / 8;
    for (let gi = 0; gi <= 8; gi += 1) {
      const gy = this.minY + gi * step;
      const p = this.dataToPx({ x: 0, y: gy });
      ctx.moveTo(Math.round(this.mx) + 0.5, Math.round(p.y) + 0.5);
      ctx.lineTo(Math.round(this.cssW - this.mx) + 0.5, Math.round(p.y) + 0.5);
    }
    ctx.stroke();

    // Axes
    ctx.strokeStyle = AXIS_COLOR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.round(O.x) + 0.5, this.my);
    ctx.lineTo(Math.round(O.x) + 0.5, this.cssH - this.my);
    ctx.moveTo(Math.round(this.mx) + 0.5, Math.round(O.y) + 0.5);
    ctx.lineTo(Math.round(this.cssW - this.mx) + 0.5, Math.round(O.y) + 0.5);
    ctx.stroke();

    // Curve path
    const pts: Point[] = [];
    for (let i = 0; i <= 256; i += 1) {
      pts.push(pointAt(this.curve, i / 256));
    }
    ctx.strokeStyle = CURVE_COLOR;
    ctx.lineWidth = CURVE_PX;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => {
      const pp = this.dataToPx(p);
      if (i === 0) ctx.moveTo(pp.x, pp.y);
      else ctx.lineTo(pp.x, pp.y);
    });
    ctx.stroke();

    // Control handles
    const r = HANDLE_RADIUS;
    const p1Active = this.selected === 'p1';
    const p2Active = this.selected === 'p2';
    ctx.fillStyle = p1Active ? HANDLE_ACTIVE : HANDLE_COLOR;
    ctx.beginPath();
    ctx.arc(P1.x, P1.y, p1Active ? r + 2 : r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p2Active ? HANDLE_ACTIVE : HANDLE_COLOR;
    ctx.beginPath();
    ctx.arc(P2.x, P2.y, p2Active ? r + 2 : r, 0, Math.PI * 2);
    ctx.fill();

    // Hover point on curve
    if (this.hoverPoint) {
      const hp = this.dataToPx(this.hoverPoint);
      ctx.fillStyle = HOVER_DOT_COLOR;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pointer interaction

  private onPointerDown(evt: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const px = evt.clientX - rect.left;
    const py = evt.clientY - rect.top;
    const data = this.pxToData(px, py);
    const d1 = Math.hypot(data.x - this.curve.p1x, data.y - this.curve.p1y);
    const d2 = Math.hypot(data.x - this.curve.p2x, data.y - this.curve.p2y);
    this.selected = Math.min(d1, d2) < HIT_RADIUS_DATA ? (d1 <= d2 ? 'p1' : 'p2') : null;
    this.draw();
    this.canvas.setPointerCapture(evt.pointerId);
    this.handlers.onCurveChange?.(
      this.curve.p1x, this.curve.p1y, this.curve.p2x, this.curve.p2y,
    );
  }

  private onPointerMove(evt: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const px = evt.clientX - rect.left;
    const py = evt.clientY - rect.top;
    const data = this.pxToData(px, py);

    if (this.selected) {
      if (this.selected === 'p1') {
        this.curve.p1x = Math.min(1, Math.max(0, data.x));
        this.curve.p1y = data.y;
      } else {
        this.curve.p2x = Math.min(1, Math.max(0, data.x));
        this.curve.p2y = data.y;
      }
      this.draw();
      this.handlers.onCurveChange?.(
        this.curve.p1x, this.curve.p1y, this.curve.p2x, this.curve.p2y,
      );
      return;
    }

    const P1 = this.dataToPx({ x: this.curve.p1x, y: this.curve.p1y });
    const P2 = this.dataToPx({ x: this.curve.p2x, y: this.curve.p2y });
    const d1 = Math.hypot(px - P1.x, py - P1.y);
    const d2 = Math.hypot(px - P2.x, py - P2.y);
    const r = HANDLE_HOVER_PX;
    if (d1 < r || d2 < r) {
      if (this.hoverPoint) {
        this.hoverPoint = null;
        this.draw();
        this.handlers.onHoverChange?.(null);
      }
      return;
    }
    const nearest = nearestSampleCurve(this.curve, data);
    if (nearest.distance < HOVER_TOLERANCE_DATA) {
      if (
        !this.hoverPoint ||
        nearest.point.x !== this.hoverPoint.x ||
        nearest.point.y !== this.hoverPoint.y
      ) {
        this.hoverPoint = nearest.point;
        this.draw();
        this.handlers.onHoverChange?.(nearest.point);
      }
    } else if (this.hoverPoint) {
      this.hoverPoint = null;
      this.draw();
      this.handlers.onHoverChange?.(null);
    }
  }

  private onPointerUp(): void {
    try { this.canvas.releasePointerCapture(0); } catch {}
    this.draw();
  }

  private onPointerLeave(): void {
    if (this.hoverPoint) {
      this.hoverPoint = null;
      this.draw();
      this.handlers.onHoverChange?.(null);
    }
  }

  attach(): void {
    this.canvas.addEventListener('pointerdown', this.boundDown);
    this.canvas.addEventListener('pointermove', this.boundMove);
    this.canvas.addEventListener('pointerleave', this.boundLeave);
    window.addEventListener('pointerup', this.boundUp);
  }

  detach(): void {
    this.canvas.removeEventListener('pointerdown', this.boundDown);
    this.canvas.removeEventListener('pointermove', this.boundMove);
    this.canvas.removeEventListener('pointerleave', this.boundLeave);
    window.removeEventListener('pointerup', this.boundUp);
  }
}

function nearestSampleCurve(curve: Curve, target: Point): { point: Point; distance: number } {
  let best = pointAt(curve, 0);
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= SAMPLES; i += 1) {
    const p = pointAt(curve, i / SAMPLES);
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { point: best, distance: bestDist };
}
