import { describe, it, expect, beforeEach } from 'vitest';
import { loadSettings, saveSettings, resetSettings } from '../src/engine/settings';
import { DEFAULT_SETTINGS } from '../src/types';

describe('settings persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loadSettings returns defaults when nothing stored', () => {
    const s = loadSettings();
    expect(s.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(s.format).toBe(DEFAULT_SETTINGS.format);
  });

  it('saveSettings then loadSettings round-trips', () => {
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', quality: 55 });
    const s = loadSettings();
    expect(s.theme).toBe('dark');
    expect(s.quality).toBe(55);
  });

  it('resetSettings returns fresh defaults', () => {
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark' });
    const s = resetSettings();
    expect(s.theme).toBe(DEFAULT_SETTINGS.theme);
  });

  it('loadSettings merges stored crop with defaults', () => {
    saveSettings({ ...DEFAULT_SETTINGS, crop: { x: 5, y: 6, w: 7, h: 8 } });
    const s = loadSettings();
    expect(s.crop).toEqual({ x: 5, y: 6, w: 7, h: 8 });
  });
});