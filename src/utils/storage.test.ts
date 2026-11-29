import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultPersistedState,
  createUserPreset,
  loadPersistedState,
  sanitizeSettings,
  savePersistedState,
  STORAGE_KEY,
  type StorageLike,
} from './storage';
import { DEFAULT_SETTINGS } from './asciiEngine';

function createMemoryStorage(quotaLimitBytes?: number): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      if (quotaLimitBytes !== undefined && value.length > quotaLimitBytes) {
        throw new Error('QuotaExceededError');
      }
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test('loadPersistedState recovers cleanly from empty or corrupted JSON', () => {
  const storage = createMemoryStorage();
  const initial = loadPersistedState(storage);
  assert.equal(initial.theme, 'dark');
  assert.equal(initial.settings.charset, DEFAULT_SETTINGS.charset);

  storage.setItem(STORAGE_KEY, '{corrupt json!!!');
  const recovered = loadPersistedState(storage);
  assert.equal(recovered.theme, 'dark');
  assert.deepEqual(recovered.presets, []);
});

test('savePersistedState and loadPersistedState round-trip theme, settings, and presets', () => {
  const storage = createMemoryStorage();
  const state = createDefaultPersistedState();
  state.theme = 'light';
  state.settings = {
    ...DEFAULT_SETTINGS,
    charset: 'blocks',
    density: 140,
    contrast: 1.6,
  };
  const { preset } = createUserPreset('Gallery Print', state.settings);
  assert.ok(preset);
  state.presets = [preset];

  const result = savePersistedState(storage, state);
  assert.equal(result.ok, true);

  const loaded = loadPersistedState(storage);
  assert.equal(loaded.theme, 'light');
  assert.equal(loaded.settings.charset, 'blocks');
  assert.equal(loaded.settings.density, 140);
  assert.equal(loaded.presets.length, 1);
  assert.equal(loaded.presets[0].name, 'Gallery Print');
});

test('savePersistedState gracefully drops oversized custom image when storage quota is exceeded', () => {
  const storage = createMemoryStorage(800);
  const state = createDefaultPersistedState();
  state.theme = 'light';
  state.customImage = {
    name: 'large.jpg',
    dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(2000),
    updatedAt: new Date().toISOString(),
  };

  const result = savePersistedState(storage, state);
  assert.equal(result.ok, true);
  assert.equal(result.droppedImageDueToQuota, true);

  const loaded = loadPersistedState(storage);
  assert.equal(loaded.theme, 'light');
  assert.equal(loaded.customImage, null);
});

test('sanitizeSettings clamps out-of-range numeric values and invalid enums', () => {
  const sanitized = sanitizeSettings({
    charset: 'invalid' as never,
    density: 999,
    contrast: -5,
    vignette: 42,
  });

  assert.equal(sanitized.charset, DEFAULT_SETTINGS.charset);
  assert.equal(sanitized.density, 180);
  assert.equal(sanitized.contrast, 0.6);
  assert.equal(sanitized.vignette, 1);
});

test('createUserPreset rejects blank and duplicate names', () => {
  const blank = createUserPreset('   ', DEFAULT_SETTINGS);
  assert.ok(blank.error);
  assert.equal(blank.preset, undefined);

  const duplicate = createUserPreset('noir classic', DEFAULT_SETTINGS, ['Noir Classic']);
  assert.ok(duplicate.error);
  assert.equal(duplicate.preset, undefined);

  const valid = createUserPreset('Evening Study', DEFAULT_SETTINGS, ['Noir Classic']);
  assert.equal(valid.error, undefined);
  assert.equal(valid.preset?.name, 'Evening Study');
});
