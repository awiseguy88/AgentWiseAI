import {
  BLOCK_ELEMENTS,
  RAW_ELEMENTS,
  VOID_ELEMENTS,
  type FormatOptions,
  indentString,
  rawUnit,
} from '../types';
import { tokenize, parseAttrs } from './tokenize';

const BLOCK = BLOCK_ELEMENTS;
const RAW = RAW_ELEMENTS;
const VOID = VOID_ELEMENTS;

function attrHtml(entry: { name: string; value: string; quoted: boolean }): string {
  if (entry.value === '') return entry.name;
  return `${entry.name}="${entry.value}"`;
}

function renderOpenTag(
  name: string,
  attrs: string,
  depth: number,
  opts: FormatOptions,
): string {
  const entries = parseAttrs(attrs);
  const base = `<${name}`;
  const suffix = VOID.has(name) ? '' : '>';
  const attrBody = entries.map(attrHtml).join(' ');
  const oneLine = base + (attrBody ? ' ' + attrBody : '') + suffix;

  if (!opts.lineWrap || oneLine.length <= opts.maxLength || entries.length === 0) {
    return oneLine;
  }

  const unit = rawUnit(opts);
  const ai = indentString(opts, depth) + unit + unit;
  const lines: string[] = [base];
  for (const entry of entries) {
    lines.push(ai + attrHtml(entry));
  }
  lines.push(indentString(opts, depth) + suffix);
  return lines.join('\n');
}

function renderCloseTag(name: string): string {
  return `</${name}>`;
}

/**
 * Beautify HTML: re-indent nested elements, preserve raw-element content
 * (pre/textarea/script) verbatim, optionally wrap long attribute lists across
 * lines. Deterministic and dependency-free.
 */
export function beautify(html: string, opts: FormatOptions): {
  output: string;
  warnings: string[];
} {
  const tokens = tokenize(html);
  const out: string[] = [];
  let depth = 0;
  const stack: boolean[] = []; // true => this level increased depth
  let atLineStart = true;
  let pending: string | null = null;
  const warnings: string[] = [];

  const push = (s: string) => out.push(s);

  const flushPending = () => {
    if (pending === null) return;
    const lastChar = out.length > 0 ? out[out.length - 1].slice(-1) : '';
    if (atLineStart) {
      push(indentString(opts, depth));
    } else if (lastChar !== '>' && lastChar !== ' ') {
      push(' ');
    }
    push(pending);
    pending = null;
    atLineStart = false;
  };

  const newlineIndent = () => {
    if (!atLineStart) {
      push('\n');
      push(indentString(opts, depth));
      atLineStart = true;
    }
  };

  const emitOpenTag = (name: string, attrs: string) => {
    flushPending();
    const block = BLOCK.has(name);
    const voidTag = VOID.has(name);
    const raw = RAW.has(name);
    if (block || voidTag) {
      newlineIndent();
      push(renderOpenTag(name, attrs, depth, opts));
      atLineStart = false;
      if (!voidTag && !raw) {
        stack.push(true);
        depth++;
      } else {
        stack.push(false);
      }
    } else {
      // inline element: stays on the current line
      // Don't add a space before inline elements - they flow with surrounding text
      push(renderOpenTag(name, attrs, depth, opts));
      atLineStart = false;
      stack.push(false);
    }
  };

  const emitCloseTag = (name: string) => {
    flushPending();
    const entry = stack.pop();
    const contributed = entry === true;
    if (contributed && depth > 0) depth--;
    const block = BLOCK.has(name);
    const raw = RAW.has(name);
    const last = out.length > 0 ? out[out.length - 1] : '';
    // For block elements: add newline if last content was a child element's closing tag
    // For raw elements (pre/textarea/script): add newline if content was pushed
    if (block && last.startsWith('</')) {
      newlineIndent();
    } else if (raw && last && !last.startsWith(`<${name}`)) {
      // Raw element with content: put closing tag on new line
      newlineIndent();
    }
    push(renderCloseTag(name));
    atLineStart = false;
  };

  for (const tok of tokens) {
    if (tok.type === 'tag') {
      if (tok.isClosing) {
        emitCloseTag(tok.name);
      } else {
        emitOpenTag(tok.name, tok.attrs);
      }
    } else if (tok.type === 'text') {
      const rawText = tok.isRaw
        ? tok.value
        : tok.value.replace(/\s+/g, ' ').trim();
      if (!rawText) continue;
      flushPending();
      if (tok.isRaw) {
        // For raw content, add a newline if not at line start and content doesn't start with newline
        if (!atLineStart && !rawText.startsWith('\n')) {
          push('\n');
          atLineStart = true;
        }
        push(rawText);
        atLineStart = rawText.endsWith('\n');
      } else {
        pending = rawText;
      }
    } else if (tok.type === 'comment') {
      flushPending();
      newlineIndent();
      push(tok.raw);
      atLineStart = false;
    } else if (tok.type === 'doctype') {
      flushPending();
      newlineIndent();
      push(tok.raw);
      atLineStart = false;
    }
  }

  flushPending();
  let output = out.join('').replace(/^\n+/, '').replace(/\n+$/, '\n');
  if (output && !output.endsWith('\n')) output += '\n';
  return { output, warnings };
}

export function beautifyPreserve(html: string): string {
  return beautify(html, { indent: '2', lineWrap: false, maxLength: 80 }).output;
}
