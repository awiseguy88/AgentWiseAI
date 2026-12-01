// Settings persistence (localStorage).

import { Settings, DEFAULT_SETTINGS, STORAGE_KEY } from '../types';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    // Merge with defaults to handle version upgrades
    return { ...DEFAULT_SETTINGS, ...parsed, crop: { ...DEFAULT_SETTINGS.crop, ...parsed.crop } };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore quota exceeded
  }
}

export function resetSettings(): Settings {
  return { ...DEFAULT_SETTINGS };
}