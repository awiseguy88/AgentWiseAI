import { describe, it, expect } from 'vitest';
import { formatList, qualityVisible, extension } from '../src/engine/formats';

describe('formats engine', () => {
  it('quality slider visible only for lossy formats (JPEG/WebP)', () => {
    expect(qualityVisible('jpeg')).toBe(true);
    expect(qualityVisible('webp')).toBe(true);
    expect(qualityVisible('png')).toBe(false);
    expect(qualityVisible('original')).toBe(false);
  });

  it('extension maps formats correctly', () => {
    expect(extension('png')).toBe('png');
    expect(extension('jpeg')).toBe('jpg');
    expect(extension('webp')).toBe('webp');
    expect(extension('original')).toBe('png');
  });

  it('formatList reports WebP unsupported in jsdom (no canvas.toBlob)', () => {
    // jsdom canvas has no working toBlob; WebP must be gated off.
    const list = formatList();
    const webp = list.find((f) => f.value === 'webp')!;
    expect(webp.supported).toBe(false);
    expect(webp.tooltip).toBeDefined();
    // PNG and JPEG always supported
    expect(list.find((f) => f.value === 'png')!.supported).toBe(true);
    expect(list.find((f) => f.value === 'jpeg')!.supported).toBe(true);
    expect(list.find((f) => f.value === 'original')!.supported).toBe(true);
  });
});