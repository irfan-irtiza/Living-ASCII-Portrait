import { RotateCcw, X } from 'lucide-react';
import type { AsciiSettings, CharsetId, CursorMode, QualityMode, ToneMode } from '../types/ascii';
import { CHARSETS } from '../utils/asciiEngine';

interface CustomizeDrawerProps {
  settings: AsciiSettings;
  onUpdateSettings: (patch: Partial<AsciiSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}

const CHARSET_LIST: CharsetId[] = ['classic', 'editorial', 'minimal', 'blocks'];
const TONE_OPTIONS: { id: ToneMode; label: string }[] = [
  { id: 'monochrome', label: 'Mono' },
  { id: 'warm', label: 'Warm' },
  { id: 'portrait', label: 'Tint' },
  { id: 'cyanotype', label: 'Cyan' },
];
const CURSOR_OPTIONS: { id: CursorMode; label: string }[] = [
  { id: 'ripple', label: 'Ripple' },
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'off', label: 'Off' },
];
const QUALITY_OPTIONS: { id: QualityMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'eco', label: 'Eco' },
  { id: 'ultra', label: 'Ultra' },
];

export function CustomizeDrawer({
  settings,
  onUpdateSettings,
  onReset,
  onClose,
}: CustomizeDrawerProps) {
  return (
    <aside
      aria-label="Customize ASCII portrait"
      className="animate-panel-enter fixed inset-x-0 bottom-0 z-30 flex max-h-[72vh] flex-col border-t border-neutral-200 bg-white/95 backdrop-blur-xl transition-colors duration-300 dark:border-neutral-800 dark:bg-[#0B0B0D]/95 sm:inset-x-auto sm:top-14 sm:right-0 sm:bottom-0 sm:max-h-none sm:w-80 sm:border-t-0 sm:border-l"
    >
      <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
        <div>
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
            Customize
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Changes save automatically offline
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customize panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white dark:focus-visible:outline-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Character Set */}
        <section>
          <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Character Set
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
            {CHARSET_LIST.map((id) => {
              const active = settings.charset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ charset: id })}
                  aria-pressed={active}
                  className={`h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {CHARSETS[id].label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {CHARSETS[settings.charset].description}
          </p>
        </section>

        {/* Tone */}
        <section>
          <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Ink Tone
          </span>
          <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
            {TONE_OPTIONS.map((opt) => {
              const active = settings.tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ tone: opt.id })}
                  aria-pressed={active}
                  className={`h-7 whitespace-nowrap rounded-md px-1.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        <hr className="border-neutral-200 dark:border-neutral-800" />

        {/* Optics & Framing Sliders */}
        <section className="space-y-2.5">
          <SliderControl
            id="slider-density"
            label="Resolution"
            valueLabel={`${settings.density} cols`}
            min={70}
            max={180}
            step={2}
            value={settings.density}
            onChange={(density) => onUpdateSettings({ density })}
          />
          <SliderControl
            id="slider-zoom"
            label="Portrait Scale"
            valueLabel={`${Math.round(settings.zoom * 100)}%`}
            min={0.85}
            max={1.3}
            step={0.05}
            value={settings.zoom}
            onChange={(zoom) => onUpdateSettings({ zoom })}
          />
          <SliderControl
            id="slider-contrast"
            label="Contrast"
            valueLabel={`${Math.round(settings.contrast * 100)}%`}
            min={0.6}
            max={2.2}
            step={0.04}
            value={settings.contrast}
            onChange={(contrast) => onUpdateSettings({ contrast })}
          />
          <SliderControl
            id="slider-exposure"
            label="Exposure"
            valueLabel={`${settings.exposure >= 0 ? '+' : ''}${Math.round(settings.exposure * 100)}`}
            min={-0.35}
            max={0.35}
            step={0.01}
            value={settings.exposure}
            onChange={(exposure) => onUpdateSettings({ exposure })}
          />
          <SliderControl
            id="slider-vignette"
            label="Studio Vignette"
            valueLabel={`${Math.round(settings.vignette * 100)}%`}
            min={0}
            max={1}
            step={0.02}
            value={settings.vignette}
            onChange={(vignette) => onUpdateSettings({ vignette })}
          />
          <SliderControl
            id="slider-glow"
            label="Studio Glow"
            valueLabel={`${Math.round(settings.glow * 100)}%`}
            min={0}
            max={1}
            step={0.05}
            value={settings.glow}
            onChange={(glow) => onUpdateSettings({ glow })}
          />
        </section>

        <hr className="border-neutral-200 dark:border-neutral-800" />

        {/* Motion, Interaction & Device Mode */}
        <section className="space-y-2.5">
          <SliderControl
            id="slider-motion"
            label="Living Tempo"
            valueLabel={`${settings.motionSpeed.toFixed(1)}×`}
            min={0}
            max={2}
            step={0.1}
            value={settings.motionSpeed}
            onChange={(motionSpeed) => onUpdateSettings({ motionSpeed })}
          />
          <SliderControl
            id="slider-shimmer"
            label="Shimmer Depth"
            valueLabel={`${Math.round(settings.shimmer * 100)}%`}
            min={0}
            max={1}
            step={0.05}
            value={settings.shimmer}
            onChange={(shimmer) => onUpdateSettings({ shimmer })}
          />

          <div>
            <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Pointer Field
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
              {CURSOR_OPTIONS.map((opt) => {
                const active = settings.cursorMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ cursorMode: opt.id })}
                    aria-pressed={active}
                    className={`h-7 whitespace-nowrap rounded-md px-2 text-xs font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Device Optimization
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
              {QUALITY_OPTIONS.map((opt) => {
                const active = settings.quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ quality: opt.id })}
                    aria-pressed={active}
                    className={`h-7 whitespace-nowrap rounded-md px-2 text-xs font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <div className="border-t border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-transparent px-4 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white dark:focus-visible:outline-white"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset to Defaults</span>
        </button>
      </div>
    </aside>
  );
}

interface SliderControlProps {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function SliderControl({
  id,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: SliderControlProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-medium text-neutral-700 dark:text-neutral-300"
        >
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider mt-1"
      />
    </div>
  );
}
