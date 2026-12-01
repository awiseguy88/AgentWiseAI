// Shared types for CropCraft.

export type OutputFormat = 'original' | 'png' | 'jpeg' | 'webp';

export interface CropBox {
  x: number;   // left, in source-image pixels
  y: number;   // top, in source-image pixels
  w: number;   // width, in source-image pixels
  h: number;   // height, in source-image pixels
}

export interface RatioPreset {
  label: string;
  ratio: number | null; // width / height; null = free
}

export interface Settings {
  version: number;
  theme: 'light' | 'dark';
  format: OutputFormat;
  quality: number;      // 1..100 for lossy formats
  filenamePattern: 'original' | 'crop' | 'sequential' | 'custom';
  filenameCustom: string;
  ratio: number | null; // current aspect ratio lock
  customRatio: string;  // "width:height" raw input
  crop: CropBox;        // last crop box (normalized to source image)
  showQuality: boolean; // derived; whether quality slider is visible
}

export interface ImageState {
  image: HTMLImageElement | null; // EXIF-orientation-corrected source image
  naturalW: number;
  naturalH: number;
  displayScale: number; // CSS px per source px (for canvas rendering)
}

export const DEFAULT_RATIOS: RatioPreset[] = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '3:4', ratio: 3 / 4 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '9:16', ratio: 9 / 16 },
  { label: '3:2', ratio: 3 / 2 },
  { label: '2:3', ratio: 2 / 3 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '5:4', ratio: 5 / 4 },
  { label: 'A4', ratio: Math.sqrt(2) },
];

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'light',
  format: 'original',
  quality: 80,
  filenamePattern: 'original',
  filenameCustom: 'cropcraft',
  ratio: null,
  customRatio: '',
  crop: { x: 0, y: 0, w: 0, h: 0 },
  showQuality: true,
};

export const STORAGE_KEY = 'cropcraft.settings.v1';
