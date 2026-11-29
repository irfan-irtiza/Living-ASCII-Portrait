import { useRef, useState } from 'react';
import { Check, ImageUp, Trash2, X } from 'lucide-react';
import type { CustomImageSource, SavedPreset } from '../types/ascii';
import { CHARSETS } from '../utils/asciiEngine';
import { compressUploadedImage } from '../utils/imageUpload';

interface PresetsDrawerProps {
  builtInPresets: SavedPreset[];
  userPresets: SavedPreset[];
  customImage: CustomImageSource | null;
  storageNotice: string | null;
  onDismissNotice: () => void;
  onSavePreset: (name: string) => { ok: boolean; error?: string };
  onApplyPreset: (preset: SavedPreset) => void;
  onDeletePreset: (presetId: string) => void;
  onUploadCustomImage: (image: CustomImageSource | null) => void;
  onClose: () => void;
}

export function PresetsDrawer({
  builtInPresets,
  userPresets,
  customImage,
  storageNotice,
  onDismissNotice,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onUploadCustomImage,
  onClose,
}: PresetsDrawerProps) {
  const [presetName, setPresetName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onSavePreset(presetName);
    if (!result.ok) {
      setFormError(result.error ?? 'Could not save preset.');
      return;
    }
    setFormError(null);
    setPresetName('');
  };

  const handleApply = (preset: SavedPreset) => {
    onApplyPreset(preset);
    setAppliedId(preset.id);
    window.setTimeout(() => {
      setAppliedId((prev) => (prev === preset.id ? null : prev));
    }, 1200);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose a JPEG, PNG, or WebP image.');
      return;
    }

    try {
      setUploadError(null);
      const dataUrl = await compressUploadedImage(file);
      onUploadCustomImage({
        name: file.name.replace(/\.[^.]+$/, '') || 'Custom Portrait',
        dataUrl,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  return (
    <aside
      aria-label="Presets and portrait source"
      className="animate-panel-enter fixed inset-x-0 bottom-0 z-30 flex max-h-[74vh] flex-col border-t border-neutral-200 bg-white/95 backdrop-blur-xl transition-colors duration-300 dark:border-neutral-800 dark:bg-[#0B0B0D]/95 sm:inset-x-auto sm:top-14 sm:right-0 sm:bottom-0 sm:max-h-none sm:w-84 sm:border-t-0 sm:border-l"
    >
      <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
        <div>
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
            Presets & Source
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Stored locally in your browser
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close presets panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white dark:focus-visible:outline-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {storageNotice && (
          <div
            role="status"
            className="flex items-start justify-between gap-2 rounded-lg border border-neutral-300 bg-neutral-100 p-3 text-xs text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <span>{storageNotice}</span>
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Dismiss storage notice"
              className="shrink-0 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Portrait Source */}
        <section>
          <h3 className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Portrait Source
          </h3>
          <div className="mt-2.5 flex items-center gap-3.5">
            <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900">{customImage && (<img src={customImage.dataUrl} alt={customImage.name} className="h-full w-full object-cover" />)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-neutral-900 dark:text-neutral-100">
                {customImage ? customImage.name : 'No photo yet'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label="Upload custom portrait image"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 px-2.5 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <ImageUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{customImage ? 'Replace Photo' : 'Upload Photo'}</span>
                </button>
              </div>
            </div>
          </div>
          {uploadError && (
            <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
              {uploadError}
            </p>
          )}
        </section>

        <hr className="border-neutral-200 dark:border-neutral-800" />

        {/* Save Current Preset Form */}
        <section>
          <form onSubmit={handleSaveSubmit} noValidate className="space-y-2.5">
            <label
              htmlFor="preset-name-input"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Save Current Configuration
            </label>
            <div className="flex gap-2">
              <input
                id="preset-name-input"
                type="text"
                value={presetName}
                onChange={(e) => {
                  setPresetName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. High Contrast Study"
                maxLength={48}
                className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-300 bg-transparent px-3 text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:border-white"
              />
              <button
                type="submit"
                className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
              >
                Save Preset
              </button>
            </div>
            {formError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
          </form>
        </section>

        {/* User Saved Presets */}
        <section>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Saved Offline
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
              {userPresets.length}
            </span>
          </div>

          {userPresets.length === 0 ? (
            <p className="mt-2.5 text-xs text-neutral-500 dark:text-neutral-400">
              No saved presets yet. Save your current look above to recall it anytime offline.
            </p>
          ) : (
            <ul className="mt-2.5 divide-y divide-neutral-200 dark:divide-neutral-800">
              {userPresets.map((preset) => (
                <li
                  key={preset.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handleApply(preset)}
                    aria-label={`Apply preset "${preset.name}"`}
                    className="min-w-0 flex-1 text-left transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
                  >
                    <p className="truncate text-xs font-medium text-neutral-950 dark:text-neutral-100">
                      {preset.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {CHARSETS[preset.settings.charset].label} ·{' '}
                      <span className="font-mono tabular-nums">
                        {preset.settings.density} cols
                      </span>
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    {appliedId === preset.id && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Applied
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      aria-label={`Delete preset "${preset.name}"`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-red-400 dark:focus-visible:outline-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <hr className="border-neutral-200 dark:border-neutral-800" />

        {/* Curated Built-In Presets */}
        <section>
          <h3 className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Curated Looks
          </h3>
          <ul className="mt-2.5 divide-y divide-neutral-200 dark:divide-neutral-800">
            {builtInPresets.map((preset) => (
              <li key={preset.id} className="py-2.5">
                <button
                  type="button"
                  onClick={() => handleApply(preset)}
                  aria-label={`Apply preset "${preset.name}"`}
                  className="flex w-full items-center justify-between gap-2 text-left transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-neutral-950 dark:text-neutral-100">
                      {preset.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {CHARSETS[preset.settings.charset].label} ·{' '}
                      <span className="font-mono tabular-nums">
                        {preset.settings.density} cols
                      </span>
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    {appliedId === preset.id ? 'Applied' : 'Apply'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
