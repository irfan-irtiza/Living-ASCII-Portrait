import type {
  AsciiSettings,
  CharsetId,
  CursorMode,
  CustomImageSource,
  PersistedAppState,
  QualityMode,
  SavedPreset,
  ThemeMode,
  ToneMode,
} from '../types/ascii';
import { clamp, DEFAULT_SETTINGS } from './asciiEngine';

export const STORAGE_KEY = 'living_ascii_portrait_state_v1';
export const STATE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const BUILT_IN_PRESETS: SavedPreset[] = [
  {
    id: 'builtin-noir-classic',
    name: 'Noir Classic',
    createdAt: '2026-01-01T00:00:00.000Z',
    builtIn: true,
    settings: { ...DEFAULT_SETTINGS },
  },
  {
    id: 'builtin-editorial-fine',
    name: 'Silver Editorial',
    createdAt: '2026-01-01T00:00:00.000Z',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      charset: 'editorial',
      tone: 'warm',
      density: 142,
      contrast: 1.48,
      exposure: 0.08,
      vignette: 0.8,
      motionSpeed: 0.9,
      shimmer: 0.55,
      glow: 0.4,
    },
  },
  {
    id: 'builtin-crimson-tint',
    name: 'Portrait Tint',
    createdAt: '2026-01-01T00:00:00.000Z',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      charset: 'classic',
      tone: 'portrait',
      density: 124,
      contrast: 1.38,
      exposure: 0.09,
      vignette: 0.72,
      motionSpeed: 1.0,
      shimmer: 0.65,
      glow: 0.45,
      cursorMode: 'spotlight',
    },
  },
  {
    id: 'builtin-archival-cyanotype',
    name: 'Archival Cyanotype',
    createdAt: '2026-01-01T00:00:00.000Z',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      charset: 'classic',
      tone: 'cyanotype',
      density: 120,
      contrast: 1.52,
      exposure: 0.08,
      vignette: 0.76,
      motionSpeed: 0.95,
      shimmer: 0.6,
      glow: 0.5,
    },
  },
  {
    id: 'builtin-halftone-blocks',
    name: 'Halftone Study',
    createdAt: '2026-01-01T00:00:00.000Z',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      charset: 'blocks',
      tone: 'monochrome',
      density: 96,
      contrast: 1.46,
      exposure: 0.06,
      vignette: 0.82,
      motionSpeed: 0.85,
      shimmer: 0.5,
      glow: 0.25,
    },
  },
];

const VALID_CHARSETS: CharsetId[] = ['classic', 'editorial', 'minimal', 'blocks'];
const VALID_TONES: ToneMode[] = ['monochrome', 'warm', 'portrait', 'cyanotype'];
const VALID_CURSOR_MODES: CursorMode[] = ['ripple', 'spotlight', 'off'];
const VALID_QUALITIES: QualityMode[] = ['auto', 'eco', 'ultra'];

export function sanitizeSettings(raw: Partial<AsciiSettings> | undefined | null): AsciiSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    charset: VALID_CHARSETS.includes(raw.charset as CharsetId)
      ? (raw.charset as CharsetId)
      : DEFAULT_SETTINGS.charset,
    tone: VALID_TONES.includes(raw.tone as ToneMode)
      ? (raw.tone as ToneMode)
      : DEFAULT_SETTINGS.tone,
    density: clamp(
      typeof raw.density === 'number' ? Math.round(raw.density) : DEFAULT_SETTINGS.density,
      70,
      180
    ),
    contrast: clamp(
      typeof raw.contrast === 'number' ? raw.contrast : DEFAULT_SETTINGS.contrast,
      0.6,
      2.2
    ),
    exposure: clamp(
      typeof raw.exposure === 'number' ? raw.exposure : DEFAULT_SETTINGS.exposure,
      -0.35,
      0.35
    ),
    vignette: clamp(
      typeof raw.vignette === 'number' ? raw.vignette : DEFAULT_SETTINGS.vignette,
      0,
      1
    ),
    motionSpeed: clamp(
      typeof raw.motionSpeed === 'number' ? raw.motionSpeed : DEFAULT_SETTINGS.motionSpeed,
      0,
      2
    ),
    shimmer: clamp(
      typeof raw.shimmer === 'number' ? raw.shimmer : DEFAULT_SETTINGS.shimmer,
      0,
      1
    ),
    zoom: clamp(
      typeof raw.zoom === 'number' ? raw.zoom : DEFAULT_SETTINGS.zoom,
      0.85,
      1.3
    ),
    glow: clamp(
      typeof raw.glow === 'number' ? raw.glow : DEFAULT_SETTINGS.glow,
      0,
      1
    ),
    quality: VALID_QUALITIES.includes(raw.quality as QualityMode)
      ? (raw.quality as QualityMode)
      : DEFAULT_SETTINGS.quality,
    cursorMode: VALID_CURSOR_MODES.includes(raw.cursorMode as CursorMode)
      ? (raw.cursorMode as CursorMode)
      : DEFAULT_SETTINGS.cursorMode,
  };
}

export function createDefaultPersistedState(prefersReducedMotion = false): PersistedAppState {
  return {
    version: STATE_VERSION,
    theme: 'dark',
    settings: {
      ...DEFAULT_SETTINGS,
      motionSpeed: prefersReducedMotion ? 0 : DEFAULT_SETTINGS.motionSpeed,
      shimmer: prefersReducedMotion ? 0 : DEFAULT_SETTINGS.shimmer,
    },
    presets: [],
    customImage: null,
    zenMode: false,
  };
}

export function loadPersistedState(
  storage: StorageLike | null | undefined,
  prefersReducedMotion = false
): PersistedAppState {
  const fallback = createDefaultPersistedState(prefersReducedMotion);
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';
    const settings = sanitizeSettings(parsed.settings);
    const presets: SavedPreset[] = Array.isArray(parsed.presets)
      ? parsed.presets
          .filter(
            (p): p is SavedPreset =>
              Boolean(p) &&
              typeof p.id === 'string' &&
              typeof p.name === 'string' &&
              p.name.trim().length > 0 &&
              !p.builtIn
          )
          .map((p) => ({
            id: p.id,
            name: p.name.trim().slice(0, 48),
            createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
            settings: sanitizeSettings(p.settings),
          }))
      : [];

    let customImage: CustomImageSource | null = null;
    if (
      parsed.customImage &&
      typeof parsed.customImage.dataUrl === 'string' &&
      parsed.customImage.dataUrl.startsWith('data:image/')
    ) {
      customImage = {
        name:
          typeof parsed.customImage.name === 'string' && parsed.customImage.name.trim()
            ? parsed.customImage.name.trim().slice(0, 80)
            : 'Custom Portrait',
        dataUrl: parsed.customImage.dataUrl,
        updatedAt:
          typeof parsed.customImage.updatedAt === 'string'
            ? parsed.customImage.updatedAt
            : new Date().toISOString(),
      };
    }

    return {
      version: STATE_VERSION,
      theme,
      settings,
      presets,
      customImage,
      zenMode: Boolean(parsed.zenMode),
    };
  } catch {
    return fallback;
  }
}

export interface SaveStateResult {
  ok: boolean;
  droppedImageDueToQuota?: boolean;
}

export function savePersistedState(
  storage: StorageLike | null | undefined,
  state: PersistedAppState
): SaveStateResult {
  if (!storage) return { ok: false };

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch {
    try {
      const compactState: PersistedAppState = {
        ...state,
        customImage: null,
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(compactState));
      return { ok: true, droppedImageDueToQuota: Boolean(state.customImage) };
    } catch {
      return { ok: false };
    }
  }
}

export interface PresetCreationResult {
  preset?: SavedPreset;
  error?: string;
}

export function createUserPreset(
  rawName: string,
  settings: AsciiSettings,
  existingNames: string[] = []
): PresetCreationResult {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { error: 'Enter a name for your preset.' };
  }
  if (trimmed.length > 48) {
    return { error: 'Preset name must be 48 characters or fewer.' };
  }
  const lower = trimmed.toLowerCase();
  if (existingNames.some((n) => n.trim().toLowerCase() === lower)) {
    return { error: 'A preset with this name already exists.' };
  }

  return {
    preset: {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      createdAt: new Date().toISOString(),
      settings: sanitizeSettings(settings),
    },
  };
}
