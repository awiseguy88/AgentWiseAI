// Filename pattern engine.

export type Pattern = 'original' | 'crop' | 'sequential' | 'custom';

export const PATTERNS: { value: Pattern; label: string }[] = [
  { value: 'original', label: 'original_name' },
  { value: 'crop', label: 'cropcraft_{width}x{height}' },
  { value: 'sequential', label: 'cropcraft_xxx' },
  { value: 'custom', label: 'custom' },
];

export function buildFilename(formatExt: string, pattern: Pattern, custom: string, sourceName: string, width: number, height: number, index = 0): string {
  let base: string;
  switch (pattern) {
    case 'crop':
      base = `cropcraft_${Math.round(width)}x${Math.round(height)}`;
      break;
    case 'sequential':
      base = `cropcraft_${String(index).padStart(3, '0')}`;
      break;
    case 'custom':
      base = custom || 'cropcraft';
      break;
    default:
      base = sourceName.replace(/\.[^/.]+$/, '') || 'cropcraft';
      break;
  }
  return `${base}.${formatExt}`;
}