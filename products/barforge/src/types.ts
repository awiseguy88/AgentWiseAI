/**
 * BarForge shared types.
 */

/** Supported barcode symbologies. */
export type SymbologyId =
  | 'code128'
  | 'code39'
  | 'ean13'
  | 'upca'
  | 'itf'
  | 'code93'
  | 'msi';

/** Human-readable label for a symbology. */
export interface SymbologyMeta {
  id: SymbologyId;
  label: string;
  /** Short description of the accepted input. */
  hint: string;
  /** True when the checksum digit is computed automatically for a truncated input. */
  autoChecksum: boolean;
  /** Priority tier: P0/P1. */
  priority: 'P0' | 'P1';
}

/** A single validation issue with a 1-based position when relevant. */
export interface ValidationIssue {
  message: string;
  /** 1-based character position in the source input, if applicable. */
  position?: number;
  /** Which field this error refers to (for batch row context). */
  field?: string;
}

/** The result of encoding an input into a module pattern. */
export interface EncodedBarcode {
  /**
   * The module pattern as an array of booleans: true = bar (ink), false = space.
   * Each entry is one module (the narrowest bar unit).
   */
  modules: boolean[];
  /** Quiet zone width in modules on each side. */
  quietZone: number;
  /** Human-readable text to render beneath the bars, if any. */
  text: string;
  /** Optional end-of-text marker for GS1-128. */
  fnc1?: boolean;
}

/** Rendering options shared by SVG and PNG output. */
export interface RenderOptions {
  /** Module width in pixels (1–4), default 2. */
  moduleWidth: number;
  /** Bar height in pixels (20–200), default 80. */
  barHeight: number;
  /** Output resolution for PNG rasterization. */
  dpi: 72 | 96 | 150 | 300 | 600;
  /** Rotation in degrees: 0, 90, 180, 270. */
  rotation: 0 | 90 | 180 | 270;
  /** Quiet zone: 'auto' = 10× module, or a custom millimetre value. */
  quietZone: 'auto' | number;
  /** Whether to draw the human-readable text. */
  showText: boolean;
  /** Font family for the human-readable text. */
  fontFamily: string;
  /** Font size in pixels for the human-readable text. */
  fontSize: number;
}

/** A single batch row descriptor. */
export interface BatchRow {
  /** The raw value to encode. */
  value: string;
  /** Optional per-row symbology override. */
  symbology?: SymbologyId;
  /** Source label (e.g. row number). */
  label: string;
}

/** A fully rendered barcode ready for export. */
export interface RenderedBarcode {
  label: string;
  symbology: SymbologyId;
  value: string;
  svg: string;
  /** Suggested file base name (no extension). */
  fileName: string;
  error?: ValidationIssue;
}

/** Default render options. */
export const DEFAULT_RENDER_OPTIONS: RenderOptions = {
  moduleWidth: 2,
  barHeight: 80,
  dpi: 300,
  rotation: 0,
  quietZone: 'auto',
  showText: true,
  fontFamily: 'monospace',
  fontSize: 12,
};