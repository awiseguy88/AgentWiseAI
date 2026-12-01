import type { Curve, LibraryCurve } from '../types';

/** Library entry model */
export interface CurveLibrary {
  /** Map of curve id -> curve data */
  curves: Record<string, LibraryCurve>;
  /** Next available id for new curves */
  nextId: number;
  /** Current default curve id */
  defaultId: string;
}

/** Load library from localStorage or return default */
export function loadLibrary(): CurveLibrary {
  try {
    const raw = localStorage.getItem('curveforge-library-v1');
    if (raw) {
      const data = JSON.parse(raw);
      return {
        curves: data.curves,
        nextId: data.nextId,
        defaultId: data.defaultId,
      };
    }
  } catch (e) {
    console.warn('Failed to load CurveForge library', e);
  }
  return {
    curves: {},
    nextId: 1,
    defaultId: 'default',
  };
}

/** Save library to localStorage */
export function saveLibrary(lib: CurveLibrary): void {
  try {
    const data = {
      curves: lib.curves,
      nextId: lib.nextId,
      defaultId: lib.defaultId,
    };
    localStorage.setItem('curveforge-library-v1', JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save CurveForge library', e);
  }
}

/** Add a new curve, returns its id */
export function addCurve(lib: CurveLibrary, curve: Curve): string {
  const id = `${lib.nextId++}`;
  const entry: LibraryCurve = {
    id,
    name: 'Untitled',
    p1x: curve.p1x,
    p1y: curve.p1y,
    p2x: curve.p2x,
    p2y: curve.p2y,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  lib.curves[id] = entry;
  // update default if this is first curve
  if (Object.keys(lib.curves).length === 1) {
    lib.defaultId = id;
  }
  lib.defaultId = id; // always set to newest for consistency
  saveLibrary(lib);
  return id;
}

/** Rename a curve */
export function renameCurve(lib: CurveLibrary, id: string, newName: string): void {
  const cur = lib.curves[id];
  if (cur) {
    cur.name = newName;
    cur.updatedAt = Date.now();
    saveLibrary(lib);
  }
}

/** Delete a curve */
export function deleteCurve(lib: CurveLibrary, id: string): void {
  delete lib.curves[id];
  saveLibrary(lib);
}

/** Load a curve by id */
export function getCurve(lib: CurveLibrary, id: string): Curve | undefined {
  return lib.curves[id];
}

/** Set the default curve */
export function setDefaultCurve(lib: CurveLibrary, id: string): void {
  if (id in lib.curves) {
    lib.defaultId = id;
    saveLibrary(lib);
  }
}

/** Get the current default curve */
export function getDefaultCurve(lib: CurveLibrary): Curve | undefined {
  return getCurve(lib, lib.defaultId);
}

/** Export the current library state for tests */
export function getLibraryState(lib: CurveLibrary): CurveLibrary {
  return {
    curves: { ...lib.curves },
    nextId: lib.nextId,
    defaultId: lib.defaultId,
  };
}