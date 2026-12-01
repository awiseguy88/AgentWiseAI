export type Indent = '2' | '4' | 'tab';

export type FormatOptions = {
  indent: Indent;
  lineWrap: boolean;
  maxLength: number;
};

export type MinifyOptions = {
  collapseWhitespace: boolean;
  removeComments: boolean;
  shortenQuotes: boolean;
  trimVoidSlashes: boolean;
};

export type OutputResult = {
  output: string;
  warnings: string[];
};

export const BLOCK_ELEMENTS = new Set([
  'html','head','body','article','aside','footer','header','hgroup','main','nav','section',
  'h1','h2','h3','h4','h5','h6','p','pre','blockquote','ol','ul','li','dl','dt','dd','figure',
  'figcaption','hr','table','caption','thead','tbody','tfoot','tr','th','td','form','fieldset',
  'legend','details','summary','menu','div','blockquote','hr','address','blockquote',
]);
// Raw-content elements: their inner text is preserved verbatim in both modes.
export const RAW_ELEMENTS = new Set(['pre', 'textarea', 'script']);
// Void elements never have a closing tag or inner content.
export const VOID_ELEMENTS = new Set([
  'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr',
]);

export function indentString(opts: FormatOptions, depth: number): string {
  const unit = opts.indent === 'tab' ? '\t' : ' '.repeat(opts.indent === '4' ? 4 : 2);
  return unit.repeat(depth);
}

export function rawUnit(opts: FormatOptions): string {
  return opts.indent === 'tab' ? '\t' : ' '.repeat(opts.indent === '4' ? 4 : 2);
}
