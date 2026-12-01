import { describe, it, expect } from 'vitest';
import { isSupportedFile } from '../src/engine/image-loader';

describe('image loader support detection', () => {
  it('supports jpg/png/webp/avif/bmp/gif by MIME', () => {
    const cases: [string, boolean][] = [
      ['photo.jpg', true],
      ['photo.jpeg', true],
      ['photo.png', true],
      ['photo.webp', true],
      ['photo.avif', true],
      ['photo.bmp', true],
      ['photo.gif', true],
    ];
    for (const [name, expected] of cases) {
      const f = new File([new Uint8Array([1, 2, 3])], name, { type: '' });
      expect(isSupportedFile(f)).toBe(expected);
    }
  });

  it('rejects txt and unknown extensions', () => {
    const f = new File([new Uint8Array([1])], 'notes.txt', { type: 'text/plain' });
    expect(isSupportedFile(f)).toBe(false);
    const g = new File([new Uint8Array([1])], 'archive.zip', { type: 'application/zip' });
    expect(isSupportedFile(g)).toBe(false);
  });

  it('supports image/* MIME without known extension', () => {
    const f = new File([new Uint8Array([1])], 'image', { type: 'image/png' });
    expect(isSupportedFile(f)).toBe(true);
  });
});