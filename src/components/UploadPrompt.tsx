import { useRef } from 'react';
import { ImageUp } from 'lucide-react';

interface UploadPromptProps {
  onSelect: (file: File) => void;
}

export function UploadPrompt({ onSelect }: UploadPromptProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Upload portrait image"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onSelect(file);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex max-w-sm flex-col items-center rounded-2xl border border-dashed border-neutral-400 px-10 py-9 text-center transition-colors hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-900"
      >
        <ImageUp className="h-6 w-6" aria-hidden="true" />
        <span className="mt-4 text-sm font-semibold">Upload a portrait</span>
        <span className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          Click to choose a photo, or drop one anywhere
        </span>
      </button>
    </div>
  );
}
