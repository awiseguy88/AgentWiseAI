import type { Settings } from '../types';

const STORAGE_KEY = 'xpath-studio:v1';

export const loadSettings = (): Settings | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const s = parsed as Settings;
    const theme: 'light' | 'dark' = s.theme === 'dark' ? 'dark' : 'light';
    return {
      xml: typeof s.xml === 'string' ? s.xml : '',
      query: typeof s.query === 'string' ? s.query : '',
      prettyPrint: Boolean(s.prettyPrint),
      theme,
    };
  } catch {
    return null;
  }
};

export const saveSettings = (settings: Settings): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage may be unavailable in some environments; ignore silently.
  }
};

export { STORAGE_KEY };