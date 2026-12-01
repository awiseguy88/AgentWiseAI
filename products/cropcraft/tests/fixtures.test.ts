import { describe, it, expect } from 'vitest';
import { FIXTURES } from './fixtures';

describe('synthetic fixtures', () => {
  it('defines required fixtures with correct dimensions', () => {
    const byName = Object.fromEntries(FIXTURES.map((f) => [f.name, f]));
    expect(byName['sample-landscape.jpg']).toMatchObject({ width: 1200, height: 800, format: 'jpg', kind: 'landscape' });
    expect(byName['sample-portrait.png']).toMatchObject({ width: 800, height: 1200, format: 'png', kind: 'portrait' });
    expect(byName['sample-square.webp']).toMatchObject({ width: 500, height: 500, format: 'webp', kind: 'square' });
    expect(byName['notes.txt']).toMatchObject({ width: 0, height: 0, format: 'txt', kind: 'text' });
  });

  it('fixture generators are callable functions', () => {
    for (const f of FIXTURES) {
      expect(typeof f.generate).toBe('function');
    }
  });
});