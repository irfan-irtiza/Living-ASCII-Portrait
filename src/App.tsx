import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AsciiCanvas, type AsciiCanvasHandle } from './components/AsciiCanvas';
import { CustomizeDrawer } from './components/CustomizeDrawer';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { ExportModal } from './components/ExportModal';
import { PresetsDrawer } from './components/PresetsDrawer';
import { StageControls } from './components/StageControls';
import { TopNav } from './components/TopNav';
import { usePersistentAsciiState } from './hooks/usePersistentAsciiState';
import type { ActivePanel } from './types/ascii';
import { UploadPrompt } from './components/UploadPrompt';
import { compressUploadedImage } from './utils/imageUpload';

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const {
    theme,
    settings,
    userPresets,
    builtInPresets,
    customImage,
    zenMode,
    storageNotice,
    clearStorageNotice,
    toggleTheme,
    updateSettings,
    resetSettings,
    savePreset,
    deletePreset,
    applyPreset,
    setCustomImage,
    setZenMode,
  } = usePersistentAsciiState();

  const [activePanel, setActivePanel] = useState<ActivePanel>('stage');
  const [isPaused, setIsPaused] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [gridMetrics, setGridMetrics] = useState({ cols: settings.density, rows: 96 });
  const canvasRef = useRef<AsciiCanvasHandle | null>(null);
  const dragDepthRef = useRef(0);

  const skipIntro = useMemo(() => hasAutostartParam(), []);
  const activeImageSrc = customImage?.dataUrl ?? null;

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) return;
      try {
        const dataUrl = await compressUploadedImage(file);
        setCustomImage({
          name: file.name.replace(/\.[^.]+$/, '') || 'Portrait',
          dataUrl,
          updatedAt: new Date().toISOString(),
        });
        setCompareMode(false);
        setIsPaused(false);
      } catch {
        // Ignore invalid image
      }
    },
    [setCustomImage]
  );

  const handleReplay = useCallback(() => {
    setIsPaused(false);
    setCompareMode(false);
    canvasRef.current?.replay();
  }, []);

  const handleToggleZenMode = useCallback(() => {
    setZenMode(!zenMode);
    if (!zenMode) {
      setActivePanel('stage');
      setCompareMode(false);
    }
  }, [setZenMode, zenMode]);

  const handleToggleCompare = useCallback(() => {
    setCompareMode((prev) => !prev);
  }, []);

  // Global keyboard shortcuts (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (activePanel !== 'stage') {
          setActivePanel('stage');
        } else if (compareMode) {
          setCompareMode(false);
        } else if (zenMode) {
          setZenMode(false);
        }
        return;
      }

      if (isTyping) return;

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReplay();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setCompareMode((prev) => !prev);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePanel, compareMode, zenMode, setZenMode, handleReplay]);

  // Global drag-and-drop portrait upload anywhere on the window
  useEffect(() => {
    const hasFileTransfer = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFileTransfer(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFileTransfer(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFileTransfer(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = async (e: DragEvent) => {
      if (!hasFileTransfer(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);

      const file = e.dataTransfer?.files?.[0];
      if (file) await handleFile(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFile]);

  const drawerOpen = !zenMode && (activePanel === 'customize' || activePanel === 'presets');

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F7F7F5] text-neutral-950 transition-colors duration-300 dark:bg-[#050505] dark:text-neutral-100">
      <TopNav
        activePanel={activePanel}
        onSelectPanel={setActivePanel}
        onReplay={handleReplay}
        hidden={zenMode}
      />

      {/* Main stage */}
      <main
        id="stage"
        className={`fixed inset-0 h-full w-full transition-[padding] duration-300 ease-out ${
          drawerOpen ? 'sm:pr-80' : 'sm:pr-0'
        }`}
      >
        {activeImageSrc ? (
          <AsciiCanvas
            ref={canvasRef}
            imageSrc={activeImageSrc}
            settings={settings}
            theme={theme}
            isPaused={isPaused}
            compareMode={compareMode}
            skipIntro={skipIntro}
            onGridMetrics={setGridMetrics}
          />
        ) : (
          <UploadPrompt onSelect={handleFile} />
        )}
      </main>

      {/* Minimalist Floating Stage Controls (Dark/Light, Pause/Resume, Compare, Focus) */}
      <StageControls
        theme={theme}
        onToggleTheme={toggleTheme}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused((prev) => !prev)}
        compareMode={compareMode}
        onToggleCompare={handleToggleCompare}
        zenMode={zenMode}
        onToggleZenMode={handleToggleZenMode}
        gridMetrics={gridMetrics}
      />

      {/* Animated Panels & Modals */}
      {!zenMode && activePanel === 'customize' && (
        <CustomizeDrawer
          key="customize-drawer"
          settings={settings}
          onUpdateSettings={updateSettings}
          onReset={resetSettings}
          onClose={() => setActivePanel('stage')}
        />
      )}

      {!zenMode && activePanel === 'presets' && (
        <PresetsDrawer
          key="presets-drawer"
          builtInPresets={builtInPresets}
          userPresets={userPresets}
          customImage={customImage}
          storageNotice={storageNotice}
          onDismissNotice={clearStorageNotice}
          onSavePreset={savePreset}
          onApplyPreset={(preset) => {
            applyPreset(preset);
            handleReplay();
          }}
          onDeletePreset={deletePreset}
          onUploadCustomImage={(img) => {
            setCustomImage(img);
          }}
          onClose={() => setActivePanel('stage')}
        />
      )}

      {!zenMode && activePanel === 'export' && (
        <ExportModal
          key="export-modal"
          settings={settings}
          theme={theme}
          portraitTitle={
            customImage?.name ? `${customImage.name} — Living ASCII Portrait` : 'Living ASCII Portrait'
          }
          getAsciiText={() => canvasRef.current?.getAsciiText() ?? ''}
          exportPngDataUrl={() => canvasRef.current?.exportPngDataUrl() ?? null}
          getSampledGrid={() => canvasRef.current?.getSampledGrid() ?? null}
          getCanvasElement={() => canvasRef.current?.getCanvasElement() ?? null}
          onStartRecordingReplay={handleReplay}
          onClose={() => setActivePanel('stage')}
        />
      )}

      <DropZoneOverlay visible={isDraggingFile} />
    </div>
  );
}
