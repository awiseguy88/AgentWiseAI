import { describe, it, expect } from 'vitest';
import { clampBox, enforceRatio, moveBox, resizeByHandle, setDimensions, parseRatio, fullBox } from '../src/engine/crop';

describe('crop engine', () => {
  const imgW = 1200;
  const imgH = 800;

  it('fullBox returns full image dimensions', () => {
    const box = fullBox(imgW, imgH);
    expect(box).toEqual({ x: 0, y: 0, w: imgW, h: imgH });
  });

  it('clampBox keeps box inside image with minimum size', () => {
    expect(clampBox({ x: -10, y: -10, w: 100, h: 100 }, imgW, imgH)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
    expect(clampBox({ x: 1150, y: 750, w: 100, h: 100 }, imgW, imgH)).toEqual({ x: 1100, y: 700, w: 100, h: 100 });
    // minimum 10px
    expect(clampBox({ x: 0, y: 0, w: 5, h: 5 }, imgW, imgH)).toEqual({ x: 0, y: 0, w: 10, h: 10 });
  });

  it('enforceRatio (Free) = no change', () => {
    const box = { x: 100, y: 100, w: 400, h: 300 };
    expect(enforceRatio(box, null, imgW, imgH)).toEqual(box);
  });

  it('enforceRatio 1:1 makes box square (centered)', () => {
    // 400x300 -> becomes 300x300 centered
    const box = { x: 100, y: 100, w: 400, h: 300 };
    const res = enforceRatio(box, 1, imgW, imgH);
    expect(res.w).toBe(res.h);
    // center should be preserved
    expect(res.x + res.w / 2).toBeCloseTo(box.x + box.w / 2);
    expect(res.y + res.h / 2).toBeCloseTo(box.y + box.h / 2);
  });

  it('enforceRatio 16:9 on 1200x800 full image', () => {
    const box = fullBox(imgW, imgH);
    const res = enforceRatio(box, 16 / 9, imgW, imgH);
    expect(res.w / res.h).toBeCloseTo(16 / 9, 5);
    expect(res.x).toBe(0);
    expect(res.w).toBe(1200);
    expect(res.h).toBeCloseTo(675, 1);
    expect(res.y).toBeCloseTo(62.5, 1);
  });

  it('moveBox clamps to image bounds', () => {
    const box = { x: 0, y: 0, w: 400, h: 300 };
    expect(moveBox(box, 100, 50, imgW, imgH)).toEqual({ x: 100, y: 50, w: 400, h: 300 });
    // drag left beyond 0
    expect(moveBox({ x: 10, y: 10, w: 400, h: 300 }, -100, -100, imgW, imgH)).toEqual({ x: 0, y: 0, w: 400, h: 300 });
    // drag right beyond edge
    expect(moveBox({ x: 800, y: 500, w: 400, h: 300 }, 100, 0, imgW, imgH)).toEqual({ x: 800, y: 500, w: 400, h: 300 });
  });

  it('resizeByHandle with se handle expands box', () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    const res = resizeByHandle(box, 'se', 350, 350, null, imgW, imgH);
    expect(res.w).toBe(250);
    expect(res.h).toBe(250);
    expect(res.x).toBe(100);
    expect(res.y).toBe(100);
  });

  it('resizeByHandle nw moves top-left corner', () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    const res = resizeByHandle(box, 'nw', 50, 50, null, imgW, imgH);
    expect(res.x).toBe(50);
    expect(res.y).toBe(50);
    expect(res.w).toBe(250);
    expect(res.h).toBe(250);
  });

  it('resizeByHandle respects ratio when set', () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    const res = resizeByHandle(box, 'se', 400, 400, 1, imgW, imgH);
    expect(res.w).toBe(res.h);
  });

  it('setDimensions updates width/height with clamp', () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    expect(setDimensions(box, 600, 400, null, imgW, imgH)).toEqual({ x: 100, y: 100, w: 600, h: 400 });
    // clamp to max
    expect(setDimensions(box, 2000, 2000, null, imgW, imgH)).toEqual({ x: 0, y: 0, w: 1200, h: 800 });
  });

  it('setDimensions with ratio enforces ratio', () => {
    const box = { x: 100, y: 100, w: 200, h: 200 };
    // 600x400 with 1:1 -> becomes 400x400 centered
    const res = setDimensions(box, 600, 400, 1, imgW, imgH);
    expect(res.w).toBe(res.h);
  });

  it('parseRatio returns ratio for valid inputs', () => {
    expect(parseRatio('4:3')).toBeCloseTo(4 / 3);
    expect(parseRatio('16 / 9')).toBeCloseTo(16 / 9);
    expect(parseRatio('  3:2  ')).toBeCloseTo(3 / 2);
    expect(parseRatio('1:1')).toBe(1);
    expect(parseRatio('invalid')).toBeNull();
    expect(parseRatio('4:0')).toBeNull();
    expect(parseRatio('')).toBeNull();
  });
});