import type { EvalResult, ParseResult } from '../types';

export const NAMESPACE_GUIDANCE =
  'Tip: if your XML uses a default namespace (xmlns="..."), XPath won\'t match elements with //name. Use *[local-name()="name"] instead.';

export const evaluateXPath = (doc: Document | null, xml: string, query: string): EvalResult => {
  if (!query || !query.trim()) {
    return { kind: 'scalar', values: [], count: 0 };
  }
  if (!doc) {
    return { kind: 'scalar', values: [], count: 0, error: 'No document available' };
  }
  try {
    const result: any = doc.evaluate(query, doc, null, XPathResult.ANY_TYPE, null);
    switch (result.resultType) {
      case XPathResult.NUMBER_TYPE:
        return { kind: 'scalar', values: [String(result.numberValue)], count: 1 };
      case XPathResult.STRING_TYPE:
        return { kind: 'scalar', values: [result.stringValue], count: 1 };
      case XPathResult.BOOLEAN_TYPE:
        return { kind: 'scalar', values: [String(result.booleanValue)], count: 1 };
      case XPathResult.UNORDERED_NODE_ITERATOR_TYPE:
      case XPathResult.ORDERED_NODE_ITERATOR_TYPE: {
        const values: string[] = [];
        let node: Node | null;
        while ((node = result.iterateNext())) {
          const kind = classifyNode(node);
          if (kind === 'element') values.push(serializeElement(node as Element));
          else if (kind === 'attribute') values.push(`${node.nodeName}="${node.nodeValue ?? ''}"`);
          else values.push(node.nodeValue ?? '');
        }
        return { kind: 'node', values, count: values.length };
      }
      default: {
        // Any other type falls back to node iteration if possible
        const values: string[] = [];
        if ('iterateNext' in result) {
          const iterator = result as unknown as { iterateNext: () => Node | null };
          let node: Node | null;
          while ((node = iterator.iterateNext())) {
            const kind = classifyNode(node);
            if (kind === 'element') values.push(serializeElement(node as Element));
            else if (kind === 'attribute') values.push(`${node.nodeName}="${node.nodeValue ?? ''}"`);
            else values.push(node.nodeValue ?? '');
          }
          return { kind: 'node', values, count: values.length };
        }
        return { kind: 'scalar', values: [String(result.stringValue ?? '')], count: 1 };
      }
    }
  } catch (e) {
    const msg = (e as Error).message || 'Invalid XPath expression';
    return { kind: 'scalar', values: [], count: 0, error: `XPath error: ${msg}` };
  }
};

const classifyNode = (node: Node): 'element' | 'attribute' | 'text' => {
  if (node.nodeType === Node.ELEMENT_NODE) return 'element';
  if (node.nodeType === Node.ATTRIBUTE_NODE) return 'attribute';
  if (node.nodeType === Node.TEXT_NODE) return 'text';
  return 'text';
};

/** Serialize an element as XML (outerHTML-ish). */
export const serializeElement = (el: Element): string => {
  try {
    return new XMLSerializer().serializeToString(el);
  } catch {
    return `<${el.nodeName} />`;
  }
};

export type XPathEvalResult = EvalResult & { _parse?: ParseResult };