import { ParseResult, Settings } from '../types';

const isLikelyMalformedXml = (text: string): boolean => {
  const t = text.trim();
  // Check for common non-XML starts
  if (!t) return true;
  const first = t.charAt(0);
  // Empty or starts with non-XML marker
  if (first !== '<' && first !== '?' && first !== '!') return true;
  // Heuristic: if there are unbalanced angle brackets after first char
  let open = 0;
  let close = 0;
  for (let i = 0; i < Math.min(t.length, 200); i++) {
    const ch = t.charAt(i);
    if (ch === '<') open++;
    else if (ch === '>') close++;
    if (close > open && open > 0) return true; // unbalanced early
  }
  return false;
};

/** Parse XML string into a Document using DOMParser. */
export const parseXml = (xml: string): ParseResult => {
  if (!xml || !xml.trim()) {
    return { ok: false, error: 'Empty XML input' };
  }
  if (isLikelyMalformedXml(xml)) {
    return { ok: false, error: 'Malformed XML: unable to parse input' };
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');
    // DOMParser may report parse errors even when returning a document
    const parserError = doc.querySelector('parsererror');
    if (parserError) {
      return { ok: false, error: parserError.textContent || 'Malformed XML: parse error' };
    }
    return { ok: true, doc };
  } catch (e) {
    return { ok: false, error: `Parse error: ${(e as Error).message}` };
  }
};

/** Serialize a Document or Node into pretty-printed XML string. */
export const serializeXml = (node: Node, pretty: boolean = false): string => {
  try {
    const serializer = new XMLSerializer();
    if (pretty) {
      // Simple pretty-print: serialize then re-indent roughly
      let s = serializer.serializeToString(node);
      // Minimal line-break and indent after tags
      s = s.replace(/<\/([a-zA-Z0-9_:.-]+)>/g, `>\n  <$1>`);
      // Handle self-closing-ish; re-wrap at document root
      s = `<div>${s}</div>`.replace(/>$/m, '>\n</div>');
      return s;
    }
    return serializer.serializeToString(node);
  } catch {
    return '';
  }
};

/** Generate the namespace guidance hint. */
export const namespaceGuidanceHint = (): string => {
  return 'Tip: use *[local-name()="..."] to match elements by local name regardless of namespace.';
};