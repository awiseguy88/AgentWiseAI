import { describe, it, expect } from 'vitest';
import { encodeHash, decodeHash } from '../src/engine/share';
import { Settings, DEFAULT_SETTINGS } from '../src/types';

describe('share hash engine', () => {
  it('encode/decode round-trips crop settings', () => {
    const s: Settings = {
      ...DEFAULT_SETTINGS,
      ratio: 1,
      format: 'jpeg',
      quality: 80,
      crop: { x: 100, y: 50, w: 400, h: 300 },
    };
    const hash = encodeHash(s);
    expect(hash.startsWith('#crop/')).toBe(true);
    const back = decodeHash(hash);
    expect(back).not.toBeNull();
    expect(back!.crop).toEqual({ x: 100, y: 50, w: 400, h: 300 });
    expect(back!.ratio).toBe(1);
    expect(back!.format).toBe('jpeg');
    expect(back!.quality).toBe(80);
  });

  it('decodeHash returns null for non-crop hashes', () => {
    expect(decodeHash('#something/else')).toBeNull();
    expect(decodeHash('')).toBeNull();
  });

  it('encodeHash with free ratio and original format', () => {
    const s: Settings = {
      ...DEFAULT_SETTINGS,
      ratio: null,
      format: 'original',
      quality: 80,
      crop: { x: 0, y: 0, w: 1200, h: 800 },
    };
    const hash = encodeHash(s);
    const back = decodeHash(hash);
    expect(back!.ratio).toBeNull();
    expect(back!.format).toBe('original');
  });

  it('share hash contains no image data (only numeric/enum fields)', () => {
    const hash = encodeHash({ ...DEFAULT_SETTINGS, crop: { x: 1, y: 2, w: 3, h: 4 } });
    // no base64-like payloads; only crop settings
    expect(hash).not.toContain('data:');
    expect(hash).not.toContain('base64');
  });
});