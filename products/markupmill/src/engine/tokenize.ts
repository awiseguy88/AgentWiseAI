import { VOID_ELEMENTS, RAW_ELEMENTS } from '../types';

export type TagToken = {
  type: 'tag';
  name: string;                 // lowercased element name
  isClosing: boolean;
  isVoid: boolean;
  isSelfClosing: boolean;       // ends with "/>" (non-void)
  isRaw: boolean;               // pre/textarea/script opening tag
  attrs: string;                // raw attribute substring (between name and >)
  raw: string;                  // original tag text
};

export type TextToken = {
  type: 'text';
  value: string;
  isRaw: boolean;               // true when inside pre/textarea/script
};

export type CommentToken = { type: 'comment'; raw: string };

export type DoctypeToken = { type: 'doctype'; raw: string };

export type Token = TagToken | TextToken | CommentToken | DoctypeToken;

const VOID_SET = VOID_ELEMENTS;
const RAW_SET = RAW_ELEMENTS;

/** Match an attribute inside a tag: name, optional quoted/unquoted value. */
const ATTR_RE = /([\w:-]+)(?:\s*=\s*("(?:[^"]*)"|'(?:[^']*)'|([^\s>'"`]+)))?/g;

/** Parse the attribute portion of a tag into {name, value, quoted} entries. */
export function parseAttrs(attrs: string): Array<{ name: string; value: string; quoted: boolean }> {
  const out: Array<{ name: string; value: string; quoted: boolean }> = [];
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(attrs)) !== null) {
    const name = m[1];
    const quotedVal = m[2];
    const unquotedVal = m[3];
    if (quotedVal !== undefined) {
      out.push({ name, value: quotedVal.slice(1, -1), quoted: true });
    } else if (unquotedVal !== undefined) {
      out.push({ name, value: unquotedVal, quoted: false });
    } else {
      out.push({ name, value: '', quoted: false });
    }
  }
  return out;
}

/**
 * Tokenize HTML into tags, text, comments and doctypes.
 *
 * Raw elements (pre/textarea/script) capture their inner text verbatim as a
 * single raw text token until their closing tag is found. Unknown or
 * unterminated markup degrades gracefully into best-effort text tokens so the
 * formatter always produces output.
 */
export function tokenize(html: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = html.length;
  const rawStack: string[] = []; // element names awaiting closing tag

  while (i < n) {
    // Inside a raw element: scan for its closing tag literally.
    if (rawStack.length > 0) {
      const current = rawStack[rawStack.length - 1];
      const closePat = `</${current}>`;
      const closeIdx = html.indexOf(closePat, i);
      if (closeIdx === -1) {
        // No closing tag found: treat the rest as raw text and stop.
        tokens.push({ type: 'text', value: html.slice(i), isRaw: true });
        return tokens;
      }
      if (closeIdx > i) {
        tokens.push({ type: 'text', value: html.slice(i, closeIdx), isRaw: true });
      }
      tokens.push({
        type: 'tag',
        name: current,
        isClosing: true,
        isVoid: false,
        isSelfClosing: false,
        isRaw: false,
        attrs: '',
        raw: closePat,
      });
      i = closeIdx + closePat.length;
      rawStack.pop();
      continue;
    }

    if (html[i] !== '<') {
      const next = html.indexOf('<', i);
      const end = next === -1 ? n : next;
      tokens.push({ type: 'text', value: html.slice(i, end), isRaw: false });
      i = end;
      continue;
    }

    // We are at '<'. Find the closing '>'.
    const gt = html.indexOf('>', i);
    if (gt === -1) {
      // Unterminated tag: best-effort, treat remainder as text.
      tokens.push({ type: 'text', value: html.slice(i), isRaw: false });
      return tokens;
    }
    const raw = html.slice(i, gt + 1);
    i = gt + 1;

    // Comment: <!-- ... -->
    if (raw.startsWith('<!--')) {
      tokens.push({ type: 'comment', raw });
      continue;
    }

    // Doctype / declaration: <! ...
    if (raw.startsWith('<!')) {
      tokens.push({ type: 'doctype', raw });
      continue;
    }

    const isClosing = raw.startsWith('</');
    const isSelfClosing = raw.endsWith('/>');

    // Extract name: after optional '/', take alphanumeric/dash/colon run.
    let nameStart = isClosing ? 2 : 1;
    let nameEnd = nameStart;
    while (nameEnd < raw.length && /[\w:-]/.test(raw[nameEnd])) {
      nameEnd++;
    }
    const name = raw.slice(nameStart, nameEnd).toLowerCase();
    const afterName = raw.slice(nameEnd);
    const attrs = afterName.replace(/\s*\/?\s*>$/, '').trim();

    const isVoid = VOID_SET.has(name);
    const isRaw = RAW_SET.has(name) && !isClosing;

    if (isRaw) {
      rawStack.push(name);
    }

    tokens.push({
      type: 'tag',
      name,
      isClosing,
      isVoid,
      isSelfClosing,
      isRaw,
      attrs,
      raw,
    });
  }

  return tokens;
}
