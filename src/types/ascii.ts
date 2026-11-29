export type ThemeMode = 'dark' | 'light';

export type CharsetId = 'classic' | 'editorial' | 'minimal' | 'blocks';

export type ToneMode = 'monochrome' | 'warm' | 'portrait' | 'cyanotype';

export type CursorMode = 'ripple' | 'spotlight' | 'off';

export type QualityMode = 'auto' | 'eco' | 'ultra';

export type ActivePanel = 'stage' | 'customize' | 'presets' | 'export';

export interface AsciiSettings {
  charset: CharsetId;
  tone: ToneMode;
  density: number; // Columns count (70 - 180)
  contrast: number; // 0.6 - 2.2
  exposure: number; // -0.35 to 0.35
  vignette: number; // 0 to 1.0
  motionSpeed: number; // 0 to 2.0
  shimmer: number; // 0 to 1.0
  zoom: number; // 0.85 to 1.3
  glow: number; // 0 to 1.0 atmospheric highlight halo
  quality: QualityMode;
  cursorMode: CursorMode;
}

export interface SavedPreset {
  id: string;
  name: string;
  createdAt: string;
  builtIn?: boolean;
  settings: AsciiSettings;
}

export interface CustomImageSource {
  name: string;
  dataUrl: string;
  updatedAt: string;
}

export interface PersistedAppState {
  version: number;
  theme: ThemeMode;
  settings: AsciiSettings;
  presets: SavedPreset[];
  customImage: CustomImageSource | null;
  zenMode: boolean;
}

export interface PointerField {
  x: number; // Normalized 0..1 relative to grid
  y: number; // Normalized 0..1 relative to grid
  active: boolean;
  clickX: number;
  clickY: number;
  clickAgeSec: number; // Time since last click ripple
}
