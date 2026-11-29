import type { AsciiSettings, ThemeMode } from '../types/ascii';
import { CHARSETS, SCRAMBLE_GLYPHS, type SampledGrid } from './asciiEngine';
import { sanitizeSettings } from './storage';

export interface VideoFormatOption {
  mimeType: string;
  extension: 'mp4' | 'webm';
}

const VIDEO_CANDIDATES: VideoFormatOption[] = [
  { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' },
  { mimeType: 'video/mp4', extension: 'mp4' },
];

export function pickSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean
): VideoFormatOption | null {
  if (!isTypeSupported) return null;
  for (const candidate of VIDEO_CANDIDATES) {
    try {
      if (isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // Ignore unsupported probe errors
    }
  }
  return null;
}

/**
 * Encodes current settings + theme into compact URL query parameters for sharing.
 */
export function encodeShareUrl(
  baseUrl: string,
  settings: AsciiSettings,
  theme: ThemeMode
): string {
  const url = new URL(baseUrl);
  url.searchParams.set('theme', theme);
  url.searchParams.set('charset', settings.charset);
  url.searchParams.set('tone', settings.tone);
  url.searchParams.set('density', String(Math.round(settings.density)));
  url.searchParams.set('contrast', settings.contrast.toFixed(2));
  url.searchParams.set('exposure', settings.exposure.toFixed(2));
  url.searchParams.set('vignette', settings.vignette.toFixed(2));
  url.searchParams.set('speed', settings.motionSpeed.toFixed(2));
  url.searchParams.set('shimmer', settings.shimmer.toFixed(2));
  url.searchParams.set('zoom', settings.zoom.toFixed(2));
  url.searchParams.set('glow', settings.glow.toFixed(2));
  url.searchParams.set('cursor', settings.cursorMode);
  url.searchParams.delete('autostart');
  return url.toString();
}

export interface ParsedShareParams {
  hasParams: boolean;
  theme?: ThemeMode;
  settingsPatch: Partial<AsciiSettings>;
}

/**
 * Safely parses shared URL query parameters into validated theme + settings overrides.
 */
export function parseShareParams(search: string): ParsedShareParams {
  const params = new URLSearchParams(search);
  const patch: Partial<AsciiSettings> = {};
  let hasParams = false;
  let theme: ThemeMode | undefined;

  const rawTheme = params.get('theme');
  if (rawTheme === 'dark' || rawTheme === 'light') {
    theme = rawTheme;
    hasParams = true;
  }

  const rawCharset = params.get('charset');
  if (rawCharset) {
    patch.charset = rawCharset as AsciiSettings['charset'];
    hasParams = true;
  }

  const rawTone = params.get('tone');
  if (rawTone) {
    patch.tone = rawTone as AsciiSettings['tone'];
    hasParams = true;
  }

  const rawCursor = params.get('cursor');
  if (rawCursor) {
    patch.cursorMode = rawCursor as AsciiSettings['cursorMode'];
    hasParams = true;
  }

  const numFields: Array<[string, keyof AsciiSettings]> = [
    ['density', 'density'],
    ['contrast', 'contrast'],
    ['exposure', 'exposure'],
    ['vignette', 'vignette'],
    ['speed', 'motionSpeed'],
    ['shimmer', 'shimmer'],
    ['zoom', 'zoom'],
    ['glow', 'glow'],
  ];

  for (const [paramKey, settingKey] of numFields) {
    const val = params.get(paramKey);
    if (val !== null && val !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) {
        (patch as Record<string, number>)[settingKey] = parsed;
        hasParams = true;
      }
    }
  }

  if (!hasParams) {
    return { hasParams: false, settingsPatch: {} };
  }

  // Clamp and sanitize parsed overrides against known bounds
  const sanitizedFull = sanitizeSettings(patch);
  const filteredPatch: Partial<AsciiSettings> = {};
  for (const key of Object.keys(patch) as (keyof AsciiSettings)[]) {
    (filteredPatch as Record<string, unknown>)[key] = sanitizedFull[key];
  }

  return { hasParams: true, theme, settingsPatch: filteredPatch };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * Generates a 100% self-contained, zero-dependency, zero-lag interactive HTML file
 * using precomputed flat active-cell arrays, batched canvas rendering, and visibilitychange auto-pause.
 */
export function buildStandaloneLiveHtml(
  grid: SampledGrid,
  settings: AsciiSettings,
  theme: ThemeMode,
  title = 'Living ASCII Portrait'
): string {
  const charset = CHARSETS[settings.charset] ?? CHARSETS.classic;

  const lumQuantized: number[] = new Array(grid.luminance.length);
  for (let i = 0; i < grid.luminance.length; i++) {
    lumQuantized[i] = Math.min(255, Math.max(0, Math.round(grid.luminance[i] * 255)));
  }

  const includeColor = settings.tone === 'portrait';
  const colorArray = includeColor ? Array.from(grid.colors) : null;

  const payload = {
    cols: grid.cols,
    rows: grid.rows,
    lum: lumQuantized,
    rgb: colorArray,
    buckets: charset.buckets,
    scramble: SCRAMBLE_GLYPHS,
    theme,
    tone: settings.tone,
    motionSpeed: settings.motionSpeed,
    shimmer: settings.shimmer,
    zoom: settings.zoom,
    glow: settings.glow,
    cursorMode: settings.cursorMode,
  };

  const bg =
    theme === 'dark'
      ? settings.tone === 'cyanotype'
        ? '#04080D'
        : '#050505'
      : settings.tone === 'cyanotype'
        ? '#F3F7FA'
        : '#F7F7F5';
  const fg = theme === 'dark' ? '#F5F5F7' : '#0A0A0C';
  const safeTitle = escapeHtml(title);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="${bg}" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: ${bg}; color: ${fg}; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    canvas { display: block; width: 100%; height: 100%; cursor: pointer; touch-action: none; user-select: none; }
    .hint { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); font: 500 12px/1 system-ui, -apple-system, sans-serif; opacity: 0.45; pointer-events: none; transition: opacity 0.4s ease; white-space: nowrap; }
    body.interacted .hint { opacity: 0; }
  </style>
</head>
<body>
  <canvas id="stage" aria-label="${safeTitle}"></canvas>
  <div class="hint">Click for ripple · Double-click or press R to replay</div>
  <script>
    (function () {
      const DATA = ${safeJsonForScript(payload)};
      const canvas = document.getElementById('stage');
      const ctx = canvas.getContext('2d', { alpha: false });
      const isDark = DATA.theme === 'dark';
      const tone = DATA.tone;
      const bg = isDark ? (tone === 'cyanotype' ? '#04080D' : '#050505') : (tone === 'cyanotype' ? '#F3F7FA' : '#F7F7F5');
      const REVEAL_DURATION = 2.65;
      const AMBIENT = ".,'*+:";

      function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
      function smoothstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
      function hash1(c, r) { const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123; return n - Math.floor(n); }
      function hash2(c, r) { const n = Math.sin(c * 269.5 + r * 183.3) * 19453.7321; return n - Math.floor(n); }
      function colHash(c) { const n = Math.sin(c * 91.7 + 13.37) * 29713.4519; return n - Math.floor(n); }
      function easeSweep(x) { const t = clamp(x, 0, 1); return t * 0.86 + (-(Math.cos(Math.PI * t) - 1) / 2) * 0.14; }

      // Precompute flat active-cell arrays once at startup for lag-free 60fps playback
      const total = DATA.cols * DATA.rows;
      let count = 0;
      for (let i = 0; i < total; i++) { if (DATA.lum[i] > 0) count++; }
      const colArr = new Uint16Array(count), rowArr = new Uint16Array(count);
      const nxArr = new Float32Array(count), nyArr = new Float32Array(count);
      const lumArr = new Float32Array(count), threshArr = new Float32Array(count);
      const hairArr = new Float32Array(count), hAArr = new Float32Array(count), hBArr = new Float32Array(count);
      const rArr = DATA.rgb ? new Uint8Array(count) : null;
      const gArr = DATA.rgb ? new Uint8Array(count) : null;
      const bArr = DATA.rgb ? new Uint8Array(count) : null;

      const colDrips = new Float32Array(DATA.cols);
      for (let c = 0; c < DATA.cols; c++) {
        colDrips[c] = 0.028 * Math.sin(c * 0.29 + 0.5) + 0.018 * Math.sin(c * 0.71 + 1.8) + 0.022 * colHash(c);
      }

      let k = 0;
      for (let row = 0; row < DATA.rows; row++) {
        const ny = (row + 0.5) / DATA.rows;
        const rowOff = row * DATA.cols;
        for (let col = 0; col < DATA.cols; col++) {
          const idx = rowOff + col;
          const q = DATA.lum[idx];
          if (q <= 0) continue;
          const nx = (col + 0.5) / DATA.cols;
          const hA = hash1(col, row), hB = hash2(col, row);
          const arch = Math.pow(Math.abs(nx - 0.5) * 2, 1.6) * 0.055;
          const dfc = Math.hypot((nx - 0.50) / 0.28, (ny - 0.46) / 0.30);
          colArr[k] = col; rowArr[k] = row; nxArr[k] = nx; nyArr[k] = ny;
          lumArr[k] = q / 255;
          threshArr[k] = ny * 0.84 + arch + colDrips[col] + hB * 0.048;
          hairArr[k] = smoothstep(0.65, 1.55, dfc) * 0.85 + smoothstep(0.62, 1.0, ny) * 0.35;
          hAArr[k] = hA; hBArr[k] = hB;
          if (DATA.rgb) { rArr[k] = DATA.rgb[idx * 3]; gArr[k] = DATA.rgb[idx * 3 + 1]; bArr[k] = DATA.rgb[idx * 3 + 2]; }
          k++;
        }
      }

      let vw = window.innerWidth, vh = window.innerHeight;
      let cellW = 6, cellH = 10, offsetX = 0, offsetY = 0, drawW = 600, drawH = 800;
      let elapsed = 0, revealElapsed = 0, revealDone = false, lastMs = 0, rafId = 0;
      let pageVisible = !document.hidden;

      const pointer = { x: 0.5, y: 0.5, active: false, clickX: 0.5, clickY: 0.5, clickAge: 99 };

      function resize() {
        vw = Math.max(240, window.innerWidth);
        vh = Math.max(240, window.innerHeight);
        const dpr = vw < 640 ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(vw * dpr);
        canvas.height = Math.floor(vh * dpr);
        const charAspect = 0.55;
        const zoom = clamp(DATA.zoom || 1, 0.85, 1.3);
        const gridRatio = (DATA.cols * charAspect) / Math.max(1, DATA.rows);
        const maxW = vw * 0.96 * zoom;
        const maxH = vh * 0.98 * zoom;
        let dw = maxH * gridRatio, dh = maxH;
        if (dw > maxW) { dw = maxW; dh = dw / gridRatio; }
        cellW = dw / DATA.cols;
        cellH = dh / DATA.rows;
        drawW = DATA.cols * cellW;
        drawH = DATA.rows * cellH;
        offsetX = Math.floor((vw - drawW) / 2);
        offsetY = Math.floor((vh - drawH) / 2);
      }

      function replay() {
        revealElapsed = 0;
        revealDone = false;
        pointer.clickAge = 99;
      }

      function render() {
        const dpr = canvas.width / Math.max(1, vw);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, vw, vh);

        const glow = DATA.glow || 0;
        if (glow > 0.02) {
          const cx = offsetX + drawW * 0.5, cy = offsetY + drawH * 0.45;
          const rad = Math.max(drawW, drawH) * 0.62;
          const grad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
          if (isDark) {
            grad.addColorStop(0, tone === 'cyanotype' ? 'rgba(42,148,212,' + (0.16 * glow).toFixed(3) + ')' : 'rgba(235,238,248,' + (0.12 * glow).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(5,5,5,0)');
          } else {
            grad.addColorStop(0, 'rgba(255,255,255,' + (0.55 * glow).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(247,247,245,0)');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, vw, vh);
        }

        const fontSize = Math.max(6, cellH * 1.12);
        ctx.font = (isDark ? '700 ' : '600 ') + fontSize.toFixed(2) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'center';

        const revealRatio = revealDone ? 1 : easeSweep(revealElapsed / REVEAL_DURATION);
        const sweepHead = revealRatio * 1.12;
        const t = elapsed * DATA.motionSpeed;
        const buckets = DATA.buckets;
        const maxBucket = buckets.length - 1;
        const scramble = DATA.scramble;

        if (revealRatio > 0.08 && DATA.shimmer > 0.05) {
          const pScale = Math.min(1, (revealRatio - 0.08) / 0.35);
          const pt = elapsed * Math.max(0.25, DATA.motionSpeed);
          ctx.fillStyle = isDark ? (tone === 'cyanotype' ? '#9FE4FF' : '#EBEBF0') : (tone === 'cyanotype' ? '#164266' : '#18181C');
          for (let i = 0; i < 30; i++) {
            const sx = hash1(i * 3.1, 17.4), sy = hash2(i * 5.7, 41.2);
            const spY = 0.012 + hash1(i, 91.3) * 0.022;
            const swF = 0.4 + hash2(i, 12.8) * 0.8, swA = 0.012 + hash1(i, 63.1) * 0.02;
            let pyN = (sy - pt * spY) % 1; if (pyN < 0) pyN += 1;
            const pxN = clamp(sx + Math.sin(pt * swF + i * 2.1) * swA, 0.02, 0.98);
            const tw = 0.5 + 0.5 * Math.sin(pt * (1.5 + sx * 2.5) + i * 4.3);
            ctx.globalAlpha = (0.12 + tw * 0.36) * clamp(DATA.shimmer, 0.25, 1) * pScale * (isDark ? 1 : 0.7);
            ctx.fillText(AMBIENT[i % AMBIENT.length], pxN * vw, pyN * vh);
          }
        }

        const floatStrength = 0.45 + DATA.shimmer * 0.75;
        const levY = DATA.motionSpeed > 0 ? Math.sin(t * 1.15) * 3.8 * floatStrength : 0;
        const levX = DATA.motionSpeed > 0 ? Math.cos(t * 0.75) * 1.4 * floatStrength : 0;
        const isSingleHue = tone !== 'portrait' || !rArr;
        if (isSingleHue) {
          ctx.fillStyle = tone === 'cyanotype'
            ? (isDark ? '#9AE8FF' : '#0E3A5D')
            : tone === 'warm'
              ? (isDark ? '#F5ECE0' : '#241D18')
              : (isDark ? '#FAFAFC' : '#0C0C0E');
        }

        const halfCellW = cellW * 0.5;
        const shimmerGate = 0.38 + DATA.shimmer * 0.62;
        const rateScale = DATA.motionSpeed * (0.45 + DATA.shimmer * 0.9);
        const glowLift = glow * 0.14;
        let lastAlphaStep = -1, lastColorKey = -1;

        for (let i = 0; i < count; i++) {
          const dist = sweepHead - threshArr[i];
          if (dist <= 0) continue;

          const settle = revealRatio >= 1 ? 1 : clamp(dist / 0.058, 0, 1);
          const nx = nxArr[i], ny = nyArr[i], hA = hAArr[i], hB = hBArr[i];
          let lum = lumArr[i], edgeBoost = 0, dxOff = 0, dyOff = 0;

          if (settle < 1) {
            const inv = 1 - settle;
            dyOff = -(inv * inv * inv) * 6.0;
            edgeBoost = inv * 0.45;
          }

          if (DATA.motionSpeed > 0) {
            const hScale = hairArr[i] * floatStrength;
            dxOff += levX + (Math.sin(ny * 7.2 - t * 2.1 + nx * 3.4) * 5.2 + Math.cos(ny * 3.6 + t * 1.35) * 2.4) * hScale;
            dyOff += levY + Math.cos(nx * 5.8 - t * 1.65 + ny * 2.8) * 2.8 * hScale;
          }

          if (DATA.shimmer > 0 && DATA.motionSpeed > 0) {
            const sheen = Math.sin(nx * 5.0 - ny * 3.8 - t * 1.55) * 0.55 + Math.cos(nx * 2.6 + ny * 6.2 + t * 1.05) * 0.45;
            const pulse = Math.sin(t * (2.3 + hA * 3.2) + hB * 6.2831853);
            lum = clamp(lum + (sheen * 0.06 + pulse * 0.042) * DATA.shimmer, 0.03, 1);
          }

          let pEnergy = 0;
          if (DATA.cursorMode !== 'off' && pointer.active) {
            const dx = nx - pointer.x, dy = ny - pointer.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < 0.0324) {
              const d = Math.sqrt(dSq);
              const inf = 1 - smoothstep(0, 0.18, d);
              if (DATA.cursorMode === 'ripple') {
                lum = clamp(lum + Math.sin(d * 54 - elapsed * 8.5) * 0.2 * inf, 0.03, 1);
                if (d > 0.001) { dxOff += (dx / d) * inf * 6.5; dyOff += (dy / d) * inf * 6.5; }
                pEnergy = inf;
              } else {
                lum = clamp(lum + 0.26 * inf, 0.03, 1);
                pEnergy = inf * 0.85;
              }
            }
          }

          if (pointer.clickAge < 1.6) {
            const dx = nx - pointer.clickX, dy = ny - pointer.clickY;
            const d = Math.sqrt(dx * dx + dy * dy);
            const rd = Math.abs(d - pointer.clickAge * 0.76);
            if (rd < 0.07) {
              const rs = (1 - rd / 0.07) * (1 - pointer.clickAge / 1.6);
              lum = clamp(lum + rs * 0.3, 0.04, 1);
              if (d > 0.001) { dxOff += (dx / d) * rs * 5.0; dyOff += (dy / d) * rs * 5.0; }
              if (rs > pEnergy) pEnergy = rs;
            }
          }

          const bIdx = clamp(Math.round(lum * maxBucket), 1, maxBucket);
          const bucket = buckets[bIdx];
          let ch;
          if (settle < 0.65) {
            ch = scramble[Math.abs(Math.floor(elapsed * 24 + hA * 37 + colArr[i] * 0.3 + rowArr[i] * 0.7)) % scramble.length];
          } else if (DATA.motionSpeed > 0 && DATA.shimmer > 0 && bucket.length > 1) {
            const rate = (3.2 + hA * 7.2) * rateScale;
            const accel = pEnergy > 0.1 ? Math.floor(elapsed * 18 * pEnergy) : 0;
            const tick = Math.floor(elapsed * rate + hB * 19) + accel;
            ch = ((hA + hB) * 0.5 < shimmerGate || pEnergy > 0.15) ? bucket[Math.abs(tick) % bucket.length] : bucket[0];
          } else {
            ch = bucket[0];
          }

          if (!ch || ch === ' ') continue;
          const revealAlpha = settle < 1 ? 0.35 + settle * 0.65 : 1;
          const sLum = Math.sqrt(lum);
          const alpha = clamp(clamp(0.46 + sLum * (0.65 + 0.35 * lum) * 0.54, 0, 1) * revealAlpha + edgeBoost * 0.25 + (lum > 0.72 ? glowLift : 0), 0, 1);
          const aStep = Math.round(alpha * 16);
          if (aStep !== lastAlphaStep) { ctx.globalAlpha = aStep / 16; lastAlphaStep = aStep; }

          if (!isSingleHue) {
            const boost = Math.min(0.5, edgeBoost + pEnergy * 0.3);
            let rr, gg, bb;
            if (isDark) {
              const l = 1 + boost * 0.6;
              rr = Math.min(255, Math.round(rArr[i] * l + 42)) & 0xf8;
              gg = Math.min(255, Math.round(gArr[i] * l + 36)) & 0xf8;
              bb = Math.min(255, Math.round(bArr[i] * l + 36)) & 0xf8;
            } else {
              rr = Math.max(12, Math.round(rArr[i] * 0.42)) & 0xf8;
              gg = Math.max(12, Math.round(gArr[i] * 0.38)) & 0xf8;
              bb = Math.max(12, Math.round(bArr[i] * 0.38)) & 0xf8;
            }
            const ck = (rr << 16) | (gg << 8) | bb;
            if (ck !== lastColorKey) { ctx.fillStyle = 'rgb(' + rr + ',' + gg + ',' + bb + ')'; lastColorKey = ck; }
          }

          ctx.fillText(ch, offsetX + colArr[i] * cellW + halfCellW + dxOff, offsetY + rowArr[i] * cellH + dyOff);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      function tick(now) {
        if (!pageVisible) { rafId = 0; return; }
        const dt = lastMs > 0 ? Math.min(0.05, (now - lastMs) / 1000) : 0.016;
        lastMs = now;
        elapsed += dt;
        if (!revealDone) {
          revealElapsed += dt;
          if (revealElapsed >= REVEAL_DURATION) { revealElapsed = REVEAL_DURATION; revealDone = true; }
        }
        if (pointer.clickAge < 2) pointer.clickAge += dt;
        render();
        rafId = requestAnimationFrame(tick);
      }

      document.addEventListener('visibilitychange', function () {
        pageVisible = !document.hidden;
        if (pageVisible) { lastMs = 0; if (!rafId) rafId = requestAnimationFrame(tick); }
        else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      });

      function mapPointer(e) {
        const rect = canvas.getBoundingClientRect();
        return { x: (e.clientX - rect.left - offsetX) / Math.max(1, drawW), y: (e.clientY - rect.top - offsetY) / Math.max(1, drawH) };
      }

      canvas.addEventListener('pointermove', function (e) {
        const p = mapPointer(e);
        pointer.x = p.x; pointer.y = p.y;
        pointer.active = p.x >= -0.05 && p.x <= 1.05 && p.y >= -0.05 && p.y <= 1.05;
      });
      canvas.addEventListener('pointerleave', function () { pointer.active = false; });
      canvas.addEventListener('click', function (e) {
        document.body.classList.add('interacted');
        const p = mapPointer(e);
        pointer.clickX = p.x; pointer.clickY = p.y; pointer.clickAge = 0;
      });
      canvas.addEventListener('dblclick', function () { document.body.classList.add('interacted'); replay(); });
      window.addEventListener('keydown', function (e) { if (e.key === 'r' || e.key === 'R') replay(); });
      window.addEventListener('resize', resize);

      resize();
      if (pageVisible) rafId = requestAnimationFrame(tick);
    })();
  </script>
</body>
</html>`;
}
