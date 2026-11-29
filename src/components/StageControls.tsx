import { Maximize2, Minimize2, Moon, Pause, Play, SplitSquareHorizontal, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/ascii';

interface StageControlsProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  compareMode: boolean;
  onToggleCompare: () => void;
  zenMode: boolean;
  onToggleZenMode: () => void;
  gridMetrics: { cols: number; rows: number };
}

export function StageControls({
  theme,
  onToggleTheme,
  isPaused,
  onTogglePause,
  compareMode,
  onToggleCompare,
  zenMode,
  onToggleZenMode,
  gridMetrics,
}: StageControlsProps) {
  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-0.5 rounded-xl border border-neutral-200/90 bg-white/85 p-1 shadow-sm backdrop-blur-md transition-colors duration-300 dark:border-neutral-800/90 dark:bg-[#0E0E10]/85 sm:gap-1"
    >
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800/80 dark:hover:text-white dark:focus-visible:outline-white sm:px-3"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Light</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dark</span>
          </>
        )}
      </button>

      <span className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" aria-hidden="true" />

      <button
        type="button"
        onClick={onTogglePause}
        aria-label={isPaused ? 'Resume living animation' : 'Pause living animation'}
        aria-pressed={isPaused}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800/80 dark:hover:text-white dark:focus-visible:outline-white sm:px-3"
      >
        {isPaused ? (
          <>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Resume</span>
          </>
        ) : (
          <>
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pause</span>
          </>
        )}
      </button>

      <span className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" aria-hidden="true" />

      <button
        type="button"
        onClick={onToggleCompare}
        aria-label={compareMode ? 'Exit original photo comparison' : 'Compare with original photo'}
        aria-pressed={compareMode}
        className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white sm:px-3 ${
          compareMode
            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
            : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800/80 dark:hover:text-white'
        }`}
      >
        <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Compare</span>
      </button>

      <span className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" aria-hidden="true" />

      <button
        type="button"
        onClick={onToggleZenMode}
        aria-label={zenMode ? 'Show interface controls' : 'Hide interface for focus view'}
        aria-pressed={zenMode}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800/80 dark:hover:text-white dark:focus-visible:outline-white sm:px-3"
      >
        {zenMode ? (
          <>
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show UI</span>
          </>
        ) : (
          <>
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Focus</span>
          </>
        )}
      </button>

      {!zenMode && (
        <>
          <span
            className="hidden h-4 w-px bg-neutral-200 dark:bg-neutral-800 sm:block"
            aria-hidden="true"
          />
          <span className="hidden shrink-0 whitespace-nowrap px-2.5 font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400 sm:inline">
            {gridMetrics.cols}×{gridMetrics.rows}
          </span>
        </>
      )}
    </div>
  );
}
