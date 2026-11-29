import { RotateCcw } from 'lucide-react';
import type { ActivePanel } from '../types/ascii';

interface TopNavProps {
  activePanel: ActivePanel;
  onSelectPanel: (panel: ActivePanel) => void;
  onReplay: () => void;
  hidden?: boolean;
}

const NAV_ITEMS: { id: ActivePanel; label: string }[] = [
  { id: 'stage', label: 'Stage' },
  { id: 'customize', label: 'Customize' },
  { id: 'presets', label: 'Presets' },
  { id: 'export', label: 'Export' },
];

export function TopNav({
  activePanel,
  onSelectPanel,
  onReplay,
  hidden = false,
}: TopNavProps) {
  return (
    <header
      aria-hidden={hidden}
      className={`fixed inset-x-0 top-0 z-30 border-b border-neutral-200/80 bg-[#F7F7F5]/90 backdrop-blur-md transition-[transform,opacity,background-color,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-neutral-800/80 dark:bg-[#050505]/90 ${
        hidden ? 'pointer-events-none -translate-y-full opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      {/* Desktop single-row 3-zone header / Mobile compact top row */}
      <div className="flex h-12 items-center justify-between gap-4 px-4 sm:h-14 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#stage"
          tabIndex={hidden ? -1 : 0}
          onClick={(e) => {
            e.preventDefault();
            onSelectPanel('stage');
          }}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-sm font-semibold tracking-tight text-neutral-950 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900 dark:text-neutral-100 dark:focus-visible:outline-neutral-100 sm:text-base"
        >
          Living ASCII Portrait
        </a>

        {/* Zone 2 (Desktop): Clean Typography Nav Links */}
        <nav
          aria-label="Primary studio navigation"
          className="hidden items-center gap-6 sm:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={hidden ? -1 : 0}
                onClick={() => onSelectPanel(isActive && item.id !== 'stage' ? 'stage' : item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative shrink-0 whitespace-nowrap py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900 dark:focus-visible:outline-neutral-100 ${
                  isActive
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 -bottom-px h-0.5 origin-center rounded-full bg-neutral-950 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-white ${
                    isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            tabIndex={hidden ? -1 : 0}
            onClick={onReplay}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white transition-all duration-150 hover:bg-neutral-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white sm:h-9 sm:px-4"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Replay</span>
          </button>
        </div>
      </div>

      {/* Mobile secondary navigation bar so all 4 views are 100% visible without clipping */}
      <nav
        aria-label="Mobile studio navigation"
        className="flex h-9 items-center justify-around border-t border-neutral-200/70 px-2 dark:border-neutral-800/70 sm:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={hidden ? -1 : 0}
              onClick={() => onSelectPanel(isActive && item.id !== 'stage' ? 'stage' : item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative shrink-0 whitespace-nowrap px-2 py-1.5 text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
              }`}
            >
              {item.label}
              <span
                aria-hidden="true"
                className={`absolute inset-x-1 -bottom-px h-0.5 origin-center rounded-full bg-neutral-950 transition-transform duration-200 dark:bg-white ${
                  isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
          );
        })}
      </nav>
    </header>
  );
}
