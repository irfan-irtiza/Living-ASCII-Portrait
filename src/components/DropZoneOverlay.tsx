import { ImageUp } from 'lucide-react';

interface DropZoneOverlayProps {
  visible: boolean;
}

export function DropZoneOverlay({ visible }: DropZoneOverlayProps) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-backdrop-enter pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-white/80 p-6 backdrop-blur-md dark:bg-[#050505]/85"
    >
      <div className="flex max-w-sm flex-col items-center rounded-2xl border border-dashed border-neutral-400 bg-white/95 px-10 py-9 text-center shadow-xl dark:border-neutral-600 dark:bg-[#0E0E10]/95">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-100 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
          <ImageUp className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm font-semibold text-neutral-950 dark:text-neutral-100">
          Drop portrait image
        </p>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          Transform any JPEG, PNG, or WebP photo into Living ASCII offline
        </p>
      </div>
    </div>
  );
}
