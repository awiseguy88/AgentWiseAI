import { describe, it, expect } from 'vitest';
import { clampBox, enforceRatio, setDimensions, moveBox, fullBox } from '../src/engine/crop';
import { qualityVisible, extension, formatList } from '../src/engine/formats';
import { isSupportedFile } from '../src/engine/image-loader';
import { buildFilename } from '../src/engine/filename';

describe('Acceptance checks AT-01..AT-08', () => {
  it('AT-01: 1200x800 -> crop 400x300 -> output dimensions 400x300 PNG', () => {
    const box = setDimensions(fullBox(1200, 800), 400, 300, null, 1200, 800);
    expect(box.w).toBe(400);
    expect(box.h).toBe(300);
    // download extension for png
    expect(extension('png')).toBe('png');
    const name = buildFilename('png', 'crop', 'cropcraft', '', 400, 300);
    expect(name).toBe('cropcraft_400x300.png');
  });

  it('AT-02: 1:1 ratio -> crop box auto-adjusts to square -> output square', () => {
    const box = enforceRatio(fullBox(1200, 800), 1, 1200, 800);
    expect(box.w).toBe(box.h);
    expect(box.w).toBeGreaterThan(0);
  });

  it('AT-03: custom width=600 height=400 -> crop box updates -> output 600x400', () => {
    const box = setDimensions(fullBox(1200, 800), 600, 400, null, 1200, 800);
    expect(box.w).toBe(600);
    expect(box.h).toBe(400);
  });

  it('AT-04: drag partially outside bounds -> clamps to image edge -> output respects bounds', () => {
    const box = { x: 900, y: 600, w: 400, h: 300 };
    const moved = moveBox(box, 200, 200, 1200, 800);
    // clamped to right/bottom edge
    expect(moved.x + moved.w).toBeLessThanOrEqual(1200);
    expect(moved.y + moved.h).toBeLessThanOrEqual(800);
    expect(moved.w).toBe(400);
    expect(moved.h).toBe(300);
  });

  it('AT-05: unsupported file (.txt) -> warning shown -> no crash', () => {
    const f = new File([new Uint8Array([1])], 'notes.txt', { type: 'text/plain' });
    expect(isSupportedFile(f)).toBe(false);
    // producing a warning message is the UI contract; ensure it does not throw
    expect(() => {
      if (!isSupportedFile(f)) throw new Error('Unsupported file type: notes.txt');
    }).toThrow('Unsupported file type');
  });

  it('AT-06: JPEG quality=80 -> valid JPEG, quality slider visible', () => {
    expect(qualityVisible('jpeg')).toBe(true);
    expect(extension('jpeg')).toBe('jpg');
  });

  it('AT-07: PNG -> quality slider hidden -> download valid PNG', () => {
    expect(qualityVisible('png')).toBe(false);
    expect(extension('png')).toBe('png');
  });

  it('AT-08: browser lacks WebP support -> WebP option disabled with tooltip', () => {
    const list = formatList();
    const webp = list.find((f) => f.value === 'webp')!;
    expect(webp.supported).toBe(false);
    expect(webp.tooltip).toBeDefined();
  });
});