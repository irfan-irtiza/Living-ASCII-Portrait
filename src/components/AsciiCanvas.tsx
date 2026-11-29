import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { AsciiSettings, PointerField, ThemeMode } from '../types/ascii';
import {
  CHARSETS,
  clamp,
  computeEffectiveDensity,
  computePortraitGridDimensions,
  PORTRAIT_CROP_HEIGHT,
  PORTRAIT_CROP_TOP,
  prepareActiveGrid,
  renderAsciiToText,
  sampleLuminanceGrid,
  SCRAMBLE_GLYPHS,
  smoothstep,
  type PreparedActiveGrid,
  type SampledGrid,
} from '../utils/asciiEngine';

export interface AsciiCanvasHandle {
  replay: () => void;
  getAsciiText: () => string;
  exportPngDataUrl: () => string | null;
  getSampledGrid: () => SampledGrid | null;
  getCanvasElement: () => HTMLCanvasElement | null;
}

interface AsciiCanvasProps {
  imageSrc: string;
  settings: AsciiSettings;
  theme: ThemeMode;
  isPaused: boolean;
  compareMode?: boolean;
  skipIntro?: boolean;
  onRevealStateChange?: (state: 'loading' | 'revealing' | 'revealed' | 'error') => void;
  onGridMetrics?: (metrics: { cols: number; rows: number }) => void;
}

const REVEAL_DURATION_SEC = 2.65;
const AMBIENT_GLYPHS = ".,'*+:";
const AMBIENT_COUNT = 34;

// Precomputed deterministic ambient speck parameters (zero per-frame hashing)
const AMBIENT_SEEDS = Array.from({ length: AMBIENT_COUNT }, (_, i) => {
  const h1 = (a: number, b: number) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const h2 = (a: number, b: number) => {
    const n = Math.sin(a * 269.5 + b * 183.3) * 19453.7321;
    return n - Math.floor(n);
  };
  const seedX = h1(i * 3.1, 17.4);
  return {
    seedX,
    seedY: h2(i * 5.7, 41.2),
    speedY: 0.012 + h1(i, 91.3) * 0.022,
    swayFreq: 0.4 + h2(i, 12.8) * 0.8,
    swayAmp: 0.012 + h1(i, 63.1) * 0.02,
    twinkleFreq: 1.5 + seedX * 2.5,
    phaseA: i * 2.1,
    phaseB: i * 4.3,
    char: AMBIENT_GLYPHS[i % AMBIENT_GLYPHS.length],
  };
});

function easeRevealSweep(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * 0.86 + (-(Math.cos(Math.PI * t) - 1) / 2) * 0.14;
}

function getTargetDpr(viewportW: number, quality: AsciiSettings['quality']): number {
  const nativeDpr = window.devicePixelRatio || 1;
  if (quality === 'eco') return 1;
  if (quality === 'ultra') return Math.min(nativeDpr, 2);
  return viewportW < 640 ? Math.min(nativeDpr, 1.5) : Math.min(nativeDpr, 2);
}

export const AsciiCanvas = forwardRef<AsciiCanvasHandle, AsciiCanvasProps>(
  function AsciiCanvas(
    {
      imageSrc,
      settings,
      theme,
      isPaused,
      compareMode = false,
      skipIntro = false,
      onRevealStateChange,
      onGridMetrics,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

    const [status, setStatus] = useState<'loading' | 'revealing' | 'revealed' | 'error'>(
      'loading'
    );
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [compareSplit, setCompareSplit] = useState(50);

    // Keep latest props in refs so the rAF loop never tears down unnecessarily
    const settingsRef = useRef(settings);
    const themeRef = useRef(theme);
    const isPausedRef = useRef(isPaused);
    const compareModeRef = useRef(compareMode);
    const compareSplitRef = useRef(compareSplit);
    const isDraggingSplitRef = useRef(false);
    const onRevealStateChangeRef = useRef(onRevealStateChange);
    const onGridMetricsRef = useRef(onGridMetrics);

    settingsRef.current = settings;
    themeRef.current = theme;
    isPausedRef.current = isPaused;
    compareModeRef.current = compareMode;
    compareSplitRef.current = compareSplit;
    onRevealStateChangeRef.current = onRevealStateChange;
    onGridMetricsRef.current = onGridMetrics;

    // Source image element & downscaled pixel buffer
    const sourceImageRef = useRef<HTMLImageElement | null>(null);
    const imagePixelsRef = useRef<{
      rgba: Uint8ClampedArray;
      width: number;
      height: number;
    } | null>(null);

    // Cached sampled grid, precomputed active-cell typed arrays & layout geometry
    const gridRef = useRef<SampledGrid | null>(null);
    const activeGridRef = useRef<PreparedActiveGrid | null>(null);
    const layoutRef = useRef({
      viewportW: 1280,
      viewportH: 800,
      cols: 122,
      rows: 100,
      cellW: 6,
      cellH: 10,
      offsetX: 0,
      offsetY: 0,
      drawW: 732,
      drawH: 1000,
    });

    // Animation timing state
    const animRef = useRef({
      elapsedSec: 0,
      revealElapsedSec: skipIntro ? REVEAL_DURATION_SEC : 0,
      revealDone: skipIntro,
      lastFrameMs: 0,
    });

    const pointerRef = useRef<PointerField>({
      x: 0.5,
      y: 0.5,
      active: false,
      clickX: 0.5,
      clickY: 0.5,
      clickAgeSec: 99,
    });

    const updateStatus = useCallback(
      (next: 'loading' | 'revealing' | 'revealed' | 'error') => {
        setStatus(next);
        onRevealStateChangeRef.current?.(next);
      },
      []
    );

    // Resample image into ASCII luminance grid + flat active-cell typed arrays
    const rebuildGrid = useCallback(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      const pixels = imagePixelsRef.current;
      if (!container || !canvas || !pixels) return;

      const rect = container.getBoundingClientRect();
      const viewportW = Math.max(280, Math.floor(rect.width));
      const viewportH = Math.max(280, Math.floor(rect.height));

      const currentSettings = settingsRef.current;
      const dpr = getTargetDpr(viewportW, currentSettings.quality);
      const targetW = Math.floor(viewportW * dpr);
      const targetH = Math.floor(viewportH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const effectiveDensity = computeEffectiveDensity(
        currentSettings.density,
        viewportW,
        currentSettings.quality
      );
      const dims = computePortraitGridDimensions(
        viewportW,
        viewportH,
        pixels.width,
        pixels.height,
        effectiveDensity,
        currentSettings.zoom
      );

      layoutRef.current = {
        viewportW,
        viewportH,
        ...dims,
      };

      const sampled = sampleLuminanceGrid(
        pixels.rgba,
        pixels.width,
        pixels.height,
        dims.cols,
        dims.rows,
        currentSettings,
        themeRef.current
      );

      gridRef.current = sampled;
      activeGridRef.current = prepareActiveGrid(sampled);
      onGridMetricsRef.current?.({ cols: sampled.cols, rows: sampled.rows });
    }, []);

    // High-performance zero-allocation frame renderer
    const drawFrame = useCallback((forceFullReveal = false) => {
      const canvas = canvasRef.current;
      const active = activeGridRef.current;
      if (!canvas || !active) return;

      let ctx = ctxRef.current;
      if (!ctx) {
        ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctxRef.current = ctx;
      }

      const { viewportW, viewportH, cellW, cellH, offsetX, offsetY, drawW, drawH } =
        layoutRef.current;
      const dpr = canvas.width / Math.max(1, viewportW);

      ctx.save();
      ctx.scale(dpr, dpr);

      const isDark = themeRef.current === 'dark';
      const currentSettings = settingsRef.current;
      const tone = currentSettings.tone;

      // 1. Studio backdrop fill
      if (isDark) {
        ctx.fillStyle = tone === 'cyanotype' ? '#04080D' : '#050505';
      } else {
        ctx.fillStyle = tone === 'cyanotype' ? '#F3F7FA' : '#F7F7F5';
      }
      ctx.fillRect(0, 0, viewportW, viewportH);

      // 2. Subtle atmospheric studio key-light halo behind the portrait
      const glowStrength = currentSettings.glow;
      if (glowStrength > 0.02) {
        const cx = offsetX + drawW * 0.5;
        const cy = offsetY + drawH * 0.45;
        const radius = Math.max(drawW, drawH) * 0.62;
        const grad = ctx.createRadialGradient(cx, cy, radius * 0.04, cx, cy, radius);
        if (isDark) {
          if (tone === 'cyanotype') {
            grad.addColorStop(0, `rgba(42, 148, 212, ${(0.16 * glowStrength).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(18, 62, 98, ${(0.07 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(4, 8, 13, 0)');
          } else if (tone === 'warm') {
            grad.addColorStop(0, `rgba(218, 188, 152, ${(0.13 * glowStrength).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(110, 86, 62, ${(0.05 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(5, 5, 5, 0)');
          } else if (tone === 'portrait') {
            grad.addColorStop(0, `rgba(210, 110, 110, ${(0.14 * glowStrength).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(96, 42, 48, ${(0.05 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(5, 5, 5, 0)');
          } else {
            grad.addColorStop(0, `rgba(235, 238, 248, ${(0.12 * glowStrength).toFixed(3)})`);
            grad.addColorStop(0.52, `rgba(120, 126, 140, ${(0.045 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(5, 5, 5, 0)');
          }
        } else {
          if (tone === 'cyanotype') {
            grad.addColorStop(0, `rgba(186, 222, 245, ${(0.28 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(243, 247, 250, 0)');
          } else {
            grad.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * glowStrength).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(247, 247, 245, 0)');
          }
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewportW, viewportH);
      }

      const fontSize = Math.max(6, cellH * 1.12);
      ctx.font = `${isDark ? '700' : '600'} ${fontSize.toFixed(2)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';

      const revealRatio = forceFullReveal
        ? 1
        : animRef.current.revealDone
          ? 1
          : easeRevealSweep(animRef.current.revealElapsedSec / REVEAL_DURATION_SEC);

      const sweepHead = revealRatio * 1.12;
      const timeSec = animRef.current.elapsedSec;
      const motionSpeed = currentSettings.motionSpeed;
      const shimmer = currentSettings.shimmer;
      const cursorMode = currentSettings.cursorMode;
      const t = timeSec * motionSpeed;
      const pointer = pointerRef.current;

      // 3. Ambient floating dust specks in the dark void
      if (revealRatio > 0.08 && shimmer > 0.05) {
        const particleAlphaScale = Math.min(1, (revealRatio - 0.08) / 0.35);
        const pt = timeSec * Math.max(0.25, motionSpeed);
        const shimmerClamp = clamp(shimmer, 0.25, 1);
        const speckCount = currentSettings.quality === 'eco' ? 18 : AMBIENT_COUNT;

        ctx.fillStyle = isDark
          ? tone === 'cyanotype'
            ? '#9FE4FF'
            : tone === 'warm'
              ? '#EFE5D6'
              : '#EBEBF0'
          : tone === 'cyanotype'
            ? '#164266'
            : '#18181C';

        for (let i = 0; i < speckCount; i++) {
          const s = AMBIENT_SEEDS[i];
          let pyN = (s.seedY - pt * s.speedY) % 1;
          if (pyN < 0) pyN += 1;
          const pxN = clamp(s.seedX + Math.sin(pt * s.swayFreq + s.phaseA) * s.swayAmp, 0.02, 0.98);
          const twinkle = 0.5 + 0.5 * Math.sin(pt * s.twinkleFreq + s.phaseB);
          const pa = (0.12 + twinkle * 0.36) * shimmerClamp * particleAlphaScale * (isDark ? 1 : 0.7);
          ctx.globalAlpha = pa;
          ctx.fillText(s.char, pxN * viewportW, pyN * viewportH);
        }
      }

      // 4. Portrait active cells (flat typed arrays, zero per-cell allocations)
      const charset = CHARSETS[currentSettings.charset] ?? CHARSETS.classic;
      const buckets = charset.buckets;
      const maxBucketIdx = buckets.length - 1;
      const scrambleLen = SCRAMBLE_GLYPHS.length;

      const floatStrength = 0.45 + shimmer * 0.75;
      const levitateY = motionSpeed > 0 ? Math.sin(t * 1.15) * 3.8 * floatStrength : 0;
      const levitateX = motionSpeed > 0 ? Math.cos(t * 0.75) * 1.4 * floatStrength : 0;

      const pointerActive = cursorMode !== 'off' && pointer.active && !compareModeRef.current;
      const pointerX = pointer.x;
      const pointerY = pointer.y;
      const clickActive = pointer.clickAgeSec >= 0 && pointer.clickAgeSec < 1.6;
      const clickX = pointer.clickX;
      const clickY = pointer.clickY;
      const clickRingRadius = pointer.clickAgeSec * 0.76;
      const clickFade = clickActive ? 1 - pointer.clickAgeSec / 1.6 : 0;

      const isSingleHue = tone !== 'portrait';
      if (isSingleHue) {
        if (tone === 'cyanotype') {
          ctx.fillStyle = isDark ? '#9AE8FF' : '#0E3A5D';
        } else if (tone === 'warm') {
          ctx.fillStyle = isDark ? '#F5ECE0' : '#241D18';
        } else {
          ctx.fillStyle = isDark ? '#FAFAFC' : '#0C0C0E';
        }
      }

      const {
        count,
        col: colArr,
        row: rowArr,
        nx: nxArr,
        ny: nyArr,
        baseLum: lumArr,
        threshold: threshArr,
        hairMask: hairArr,
        hashA: hashAArr,
        hashB: hashBArr,
        r: rArr,
        g: gArr,
        b: bArr,
      } = active;

      const halfCellW = cellW * 0.5;
      const shimmerGate = 0.38 + shimmer * 0.62;
      const rateScale = motionSpeed * (0.45 + shimmer * 0.9);
      const glowAlphaLift = glowStrength * 0.14;
      let lastAlphaStep = -1;
      let lastColorKey = -1;

      for (let i = 0; i < count; i++) {
        const localRevealDist = sweepHead - threshArr[i];
        if (localRevealDist <= 0) continue;

        const settleRatio = revealRatio >= 1 ? 1 : clamp(localRevealDist / 0.058, 0, 1);
        const nx = nxArr[i];
        const ny = nyArr[i];
        const hA = hashAArr[i];
        const hB = hashBArr[i];
        let lum = lumArr[i];
        let edgeBoost = 0;
        let dxOff = 0;
        let dyOff = 0;

        if (settleRatio < 1) {
          const inv = 1 - settleRatio;
          dyOff = -(inv * inv * inv) * 6.0;
          edgeBoost = inv * 0.45;
        }

        if (motionSpeed > 0) {
          const hMask = hairArr[i];
          if (hMask > 0.001) {
            const hScale = hMask * floatStrength;
            dxOff +=
              levitateX +
              (Math.sin(ny * 7.2 - t * 2.1 + nx * 3.4) * 5.2 +
                Math.cos(ny * 3.6 + t * 1.35) * 2.4) *
                hScale;
            dyOff +=
              levitateY + Math.cos(nx * 5.8 - t * 1.65 + ny * 2.8) * 2.8 * hScale;
          } else {
            dxOff += levitateX;
            dyOff += levitateY;
          }
        }

        if (shimmer > 0 && motionSpeed > 0) {
          const sheenWave =
            Math.sin(nx * 5.0 - ny * 3.8 - t * 1.55) * 0.55 +
            Math.cos(nx * 2.6 + ny * 6.2 + t * 1.05) * 0.45;
          const microPulse = Math.sin(t * (2.3 + hA * 3.2) + hB * 6.2831853);
          lum = clamp(lum + (sheenWave * 0.06 + microPulse * 0.042) * shimmer, 0.03, 1);
        }

        let pointerEnergy = 0;
        if (pointerActive) {
          const pdx = nx - pointerX;
          const pdy = ny - pointerY;
          const distSq = pdx * pdx + pdy * pdy;
          if (distSq < 0.0324) {
            const dist = Math.sqrt(distSq);
            const influence = 1 - smoothstep(0, 0.18, dist);
            if (cursorMode === 'ripple') {
              const wave = Math.sin(dist * 54 - timeSec * 8.5);
              lum = clamp(lum + wave * 0.2 * influence, 0.03, 1);
              if (dist > 0.001) {
                const push = (influence * 6.5) / dist;
                dxOff += pdx * push;
                dyOff += pdy * push;
              }
              pointerEnergy = influence;
            } else {
              lum = clamp(lum + 0.26 * influence, 0.03, 1);
              pointerEnergy = influence * 0.85;
            }
          }
        }

        if (clickActive) {
          const cdx = nx - clickX;
          const cdy = ny - clickY;
          const dist = Math.sqrt(cdx * cdx + cdy * cdy);
          const ringDist = Math.abs(dist - clickRingRadius);
          if (ringDist < 0.07) {
            const ringStrength = (1 - ringDist / 0.07) * clickFade;
            lum = clamp(lum + ringStrength * 0.3, 0.04, 1);
            if (dist > 0.001) {
              const push = (ringStrength * 5.0) / dist;
              dxOff += cdx * push;
              dyOff += cdy * push;
            }
            if (ringStrength > pointerEnergy) pointerEnergy = ringStrength;
          }
        }

        const bucketIdx = clamp(Math.round(lum * maxBucketIdx), 1, maxBucketIdx);
        const bucket = buckets[bucketIdx];

        let ch: string;
        if (settleRatio < 0.65) {
          const scrambleTick = Math.floor(
            timeSec * 24 + hA * 37 + colArr[i] * 0.3 + rowArr[i] * 0.7
          );
          ch = SCRAMBLE_GLYPHS[Math.abs(scrambleTick) % scrambleLen];
        } else if (motionSpeed > 0 && shimmer > 0 && bucket.length > 1) {
          const cellRate = (3.2 + hA * 7.2) * rateScale;
          const pointerAccel = pointerEnergy > 0.1 ? Math.floor(timeSec * 18 * pointerEnergy) : 0;
          const tick = Math.floor(timeSec * cellRate + hB * 19) + pointerAccel;
          if ((hA + hB) * 0.5 < shimmerGate || pointerEnergy > 0.15) {
            ch = bucket[Math.abs(tick) % bucket.length];
          } else {
            ch = bucket[0];
          }
        } else {
          ch = bucket[0];
        }

        if (ch === ' ') continue;

        const revealAlpha = settleRatio < 1 ? 0.35 + settleRatio * 0.65 : 1;
        // Fast approximation of lum^0.72 avoids Math.pow per cell: sqrt(lum) * (0.65 + 0.35*lum)
        const sqrtLum = Math.sqrt(lum);
        const baseAlpha = clamp(0.46 + sqrtLum * (0.65 + 0.35 * lum) * 0.54, 0, 1);
        const highlightBoost = Math.min(0.5, edgeBoost + pointerEnergy * 0.3);
        const alpha = clamp(
          baseAlpha * revealAlpha + edgeBoost * 0.25 + (lum > 0.72 ? glowAlphaLift : 0),
          0,
          1
        );

        // Quantize globalAlpha to 16 steps for fast batched canvas state
        const alphaStep = Math.round(alpha * 16);
        if (alphaStep !== lastAlphaStep) {
          ctx.globalAlpha = alphaStep / 16;
          lastAlphaStep = alphaStep;
        }

        if (!isSingleHue) {
          const r = rArr[i];
          const g = gArr[i];
          const b = bArr[i];
          let rr: number;
          let gg: number;
          let bb: number;
          if (isDark) {
            const lift = 1 + highlightBoost * 0.6;
            rr = Math.min(255, Math.round(r * lift + 42)) & 0xf8;
            gg = Math.min(255, Math.round(g * lift + 36)) & 0xf8;
            bb = Math.min(255, Math.round(b * lift + 36)) & 0xf8;
          } else {
            rr = Math.max(12, Math.round(r * 0.42)) & 0xf8;
            gg = Math.max(12, Math.round(g * 0.38)) & 0xf8;
            bb = Math.max(12, Math.round(b * 0.38)) & 0xf8;
          }
          const colorKey = (rr << 16) | (gg << 8) | bb;
          if (colorKey !== lastColorKey) {
            ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
            lastColorKey = colorKey;
          }
        }

        const drawX = offsetX + colArr[i] * cellW + halfCellW + dxOff;
        const drawY = offsetY + rowArr[i] * cellH + dyOff;
        ctx.fillText(ch, drawX, drawY);
      }

      ctx.globalAlpha = 1;

      // 5. Interactive Original vs. ASCII Compare split overlay (pixel-aligned 1:1)
      if (compareModeRef.current && sourceImageRef.current && !forceFullReveal) {
        const img = sourceImageRef.current;
        const splitX = (compareSplitRef.current / 100) * viewportW;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, viewportH);
        ctx.clip();

        ctx.fillStyle = isDark ? '#050505' : '#F7F7F5';
        ctx.fillRect(0, 0, splitX, viewportH);

        const srcY = img.naturalHeight * PORTRAIT_CROP_TOP;
        const srcH = img.naturalHeight * PORTRAIT_CROP_HEIGHT;
        ctx.drawImage(
          img,
          0,
          srcY,
          img.naturalWidth,
          srcH,
          offsetX,
          offsetY,
          drawW,
          drawH
        );
        ctx.restore();

        // Crisp hairline divider + tactile grip pill drawn cleanly on canvas
        ctx.save();
        ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.85)' : 'rgba(12, 12, 14, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, viewportH);
        ctx.stroke();

        const handleY = viewportH * 0.5;
        ctx.fillStyle = isDark ? '#0E0E10' : '#FFFFFF';
        ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.8)' : 'rgba(12, 12, 14, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(splitX, handleY, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle left/right chevron ticks inside the handle
        ctx.strokeStyle = isDark ? '#FFFFFF' : '#0C0C0E';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(splitX - 3.5, handleY - 4);
        ctx.lineTo(splitX - 7, handleY);
        ctx.lineTo(splitX - 3.5, handleY + 4);
        ctx.moveTo(splitX + 3.5, handleY - 4);
        ctx.lineTo(splitX + 7, handleY);
        ctx.lineTo(splitX + 3.5, handleY + 4);
        ctx.stroke();

        // Clean monochrome corner labels inside the split
        ctx.font = '600 11px "Inter", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        if (splitX > 92) {
          ctx.textAlign = 'left';
          ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.88)' : 'rgba(12, 12, 14, 0.85)';
          ctx.fillText('ORIGINAL', Math.max(16, offsetX + 12), viewportH - 80);
        }
        if (viewportW - splitX > 92) {
          ctx.textAlign = 'right';
          ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.88)' : 'rgba(12, 12, 14, 0.85)';
          ctx.fillText('LIVING ASCII', Math.min(viewportW - 16, offsetX + drawW - 12), viewportH - 80);
        }
        ctx.restore();
      }

      ctx.restore();
    }, []);

    const replay = useCallback(() => {
      animRef.current.revealElapsedSec = 0;
      animRef.current.revealDone = false;
      pointerRef.current.clickAgeSec = 99;
      updateStatus('revealing');
    }, [updateStatus]);

    useImperativeHandle(
      ref,
      () => ({
        replay,
        getAsciiText: () => {
          if (!gridRef.current) return '';
          return renderAsciiToText(gridRef.current, settingsRef.current.charset);
        },
        exportPngDataUrl: () => {
          drawFrame(true);
          return canvasRef.current?.toDataURL('image/png') ?? null;
        },
        getSampledGrid: () => gridRef.current,
        getCanvasElement: () => canvasRef.current,
      }),
      [drawFrame, replay]
    );

    // Load portrait image whenever imageSrc changes
    useEffect(() => {
      let cancelled = false;
      updateStatus('loading');
      setErrorMessage(null);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';

      img.onload = () => {
        if (cancelled) return;
        sourceImageRef.current = img;

        const maxSide = 560;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const offscreen = document.createElement('canvas');
        offscreen.width = w;
        offscreen.height = h;
        const offCtx = offscreen.getContext('2d', { willReadFrequently: true });
        if (!offCtx) {
          setErrorMessage('Could not initialize image sampler.');
          updateStatus('error');
          return;
        }
        offCtx.drawImage(img, 0, 0, w, h);
        const data = offCtx.getImageData(0, 0, w, h).data;

        imagePixelsRef.current = { rgba: data, width: w, height: h };
        rebuildGrid();

        if (skipIntro || settingsRef.current.motionSpeed === 0) {
          animRef.current.revealElapsedSec = REVEAL_DURATION_SEC;
          animRef.current.revealDone = true;
          updateStatus('revealed');
        } else {
          animRef.current.revealElapsedSec = 0;
          animRef.current.revealDone = false;
          updateStatus('revealing');
        }
        drawFrame();
      };

      img.onerror = () => {
        if (cancelled) return;
        setErrorMessage('Could not load photo. Try uploading a different image.');
        updateStatus('error');
      };

      img.src = imageSrc;

      return () => {
        cancelled = true;
      };
    }, [imageSrc, rebuildGrid, drawFrame, skipIntro, updateStatus]);

    // Rebuild sampled grid whenever grading, density, zoom, quality, or theme changes
    useEffect(() => {
      if (!imagePixelsRef.current) return;
      rebuildGrid();
      drawFrame();
    }, [
      settings.density,
      settings.contrast,
      settings.exposure,
      settings.vignette,
      settings.zoom,
      settings.quality,
      settings.charset,
      settings.tone,
      settings.glow,
      theme,
      rebuildGrid,
      drawFrame,
    ]);

    // Redraw immediately when toggling compareMode or moving split while paused
    useEffect(() => {
      if (!activeGridRef.current) return;
      drawFrame();
    }, [compareMode, compareSplit, drawFrame]);

    // Observe container resize
    useEffect(() => {
      const container = containerRef.current;
      if (!container || typeof ResizeObserver === 'undefined') return;

      const observer = new ResizeObserver(() => {
        rebuildGrid();
        drawFrame();
      });
      observer.observe(container);
      return () => observer.disconnect();
    }, [rebuildGrid, drawFrame]);

    // Main living animation loop with automatic background-tab pause
    useEffect(() => {
      let rafId = 0;
      let isPageVisible = typeof document === 'undefined' ? true : !document.hidden;

      const tick = (nowMs: number) => {
        if (!isPageVisible) {
          rafId = 0;
          return;
        }

        const dt =
          animRef.current.lastFrameMs > 0
            ? Math.min(0.05, (nowMs - animRef.current.lastFrameMs) / 1000)
            : 0.016;
        animRef.current.lastFrameMs = nowMs;

        if (!isPausedRef.current && activeGridRef.current) {
          animRef.current.elapsedSec += dt;

          if (!animRef.current.revealDone) {
            animRef.current.revealElapsedSec += dt;
            if (animRef.current.revealElapsedSec >= REVEAL_DURATION_SEC) {
              animRef.current.revealElapsedSec = REVEAL_DURATION_SEC;
              animRef.current.revealDone = true;
              updateStatus('revealed');
            }
          }

          if (pointerRef.current.clickAgeSec < 2.0) {
            pointerRef.current.clickAgeSec += dt;
          }

          drawFrame();
        }

        rafId = window.requestAnimationFrame(tick);
      };

      const handleVisibilityChange = () => {
        isPageVisible = !document.hidden;
        if (isPageVisible) {
          animRef.current.lastFrameMs = 0;
          if (rafId === 0) {
            rafId = window.requestAnimationFrame(tick);
          }
        } else if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      if (isPageVisible) {
        rafId = window.requestAnimationFrame(tick);
      }

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
        }
      };
    }, [drawFrame, updateStatus]);

    // Pointer interaction handlers
    const updatePointerCoords = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const { offsetX, offsetY, drawW, drawH } = layoutRef.current;
      const nx = (clientX - rect.left - offsetX) / Math.max(1, drawW);
      const ny = (clientY - rect.top - offsetY) / Math.max(1, drawH);
      return { nx, ny, pctX: clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 100, 4, 96) };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!compareModeRef.current) return;
      isDraggingSplitRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      const coords = updatePointerCoords(e.clientX, e.clientY);
      if (coords) {
        compareSplitRef.current = coords.pctX;
        setCompareSplit(coords.pctX);
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDraggingSplitRef.current) return;
      isDraggingSplitRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const coords = updatePointerCoords(e.clientX, e.clientY);
      if (!coords) return;

      if (compareModeRef.current) {
        if (isDraggingSplitRef.current) {
          compareSplitRef.current = coords.pctX;
          setCompareSplit(coords.pctX);
        }
        return;
      }

      pointerRef.current.x = coords.nx;
      pointerRef.current.y = coords.ny;
      pointerRef.current.active =
        coords.nx >= -0.05 && coords.nx <= 1.05 && coords.ny >= -0.05 && coords.ny <= 1.05;
    };

    const handlePointerLeave = () => {
      pointerRef.current.active = false;
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (compareModeRef.current) return;
      const coords = updatePointerCoords(e.clientX, e.clientY);
      if (!coords) return;
      pointerRef.current.clickX = coords.nx;
      pointerRef.current.clickY = coords.ny;
      pointerRef.current.clickAgeSec = 0;
    };

    return (
      <div
        ref={containerRef}
        data-testid="ascii-stage"
        data-reveal-state={status}
        data-theme={theme}
        data-compare-mode={compareMode ? 'true' : 'false'}
        className="relative h-full w-full overflow-hidden bg-[#F7F7F5] dark:bg-[#050505] transition-colors duration-300"
      >
        <canvas
          ref={canvasRef}
          data-testid="ascii-canvas"
          role="img"
          aria-label="Living ASCII Portrait animated canvas. Click to create a ripple or double-click to replay the cascade reveal."
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleCanvasClick}
          onDoubleClick={compareMode ? undefined : replay}
          className={`block h-full w-full touch-none select-none ${
            compareMode ? 'cursor-ew-resize' : 'cursor-pointer'
          }`}
        />

        {compareMode && (
          <input
            type="range"
            min={4}
            max={96}
            step={1}
            value={Math.round(compareSplit)}
            onChange={(e) => {
              const val = Number(e.target.value);
              compareSplitRef.current = val;
              setCompareSplit(val);
            }}
            aria-label="Compare original photo and ASCII portrait"
            className="sr-only"
          />
        )}

        {status === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="font-mono text-xs tracking-wide text-neutral-500 dark:text-neutral-400">
              Sampling portrait…
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-sm rounded-xl border border-neutral-200 bg-white p-6 text-center dark:border-neutral-800 dark:bg-[#0E0E10]">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                Portrait unavailable
              </p>
              <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                {errorMessage ?? 'Unable to render portrait.'}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
