// Programmatic synthetic fixtures (deterministic; no external assets).

export interface Fixture {
  name: string;
  width: number;
  height: number;
  format: 'png' | 'jpg' | 'webp' | 'txt';
  kind: 'landscape' | 'portrait' | 'square' | 'text';
  generate(): Uint8Array;
}

// Deterministic gradient bytes (used only as data descriptors in tests).
function gradientBytes(w: number, h: number, seed: number): Uint8Array {
  const out = new Uint8Array(4);
  out[0] = w & 0xff;
  out[1] = h & 0xff;
  out[2] = seed & 0xff;
  out[3] = 0x1f;
  return out;
}

export const FIXTURES: Fixture[] = [
  {
    name: 'sample-landscape.jpg',
    width: 1200,
    height: 800,
    format: 'jpg',
    kind: 'landscape',
    generate: () => gradientBytes(1200, 800, 11),
  },
  {
    name: 'sample-portrait.png',
    width: 800,
    height: 1200,
    format: 'png',
    kind: 'portrait',
    generate: () => gradientBytes(800, 1200, 22),
  },
  {
    name: 'sample-square.webp',
    width: 500,
    height: 500,
    format: 'webp',
    kind: 'square',
    generate: () => gradientBytes(500, 500, 33),
  },
  {
    name: 'notes.txt',
    width: 0,
    height: 0,
    format: 'txt',
    kind: 'text',
    generate: () => new TextEncoder().encode('not an image'),
  },
];

export function getFixture(name: string): Fixture | undefined {
  return FIXTURES.find((f) => f.name === name);
}