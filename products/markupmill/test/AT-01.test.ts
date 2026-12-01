import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';

// AT-01: `<div><p>Hello</p></div>` → Beautify (2-space) → properly indented output
describe('AT-01: beautify nested block elements', () => {
  it('indents nested elements correctly', () => {
    const input = '<div><p>Hello</p></div>';
    const { output } = beautify(input, { indent: '2', lineWrap: false, maxLength: 80 });
    expect(output).toBe('<div>\n  <p>Hello</p>\n</div>\n');
  });
});