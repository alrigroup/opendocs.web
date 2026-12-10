/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { Braces, Check, FileCode2, FileText, Printer, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  createExportFile,
  exportFilename,
  formatBytes,
  type ExportFormat,
} from '../../export/documentExport';
import { downloadBlob, printDocument } from '../../export/download';
import type { ArodDocument, IndexRepository } from '../../types/arod';
import { cn } from '../../utils/cn';

interface ExportModalProps {
  open: boolean;
  entry: IndexRepository;
  document: ArodDocument;
  sha256: string;
  raw?: Uint8Array;
  onClose: () => void;
}

type Phase = 'idle' | 'working' | 'done' | 'error';
type ExportChoice = ExportFormat | 'pdf';

interface FormatOption {
  id: ExportChoice;
  label: string;
  extension: string;
  description: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}

const FORMATS: FormatOption[] = [
  {
    id: 'markdown',
    label: 'Markdown',
    extension: 'md',
    description: 'Structured source with front matter and every block.',
    icon: FileCode2,
  },
  {
    id: 'plaintext',
    label: 'Plain text',
    extension: 'txt',
    description: 'Readable anywhere, no markup or dependencies.',
    icon: FileText,
  },
  {
    id: 'arod',
    label: 'ARoD manifest',
    extension: 'arod',
    description: 'Original bytes, so the published digest still verifies.',
    icon: Braces,
  },
  {
    id: 'pdf',
    label: 'PDF',
    extension: 'pdf',
    description: 'Print-ready, rendered by the browser print engine.',
    icon: Printer,
  },
];

export function ExportModal({ open, entry, document, sha256, raw, onClose }: ExportModalProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [active, setActive] = useState<ExportChoice | null>(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ filename: string; size: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const reset = useCallback(() => {
    abortRef.current = null;
    setPhase('idle');
    setActive(null);
    setProgress(0);
    setStage('');
    setError('');
    setResult(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    reset();
    const handle = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => window.clearTimeout(handle);
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    const previous = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    return () => {
      window.document.body.style.overflow = previous;
    };
  }, [open]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  const run = useCallback(
    async (format: ExportChoice) => {
      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;

      setActive(format);
      setPhase('working');
      setError('');
      setResult(null);
      setProgress(0.06);
      setStage(format === 'pdf' ? 'Preparing print layout' : 'Reading document');

      const started = performance.now();

      try {
        if (format === 'pdf') {
          setProgress(0.5);
          await printDocument();
          if (controller.signal.aborted) return;
          setProgress(1);
          setStage('Print dialog opened');
          setResult({ filename: exportFilename(entry, sha256, 'pdf'), size: 0 });
          setPhase('done');
          return;
        }

        setStage(`Serializing ${format === 'markdown' ? 'Markdown' : 'plain text'}`);
        const file = await createExportFile(
          format,
          { document, entry, sha256 },
          {
            raw,
            signal: controller.signal,
            onProgress: (ratio) => setProgress(0.1 + ratio * 0.78),
          },
        );

        setStage('Packaging file');
        setProgress(0.94);

        const elapsed = performance.now() - started;
        if (elapsed < 500) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 500 - elapsed);
          });
        }
        if (controller.signal.aborted) return;

        downloadBlob(file.blob, file.filename);
        setProgress(1);
        setStage('Download ready');
        setResult({ filename: file.filename, size: file.size });
        setPhase('done');
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : 'The export failed.');
        setPhase('error');
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [document, entry, raw, sha256],
  );

  if (!open) return null;

  const percent = Math.round(progress * 100);
  const busy = phase === 'working';

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade items-start justify-center overflow-y-auto bg-black/60 px-4 py-10 backdrop-blur-sm print:hidden sm:items-center sm:py-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="w-full min-w-0 max-w-lg animate-rise rounded-2xl border border-line bg-elevated/95 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 id="export-title" className="text-sm font-semibold text-strong">
              Export document
            </h2>
            <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
              {entry.full_name} · v{entry.version} · {entry.license}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="Close export"
            className="shrink-0 rounded p-1 text-faint transition-colors hover:text-strong"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-4 py-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {FORMATS.map((format) => {
              const Icon = format.icon;
              const isActive = active === format.id && phase !== 'idle';
              const unavailable = format.id === 'arod' && !raw;
              return (
                <button
                  key={format.id}
                  type="button"
                  disabled={busy || unavailable}
                  onClick={() => void run(format.id)}
                  title={unavailable ? 'The verified manifest bytes are not available.' : undefined}
                  className={cn(
                    'group rounded-xl border px-3 py-2.5 text-left transition-all duration-200 active:scale-[0.99]',
                    isActive
                      ? 'border-line-strong bg-surface-strong'
                      : 'border-line hover:border-line-strong hover:bg-surface',
                    busy && !isActive && 'opacity-40',
                    unavailable && 'cursor-not-allowed opacity-40',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon size={15} className="shrink-0 text-faint" />
                    <span className="text-[13px] font-medium text-strong">{format.label}</span>
                    <span className="ml-auto font-mono text-[10px] text-faint">
                      .{format.extension}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-relaxed text-faint">
                    {format.description}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 min-h-[3.5rem]" aria-live="polite">
            {busy && (
              <div className="animate-fade">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                  <span>{stage}</span>
                  <span className="tabular-nums">{percent}%</span>
                </div>
                <div
                  className="mt-2 h-1 overflow-hidden rounded-full bg-surface-strong"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  aria-label="Export progress"
                >
                  <div
                    className="relative h-full overflow-hidden rounded-full bg-strong transition-[width] duration-300 ease-out"
                    style={{ width: `${percent}%` }}
                  >
                    <span className="export-shimmer absolute inset-y-0 w-1/3 bg-white/30 dark:bg-black/25" />
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-faint">
                    Converted locally in this tab. Nothing is uploaded.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      reset();
                    }}
                    className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-strong"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {phase === 'done' && result && (
              <div className="animate-fade flex items-start gap-3">
                <span className="animate-pop mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Check size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-strong">
                    {active === 'pdf' ? 'Print dialog opened' : 'Export ready'}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-faint">
                    {result.filename}
                    {result.size > 0 ? ` · ${formatBytes(result.size)}` : ''}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {active === 'pdf'
                      ? 'Choose “Save as PDF” in the dialog. The pages are laid out by the browser.'
                      : 'The download started. Run it again if you need another copy.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => active && void run(active)}
                      className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] text-strong transition-colors hover:bg-surface"
                    >
                      {active === 'pdf' ? 'Print again' : 'Download again'}
                    </button>
                    <button
                      type="button"
                      onClick={close}
                      className="rounded-lg bg-inverse px-2.5 py-1 text-[11px] text-on-inverse transition-opacity hover:opacity-90"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}

            {phase === 'error' && (
              <div className="animate-fade rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2.5">
                <p className="text-[12.5px] text-amber-700 dark:text-amber-300">{error}</p>
                <button
                  type="button"
                  onClick={() => (active ? void run(active) : reset())}
                  className="mt-2 rounded-lg border border-line-strong px-2.5 py-1 text-[11px] text-strong transition-colors hover:bg-surface"
                >
                  Try again
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="break-words border-t border-line px-4 py-2.5 font-mono text-[10px] leading-relaxed text-faint">
          <span className="break-all">sha256:{sha256.slice(0, 24)}…</span> · The ARoD file is the
          manifest exactly as published.
        </p>
      </div>
    </div>
  );
}
