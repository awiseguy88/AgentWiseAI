import { VOID_ELEMENTS, type MinifyOptions } from '../types';
import { tokenize, parseAttrs } from './tokenize';

const VOID = VOID_ELEMENTS;

/** Check if an attribute value can be safely unquoted. */
function canUnquote(v: string): boolean {
  if (v === '') return true; // boolean attr
  return /^[A-Za-z0-9:._-]+$/.test(v);
}

function renderMinifiedTag(
  name: string,
  attrs: string,
  isClosing: boolean,
  isVoid: boolean,
  isSelfClosing: boolean,
  opts: MinifyOptions,
): string {
  if (isClosing) return `</${name}>`;

  const entries = parseAttrs(attrs);
  const parts: string[] = [];
  for (const e of entries) {
    if (opts.shortenQuotes && canUnquote(e.value)) {
      parts.push(e.value === '' ? e.name : `${e.name}=${e.value}`);
    } else {
      parts.push(`${e.name}="${e.value}"`);
    }
  }
  const attrStr = parts.length ? ' ' + parts.join(' ') : '';

  if (isVoid) {
    // void elements: no closing slash when trimVoidSlashes
    const slash = opts.trimVoidSlashes ? '' : ' /';
    return `<${name}${attrStr}${slash}>`;
  }
  // non-void self-closing (e.g. <div />) keep />
  const slash = isSelfClosing ? ' /' : '';
  return `<${name}${attrStr}${slash}>`;
}

/**
 * Minify HTML: remove comments, collapse whitespace outside raw elements,
 * optionally shorten attribute quotes and trim void-element slashes.
 */
export function minify(html: string, opts: MinifyOptions): {
  output: string;
  warnings: string[];
} {
  const tokens = tokenize(html);
  const out: string[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'tag') {
      if (opts.removeComments && tok.raw.startsWith('<!--')) continue; // not possible due to type, but safe
      const isVoid = VOID.has(tok.name);
      const rendered = renderMinifiedTag(
        tok.name,
        tok.attrs,
        tok.isClosing,
        isVoid,
        tok.isSelfClosing,
        opts,
      );
      out.push(rendered);
    } else if (tok.type === 'text') {
      if (tok.isRaw) {
        out.push(tok.value);
      } else if (opts.collapseWhitespace) {
        const s = tok.value.replace(/\s+/g, ' ').trim();
        if (s !== '') out.push(s);
      } else {
        out.push(tok.value);
      }
    } else if (tok.type === 'comment') {
      if (!opts.removeComments) out.push(tok.raw);
    } else if (tok.type === 'doctype') {
      out.push(tok.raw);
    }
  }

  return { output: out.join(''), warnings };
}