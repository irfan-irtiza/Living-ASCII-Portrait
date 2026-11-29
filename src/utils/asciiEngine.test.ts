import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStudioGrading,
  CHARSETS,
  computeCellRenderState,
  computeEffectiveDensity,
  computePortraitGridDimensions,
  computePortraitLuminance,
  DEFAULT_SETTINGS,
  prepareActiveGrid,
  renderAsciiToText,
  sampleLuminanceGrid,
} from './asciiEngine';
import type { PointerField } from '../types/ascii';

const idlePointer: PointerField = {
  x: 0.5,
  y: 0.5,
  active: false,
  clickX: 0.5,
  clickY: 0.5,
  clickAgeSec: 99,
};

test('computePortraitLuminance weights warm portrait skin tones properly', () => {
  assert.equal(computePortraitLuminance(0, 0, 0), 0);
  assert.equal(computePortraitLuminance(255, 255, 255), 1);
  const warmRed = computePortraitLuminance(220, 90, 80);
  const coldBlue = computePortraitLuminance(80, 90, 220);
  assert.ok(warmRed > coldBlue);
});

test('applyStudioGrading eliminates corner halo while preserving crisp face center', () => {
  const center = applyStudioGrading(0.75, 0.5, 0.46, DEFAULT_SETTINGS, 'dark');
  const topLeftCorner = applyStudioGrading(0.85, 0.02, 0.02, DEFAULT_SETTINGS, 'dark');
  const topRightCorner = applyStudioGrading(0.85, 0.98, 0.02, DEFAULT_SETTINGS, 'dark');

  assert.ok(center > 0.72, `expected strong center luminance, got ${center}`);
  assert.equal(topLeftCorner, 0, `expected pure black top-left corner, got ${topLeftCorner}`);
  assert.equal(topRightCorner, 0, `expected pure black top-right corner, got ${topRightCorner}`);

  const darkEyeLightMode = applyStudioGrading(0.15, 0.5, 0.46, DEFAULT_SETTINGS, 'light');
  const brightCheekLightMode = applyStudioGrading(0.85, 0.5, 0.46, DEFAULT_SETTINGS, 'light');
  const outerCornerLightMode = applyStudioGrading(0.15, 0.02, 0.02, DEFAULT_SETTINGS, 'light');
  assert.ok(darkEyeLightMode > brightCheekLightMode);
  assert.equal(outerCornerLightMode, 0);
});

test('computeCellRenderState performs stochastic top-to-bottom reveal and living scintillation', () => {
  const topEarly = computeCellRenderState(
    0.85,
    50,
    4,
    100,
    100,
    'classic',
    0.5,
    0.25,
    idlePointer,
    DEFAULT_SETTINGS
  );
  const bottomEarly = computeCellRenderState(
    0.85,
    50,
    92,
    100,
    100,
    'classic',
    0.5,
    0.25,
    idlePointer,
    DEFAULT_SETTINGS
  );
  const bottomDone = computeCellRenderState(
    0.85,
    50,
    92,
    100,
    100,
    'classic',
    3.5,
    1.0,
    idlePointer,
    DEFAULT_SETTINGS
  );

  assert.equal(topEarly.visible, true);
  assert.equal(bottomEarly.visible, false);
  assert.equal(bottomDone.visible, true);
  assert.ok(bottomDone.char !== ' ');

  // Outer hair cells should exhibit stronger floating sway than inner face center
  const faceCenter = computeCellRenderState(
    0.85,
    50,
    46,
    100,
    100,
    'classic',
    4.2,
    1.0,
    idlePointer,
    DEFAULT_SETTINGS
  );
  const outerHair = computeCellRenderState(
    0.85,
    10,
    50,
    100,
    100,
    'classic',
    4.2,
    1.0,
    idlePointer,
    DEFAULT_SETTINGS
  );
  assert.ok(
    Math.abs(outerHair.offsetX) > Math.abs(faceCenter.offsetX) * 0.8 ||
      Math.abs(outerHair.offsetY) > 0,
    'expected floating sway displacement'
  );

  // Verify living scintillation mutates glyphs over time within the settled portrait
  const observedChars = new Set<string>();
  for (let step = 0; step < 30; step++) {
    const sample = computeCellRenderState(
      0.85,
      51,
      44,
      100,
      100,
      'classic',
      3.0 + step * 0.15,
      1.0,
      idlePointer,
      DEFAULT_SETTINGS
    );
    observedChars.add(sample.char);
  }
  assert.ok(
    observedChars.size >= 2,
    `expected living glyph scintillation across time, observed only: ${[...observedChars].join('')}`
  );
});

test('sampleLuminanceGrid, prepareActiveGrid, and renderAsciiToText handle dimensions and active cells', () => {
  const imgW = 4;
  const imgH = 4;
  const rgba = new Uint8ClampedArray(imgW * imgH * 4);
  for (let i = 0; i < imgW * imgH; i++) {
    rgba[i * 4] = 200;
    rgba[i * 4 + 1] = 180;
    rgba[i * 4 + 2] = 170;
    rgba[i * 4 + 3] = 255;
  }

  const grid = sampleLuminanceGrid(rgba, imgW, imgH, 12, 8, {
    contrast: 1.1,
    exposure: 0.05,
    vignette: 0.2,
  });

  assert.equal(grid.cols, 12);
  assert.equal(grid.rows, 8);
  assert.equal(grid.luminance.length, 96);

  const prepared = prepareActiveGrid(grid);
  assert.ok(prepared.count > 0 && prepared.count <= 96);
  assert.equal(prepared.col.length, prepared.count);
  assert.equal(prepared.threshold.length, prepared.count);
  assert.equal(prepared.hairMask.length, prepared.count);
  for (let i = 0; i < prepared.count; i++) {
    assert.ok(prepared.baseLum[i] > 0.001);
  }

  const text = renderAsciiToText(grid, 'classic');
  const lines = text.split('\n');
  assert.equal(lines.length, 8);
  assert.ok(lines.every((line) => line.length === 12));
  assert.ok(CHARSETS.classic.buckets.length >= 8);
});

test('computeEffectiveDensity adapts density across device viewports and quality modes', () => {
  assert.equal(computeEffectiveDensity(140, 390, 'auto'), 84);
  assert.equal(computeEffectiveDensity(140, 768, 'auto'), 108);
  assert.equal(computeEffectiveDensity(140, 1440, 'auto'), 140);
  assert.equal(computeEffectiveDensity(140, 1440, 'eco'), 104);
  assert.equal(computeEffectiveDensity(140, 390, 'eco'), 74);
  assert.equal(computeEffectiveDensity(160, 1440, 'ultra'), 160);
});

test('computePortraitGridDimensions centers portrait cleanly and scales with zoom', () => {
  const base = computePortraitGridDimensions(1440, 900, 720, 1280, 120, 1.0);
  const zoomed = computePortraitGridDimensions(1440, 900, 720, 1280, 120, 1.25);

  assert.equal(base.cols, 120);
  assert.ok(base.rows > 40);
  assert.ok(base.offsetX >= 0);
  assert.ok(base.offsetY >= 0);
  assert.ok(base.offsetX + base.drawW <= 1440 + 2);
  assert.ok(zoomed.drawH > base.drawH * 1.15);
});
