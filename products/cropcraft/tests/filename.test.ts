import { describe, it, expect } from 'vitest';
import { buildFilename } from '../src/engine/filename';

describe('filename engine', () => {
  it('original pattern uses source name', () => {
    expect(buildFilename('png', 'original', 'cropcraft', 'landscape', 400, 300)).toBe('landscape.png');
    expect(buildFilename('jpg', 'original', 'cropcraft', 'portrait', 600, 400)).toBe('portrait.jpg');
  });

  it('crop pattern embeds dimensions', () => {
    expect(buildFilename('png', 'crop', 'cropcraft', 'ignored', 400, 300)).toBe('cropcraft_400x300.png');
  });

  it('sequential pattern pads index to 3 digits', () => {
    expect(buildFilename('webp', 'sequential', 'cropcraft', 'ignored', 400, 300, 1)).toBe('cropcraft_001.webp');
    expect(buildFilename('png', 'sequential', 'cropcraft', 'ignored', 400, 300, 42)).toBe('cropcraft_042.png');
    expect(buildFilename('png', 'sequential', 'cropcraft', 'ignored', 400, 300, 123)).toBe('cropcraft_123.png');
  });

  it('custom pattern uses custom base name', () => {
    expect(buildFilename('png', 'custom', 'myCrop', 'ignored', 400, 300)).toBe('myCrop.png');
    expect(buildFilename('jpg', 'custom', '', 'ignored', 400, 300)).toBe('cropcraft.jpg');
  });
});