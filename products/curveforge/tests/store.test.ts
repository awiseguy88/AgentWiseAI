import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  loadLibrary,
  addCurve,
  renameCurve,
  deleteCurve,
  getCurve,
  setDefaultCurve,
  getDefaultCurve,
} from '../src/core/store';
import type { Curve, LibraryCurve } from '../src/types';

const CURVE: Curve = { p1x: 0.25, p1y: 0.1, p2x: 0.25, p2y: 1 };

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  localStorage.clear();
});

describe('curve library store', () => {
  it('starts empty', () => {
    const lib = loadLibrary();
    expect(Object.keys(lib.curves)).toEqual([]);
    expect(lib.defaultId).toBe('default');
  });

  it('adds a curve and makes it default', () => {
    const lib = loadLibrary();
    const id = addCurve(lib, CURVE);
    expect(typeof id).toBe('string');
    const entry = getCurve(lib, id);
    expect(entry?.p1x).toBe(CURVE.p1x);
    expect(entry?.p1y).toBe(CURVE.p1y);
    expect(entry?.p2x).toBe(CURVE.p2x);
    expect(entry?.p2y).toBe(CURVE.p2y);
    expect((entry as LibraryCurve).name).toBeDefined();
    expect(lib.defaultId).toBe(id);
    const def = getDefaultCurve(lib);
    expect(def?.p1x).toBe(CURVE.p1x);
    expect(def?.p1y).toBe(CURVE.p1y);
  });

  it('renames a curve', () => {
    const lib = loadLibrary();
    const id = addCurve(lib, CURVE);
    renameCurve(lib, id, 'My Ease');
    expect((getCurve(lib, id) as LibraryCurve).name).toBe('My Ease');
  });

  it('deletes a curve', () => {
    const lib = loadLibrary();
    const id = addCurve(lib, CURVE);
    deleteCurve(lib, id);
    expect(getCurve(lib, id)).toBeUndefined();
  });

  it('persists to and loads from localStorage', () => {
    const lib = loadLibrary();
    addCurve(lib, CURVE);
    const id = lib.defaultId;
    renameCurve(lib, id, 'Persisted');

    const loaded = loadLibrary();
    const entry = getCurve(loaded, id);
    expect(entry).toBeDefined();
    expect((entry as LibraryCurve).name).toBe('Persisted');
    expect(entry?.p1y).toBe(0.1);
    expect(loaded.defaultId).toBe(id);
  });

  it('ignores corrupt localStorage gracefully', () => {
    localStorage.setItem('curveforge-library-v1', '{not json');
    const lib = loadLibrary();
    expect(Object.keys(lib.curves)).toEqual([]);
  });

  it('setDefaultCurve switches the default', () => {
    const lib = loadLibrary();
    const id1 = addCurve(lib, { ...CURVE, p1x: 0.1 });
    const id2 = addCurve(lib, { ...CURVE, p1x: 0.9 });
    expect(lib.defaultId).toBe(id2);
    setDefaultCurve(lib, id1);
    expect(getDefaultCurve(lib)?.p1x).toBe(0.1);
  });
});