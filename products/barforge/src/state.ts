/**
 * BarForge — application state & localStorage persistence.
 */

import type { RenderOptions, SymbologyId } from './types';
import { DEFAULT_RENDER_OPTIONS } from './types';

const STORAGE_KEY = 'barforge-settings';

export interface AppState {
  value: string;
  symbology: SymbologyId;
  msiMode: 'none' | 'mod10' | 'mod11';
  options: RenderOptions;
  batchMode: 'single' | 'csv' | 'json' | 'sequence';
  csvText: string;
  csvColumn: string;
  jsonText: string;
  jsonField: string;
  sequenceConfig: {
    prefix: string;
    start: number;
    end: number;
    increment: number;
    pad: number;
    suffix: string;
  };
}

export const DEFAULT_STATE: AppState = {
  value: '',
  symbology: 'code128',
  msiMode: 'none',
  options: { ...DEFAULT_RENDER_OPTIONS },
  batchMode: 'single',
  csvText: '',
  csvColumn: 'value',
  jsonText: '',
  jsonField: 'value',
  sequenceConfig: {
    prefix: 'SKU-',
    start: 1,
    end: 5,
    increment: 1,
    pad: 3,
    suffix: '',
  },
};

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_STATE, ...parsed, options: { ...DEFAULT_RENDER_OPTIONS, ...parsed.options } };
    }
  } catch {}
  return { ...DEFAULT_STATE };
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}