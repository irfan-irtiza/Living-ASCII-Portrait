import { useCallback, useEffect, useState } from 'react';
import type {
  AsciiSettings,
  CustomImageSource,
  PersistedAppState,
  SavedPreset,
  ThemeMode,
} from '../types/ascii';
import { DEFAULT_SETTINGS } from '../utils/asciiEngine';
import {
  BUILT_IN_PRESETS,
  createUserPreset,
  loadPersistedState,
  sanitizeSettings,
  savePersistedState,
} from '../utils/storage';
import { parseShareParams } from '../utils/liveExport';

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePersistentAsciiState() {
  const [state, setState] = useState<PersistedAppState>(() => {
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    const base = loadPersistedState(storage, detectReducedMotion());
    if (typeof window !== 'undefined' && window.location.search) {
      const shared = parseShareParams(window.location.search);
      if (shared.hasParams) {
        return {
          ...base,
          theme: shared.theme ?? base.theme,
          settings: sanitizeSettings({ ...base.settings, ...shared.settingsPatch }),
        };
      }
    }
    return base;
  });

  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  // Persist to localStorage automatically whenever state updates
  useEffect(() => {
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    const result = savePersistedState(storage, state);
    if (result.droppedImageDueToQuota) {
      setStorageNotice(
        'Settings saved locally, but the uploaded photo exceeded browser storage limits.'
      );
    }
  }, [state]);

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AsciiSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: sanitizeSettings({ ...prev.settings, ...patch }),
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: { ...DEFAULT_SETTINGS },
    }));
  }, []);

  const savePreset = useCallback(
    (name: string): { ok: boolean; error?: string } => {
      const existingNames = [
        ...BUILT_IN_PRESETS.map((p) => p.name),
        ...state.presets.map((p) => p.name),
      ];
      const { preset, error } = createUserPreset(name, state.settings, existingNames);
      if (error || !preset) {
        return { ok: false, error: error ?? 'Unable to save preset.' };
      }
      setState((prev) => ({
        ...prev,
        presets: [preset, ...prev.presets],
      }));
      return { ok: true };
    },
    [state.presets, state.settings]
  );

  const deletePreset = useCallback((presetId: string) => {
    setState((prev) => ({
      ...prev,
      presets: prev.presets.filter((p) => p.id !== presetId),
    }));
  }, []);

  const applyPreset = useCallback((preset: SavedPreset) => {
    setState((prev) => ({
      ...prev,
      settings: sanitizeSettings(preset.settings),
    }));
  }, []);

  const setCustomImage = useCallback((image: CustomImageSource | null) => {
    setStorageNotice(null);
    setState((prev) => ({
      ...prev,
      customImage: image,
    }));
  }, []);

  const setZenMode = useCallback((zenMode: boolean) => {
    setState((prev) => ({ ...prev, zenMode }));
  }, []);

  return {
    theme: state.theme,
    settings: state.settings,
    userPresets: state.presets,
    builtInPresets: BUILT_IN_PRESETS,
    customImage: state.customImage,
    zenMode: state.zenMode,
    storageNotice,
    clearStorageNotice: () => setStorageNotice(null),
    setTheme,
    toggleTheme,
    updateSettings,
    resetSettings,
    savePreset,
    deletePreset,
    applyPreset,
    setCustomImage,
    setZenMode,
  };
}
