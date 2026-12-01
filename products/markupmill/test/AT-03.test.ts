import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';

// AT-03: Long attribute list >80 chars + wrap enabled → attributes split across lines
describe('AT-03: beautify line-wraps long attribute lists', () => {
  it('splits attributes when line-wrap enabled and maxLength exceeded', () => {
    const input = '<div class="a" id="b" data-value="c" style="color:red"></div>';
    const { output } = beautify(input, { indent: '2', lineWrap: true, maxLength: 40 });
    // Should have multiple lines for attributes
    expect(output).toContain('\n');
    expect(output).toContain('class="a"');
    expect(output).toContain('id="b"');
  });
});