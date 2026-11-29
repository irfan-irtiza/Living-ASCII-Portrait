import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStandaloneLiveHtml,
  encodeShareUrl,
  parseShareParams,
  pickSupportedVideoMimeType,
} from './liveExport';
import { DEFAULT_SETTINGS, type SampledGrid } from './asciiEngine';

test('encodeShareUrl and parseShareParams round-trip theme and settings safely', () => {
  const customSettings = {
    ...DEFAULT_SETTINGS,
    charset: 'blocks' as const,
    tone: 'cyanotype' as const,
    density: 96,
    contrast: 1.75,
    exposure: -0.1,
    vignette: 0.6,
    motionSpeed: 1.4,
    shimmer: 0.8,
    zoom: 1.15,
    glow: 0.65,
    cursorMode: 'spotlight' as const,
  };

  const url = encodeShareUrl('https://example.com/?autostart=1', customSettings, 'light');
  assert.ok(!url.includes('autostart=1'));

  const parsed = parseShareParams(new URL(url).search);
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.theme, 'light');
  assert.equal(parsed.settingsPatch.charset, 'blocks');
  assert.equal(parsed.settingsPatch.tone, 'cyanotype');
  assert.equal(parsed.settingsPatch.density, 96);
  assert.equal(parsed.settingsPatch.contrast, 1.75);
  assert.equal(parsed.settingsPatch.zoom, 1.15);
  assert.equal(parsed.settingsPatch.glow, 0.65);
  assert.equal(parsed.settingsPatch.cursorMode, 'spotlight');
});

test('parseShareParams clamps malicious or out-of-range query parameters', () => {
  const parsed = parseShareParams('?theme=invalid&density=9999&contrast=-99&charset=nope&zoom=99');
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.theme, undefined);
  assert.equal(parsed.settingsPatch.density, 180);
  assert.equal(parsed.settingsPatch.contrast, 0.6);
  assert.equal(parsed.settingsPatch.zoom, 1.3);
  assert.equal(parsed.settingsPatch.charset, DEFAULT_SETTINGS.charset);
});

test('buildStandaloneLiveHtml produces optimized self-contained HTML and escapes script tags', () => {
  const grid: SampledGrid = {
    cols: 4,
    rows: 3,
    luminance: new Float32Array([0, 0.5, 1, 0.2, 0.8, 0.4, 0.9, 0.1, 0, 0.3, 0.7, 0.6]),
    colors: new Uint8Array(4 * 3 * 3).fill(180),
  };

  const html = buildStandaloneLiveHtml(
    grid,
    DEFAULT_SETTINGS,
    'dark',
    'Portrait </script><script>alert(1)</script>'
  );

  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('<canvas id="stage"'));
  assert.ok(html.includes('"cols":4'));
  assert.ok(html.includes('"rows":3'));
  assert.ok(html.includes('alpha: false'));
  assert.ok(html.includes('visibilitychange'));
  assert.ok(!html.includes('Portrait </script><script>'));
});

test('pickSupportedVideoMimeType prefers webm then mp4 and returns null if unsupported', () => {
  const webm = pickSupportedVideoMimeType((m) => m.startsWith('video/webm'));
  assert.equal(webm?.extension, 'webm');

  const mp4 = pickSupportedVideoMimeType((m) => m === 'video/mp4');
  assert.deepEqual(mp4, { mimeType: 'video/mp4', extension: 'mp4' });

  const none = pickSupportedVideoMimeType(() => false);
  assert.equal(none, null);
});
