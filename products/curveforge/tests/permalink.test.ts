import { describe, it, expect } from 'vitest';
import { encodePermalink, decodePermalink } from '../src/core/permalink';
import type { Curve } from '../src/types';

describe('permalink', () => {
  it('round-trips a curve', () => {
    const c: Curve = { p1x: 0.25, p1y: 0.1, p2x: 0.25, p2y: 1 };
    const url = encodePermalink(c);
    expect(url).toBe('?curve=0.25,0.1,0.25,1');
    const loaded = decodePermalink(url);
    expect(loaded).not.toBeNull();
    expect(loaded?.p1x).toBe(0.25);
    expect(loaded?.p1y).toBe(0.1);
    expect(loaded?.p2x).toBe(0.25);
    expect(loaded?.p2y).toBe(1);
  });

  it('clamps X to [0,1] on load, keeps Y unbounded', () => {
    const loaded = decodePermalink('?curve=-1,2.5,1.5,-3');
    expect(loaded?.p1x).toBe(0);
    expect(loaded?.p2x).toBe(1);
    expect(loaded?.p1y).toBe(2.5);
    expect(loaded?.p2y).toBe(-3);
  });

  it('returns null for malformed input', () => {
    expect(decodePermalink('')).toBeNull();
    expect(decodePermalink('?curve=0.25,0.1')).toBeNull();
    expect(decodePermalink('?curve=a,b,c,d')).toBeNull();
    expect(decodePermalink('?curve=0.25,0.1,0.25,1,extra')).toBeNull();
  });

  it('parses from a full query string', () => {
    const loaded = decodePermalink('/path?curve=0.34,1.56,0.64,1&foo=bar');
    expect(loaded?.p2y).toBe(1);
    expect(loaded?.p1y).toBe(1.56);
  });
});