import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ImageDown,
  Link2,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { AsciiSettings, ThemeMode } from '../types/ascii';
import type { SampledGrid } from '../utils/asciiEngine';
import {
  buildStandaloneLiveHtml,
  encodeShareUrl,
  pickSupportedVideoMimeType,
} from '../utils/liveExport';

interface ExportModalProps {
  settings: AsciiSettings;
  theme: ThemeMode;
  portraitTitle: string;
  getAsciiText: () => string;
  exportPngDataUrl: () => string | null;
  getSampledGrid: () => SampledGrid | null;
  getCanvasElement: () => HTMLCanvasElement | null;
  onStartRecordingReplay: () => void;
  onClose: () => void;
}

const RECORD_DURATION_MS = 6000;

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportModal({
  settings,
  theme,
  portraitTitle,
  getAsciiText,
  exportPngDataUrl,
  getSampledGrid,
  getCanvasElement,
  onStartRecordingReplay,
  onClose,
}: ExportModalProps) {
  const [previewText] = useState(() => getAsciiText());
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [htmlSaved, setHtmlSaved] = useState(false);
  const [videoSaved, setVideoSaved] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedMs, setRecordElapsedMs] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);

  const cleanupRecordingTimers = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRecording) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isRecording]);

  useEffect(() => {
    return () => {
      cleanupRecordingTimers();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore unmount cleanup errors
        }
      }
    };
  }, []);

  const handleStopRecording = () => {
    cleanupRecordingTimers();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.requestData();
      } catch {
        // Some browsers throw if requestData is called near stop
      }
      recorderRef.current.stop();
    }
  };

  const handleRecordVideo = () => {
    setStatusError(null);
    setVideoSaved(false);

    const canvas = getCanvasElement();
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setStatusError('Live video recording is not supported in this browser. Try Live .HTML instead.');
      return;
    }

    const format = pickSupportedVideoMimeType((mime) => MediaRecorder.isTypeSupported(mime));
    if (!format) {
      setStatusError('No supported video codec found in this browser. Try Live .HTML instead.');
      return;
    }

    try {
      // Restart the signature top-to-bottom reveal so the clip captures the full animation
      onStartRecordingReplay();

      const stream = canvas.captureStream(30);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType: format.mimeType,
        videoBitsPerSecond: 6_000_000,
      });

      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupRecordingTimers();
        setIsRecording(false);
        setStatusError('Video capture encountered an error. Please try again.');
      };

      recorder.onstop = () => {
        cleanupRecordingTimers();
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        setRecordElapsedMs(0);

        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: format.mimeType });
          triggerDownload(blob, `living-ascii-portrait.${format.extension}`);
          setVideoSaved(true);
          window.setTimeout(() => setVideoSaved(false), 2600);
        }
      };

      setIsRecording(true);
      setRecordElapsedMs(0);
      const startedAt = Date.now();
      recorder.start(200);

      timerRef.current = window.setInterval(() => {
        setRecordElapsedMs(Math.min(RECORD_DURATION_MS, Date.now() - startedAt));
      }, 100);

      autoStopRef.current = window.setTimeout(() => {
        handleStopRecording();
      }, RECORD_DURATION_MS);
    } catch {
      cleanupRecordingTimers();
      setIsRecording(false);
      setStatusError('Could not start video capture in this browser.');
    }
  };

  const handleDownloadLiveHtml = () => {
    setStatusError(null);
    const grid = getSampledGrid();
    if (!grid) {
      setStatusError('Portrait is still sampling. Please wait a moment and try again.');
      return;
    }
    const html = buildStandaloneLiveHtml(grid, settings, theme, portraitTitle);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, 'living-ascii-portrait.html');
    setHtmlSaved(true);
    window.setTimeout(() => setHtmlSaved(false), 2200);
  };

  const handleShareLink = async () => {
    setStatusError(null);
    const shareUrl = encodeShareUrl(window.location.href, settings, theme);

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setStatusError('Clipboard access unavailable in this browser context.');
    }
  };

  const handleCopyText = async () => {
    try {
      setStatusError(null);
      await navigator.clipboard.writeText(previewText);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      setStatusError('Clipboard access unavailable in this browser context.');
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([previewText], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, 'living-ascii-portrait.txt');
  };

  const handleDownloadPng = () => {
    const dataUrl = exportPngDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'living-ascii-portrait.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const lineCount = previewText ? previewText.split('\n').length : 0;
  const charCount = previewText.length;
  const recordProgressPct = Math.min(100, (recordElapsedMs / RECORD_DURATION_MS) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
    >
      <div
        onClick={() => {
          if (!isRecording) onClose();
        }}
        className="animate-backdrop-enter absolute inset-0 bg-black/50 backdrop-blur-xs"
      />

      <div className="animate-modal-enter relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#0E0E10]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2
              id="export-dialog-title"
              className="text-sm font-semibold text-neutral-950 dark:text-neutral-100"
            >
              Export & Share
            </h2>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
              {lineCount} lines · {charCount.toLocaleString()} characters
            </p>
          </div>
          <button
            type="button"
            disabled={isRecording}
            onClick={onClose}
            aria-label="Close export dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white dark:focus-visible:outline-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Live Animated Sharing */}
          <section>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Share Live Animation
              </h3>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Full 6s reveal + shimmer or interactive file
              </span>
            </div>

            {isRecording && (
              <div className="mt-3 space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900/70">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-900 dark:text-neutral-100">
                    Recording live portrait…
                  </span>
                  <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                    {(recordElapsedMs / 1000).toFixed(1)}s / {(RECORD_DURATION_MS / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-neutral-950 transition-[width] duration-100 dark:bg-white"
                    style={{ width: `${recordProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {isRecording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop & Save</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRecordVideo}
                  className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
                >
                  {videoSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Video Saved</span>
                    </>
                  ) : (
                    <>
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Record Video</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={isRecording}
                onClick={handleDownloadLiveHtml}
                className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
              >
                {htmlSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>HTML Saved</span>
                  </>
                ) : (
                  <>
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Live .HTML</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={handleShareLink}
                className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </section>

          <hr className="border-neutral-200 dark:border-neutral-800" />

          {/* Static Snapshot */}
          <section>
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Static Snapshot
            </h3>
            <pre
              aria-label="ASCII portrait text preview"
              className="mt-2.5 max-h-40 overflow-auto rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3 font-mono text-[6px] leading-[6.5px] tracking-tight text-neutral-900 dark:border-neutral-800 dark:bg-[#050505] dark:text-neutral-100"
            >
              {previewText || 'Sampling portrait…'}
            </pre>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={isRecording}
                onClick={handleCopyText}
                className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
              >
                {copiedText ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={handleDownloadTxt}
                className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save .TXT</span>
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={handleDownloadPng}
                className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
              >
                <ImageDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save .PNG</span>
              </button>
            </div>
          </section>

          {statusError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {statusError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
