// Output formats and browser capability gating.

export type OutputFormat = 'original' | 'png' | 'jpeg' | 'webp';

export interface FormatInfo {
  value: OutputFormat;
  label: string;
  mime: string;
  lossy: boolean;
  supported: boolean;
  tooltip?: string;
}

export const FORMATS: FormatInfo[] = [
  { value: 'original', label: 'Original', mime: 'image/png', lossy: false, supported: true },
  { value: 'png', label: 'PNG', mime: 'image/png', lossy: false, supported: true },
  { value: 'jpeg', label: 'JPEG', mime: 'image/jpeg', lossy: true, supported: true },
  { value: 'webp', label: 'WebP', mime: 'image/webp', lossy: true, supported: false, tooltip: 'WebP not supported by this browser' },
];

// Probe canvas mime support. Return false if the browser falls back to png.
function probeMime(mime: string): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  if (!canvas || !canvas.toDataURL) return false;
  canvas.width = 1;
  canvas.height = 1;
  try {
    // Browsers return "data:," (or throw) when a mime type is not supported.
    const dataUrl = canvas.toDataURL(mime);
    return dataUrl.indexOf(`data:${mime}`) === 0;
  } catch {
    return false;
  }
}

let probed = false;
let webpSupported = false;

export function probeCapabilities(): void {
  if (probed) return;
  probed = true;
  webpSupported = probeMime('image/webp');
}

export function formatList(): FormatInfo[] {
  probeCapabilities();
  return FORMATS.map((f) => {
    if (f.value === 'webp') {
      return { ...f, supported: webpSupported, tooltip: webpSupported ? undefined : 'WebP encoding not supported by this browser' };
    }
    return f;
  });
}

export function findFormat(value: OutputFormat): FormatInfo | undefined {
  return formatList().find((f) => f.value === value);
}

export function qualityVisible(format: OutputFormat): boolean {
  return format === 'jpeg' || format === 'webp';
}

// Extension for a format.
export function extension(format: OutputFormat): string {
  switch (format) {
    case 'png': return 'png';
    case 'jpeg': return 'jpg';
    case 'webp': return 'webp';
    default: return 'png';
  }
}