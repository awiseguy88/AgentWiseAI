export type Theme = 'light' | 'dark';

export type ResultKind = 'element' | 'attribute' | 'text' | 'scalar' | 'node';

export interface EvalResult {
  kind: ResultKind;
  values: string[];
  count: number;
  error?: string;
}

export interface ParseResult {
  ok: boolean;
  doc?: Document;
  error?: string;
}

export interface Settings {
  xml: string;
  query: string;
  prettyPrint: boolean;
  theme: Theme;
}