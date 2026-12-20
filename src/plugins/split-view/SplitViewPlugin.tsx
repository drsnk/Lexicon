import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
  ExternalLink,
} from 'lucide-react';
import { getPdfBlob, getStudyPageInfo } from '../../db/schema';
import { openPdfLoadingTask } from '../../utils/pdfProcessor';
import type { PluginComponentProps } from '../types';

/**
 * Lightweight single-page side-by-side reference PDF pane.
 * Uses chunked PDF.js loading and renders only ONE canvas page at a time,
 * destroying the proxy immediately on close or doc switch to save RAM.
 */
const SplitViewPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [refDocId, setRefDocId] = useState<string>(
    () => ctx.activeDocId ?? ctx.documents[0]?.id ?? ''
  );
  const [refPage, setRefPage] = useState<number>(() =>
    Math.max(1, ctx.currentPage || 1)
  );
  const [zoom, setZoom] = useState<number>(1.0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proxy, setProxy] = useState<PDFDocumentProxy | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const refDoc = useMemo(
    () => ctx.documents.find((d) => d.id === refDocId) ?? null,
    [ctx.documents, refDocId]
  );

  // Keep doc selection valid if docs change
  useEffect(() => {
    if (!refDoc && ctx.documents[0]) {
      setRefDocId(ctx.documents[0].id);
      setRefPage(ctx.documents[0].lastPage || 1);
    }
  }, [refDoc, ctx.documents]);

  // Open & cleanly dispose PDF proxy when reference doc changes
  useEffect(() => {
    if (!refDocId) {
      setProxy(null);
      return;
    }
    let cancelled = false;
    let activeTask: Awaited<ReturnType<typeof openPdfLoadingTask>> | null = null;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const blob = await getPdfBlob(refDocId);
        if (cancelled) return;
        if (!blob) {
          setError('PDF data missing');
          setProxy(null);
          return;
        }
        const task = await openPdfLoadingTask(blob);
        activeTask = task;
        const loaded = await task.promise;
        if (cancelled) {
          await task.destroy().catch(() => {});
          return;
        }
        setProxy(loaded);
        setRefPage((p) => Math.max(1, Math.min(loaded.numPages, p)));
      } catch {
        if (!cancelled) {
          setError('Failed to open PDF');
          setProxy(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      if (activeTask) {
        activeTask.destroy().catch(() => {});
      }
    };
  }, [refDocId]);

  // Render strictly the single active reference page onto canvas
  useEffect(() => {
    if (!proxy || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        renderTaskRef.current?.cancel();
        const safePage = Math.max(1, Math.min(proxy.numPages, refPage));
        const page = await proxy.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const containerW = Math.max(240, (scrollRef.current?.clientWidth ?? 420) - 24);
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = containerW / baseViewport.width;
        const scale = fitScale * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });

        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const g = canvas.getContext('2d');
        if (!g) return;
        const task = page.render({ canvasContext: g, viewport, canvas });
        renderTaskRef.current = task;
        await task.promise;
      } catch {
        // ignore render cancellations during rapid page/zoom changes
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [proxy, refPage, zoom]);

  const pageCount = proxy?.numPages ?? refDoc?.pageCount ?? 1;
  const pageLabel = refDoc ? getStudyPageInfo(refDoc, refPage).label : String(refPage);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-metro-bg">
      {/* Compact toolbar */}
      <div className="h-10 px-2 border-b border-metro-border bg-metro-surface flex items-center gap-1.5 shrink-0">
        <Columns2 className="w-3.5 h-3.5 text-metro-accent shrink-0" />
        <select
          value={refDocId}
          onChange={(e) => {
            const nextId = e.target.value;
            setRefDocId(nextId);
            const doc = ctx.documents.find((d) => d.id === nextId);
            setRefPage(doc?.lastPage || 1);
          }}
          aria-label="Reference document"
          className="flex-1 min-w-0 h-7 px-1.5 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
        >
          {ctx.documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>

        {refDoc && (
          <button
            type="button"
            onClick={() => ctx.jumpToTarget({ docId: refDoc.id, page: refPage, flash: false })}
            title="Open in main pane"
            aria-label="Open in main pane"
            className="h-7 w-7 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          title="Close split view"
          aria-label="Close split view"
          className="h-7 w-7 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Page & Zoom strip */}
      <div className="h-8 px-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={refPage <= 1}
            onClick={() => setRefPage((p) => Math.max(1, p - 1))}
            aria-label="Previous reference page"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-surface text-metro-ink disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-metro-ink px-1.5">
            {pageLabel} / {pageCount}
          </span>
          <button
            type="button"
            disabled={refPage >= pageCount}
            onClick={() => setRefPage((p) => Math.min(pageCount, p + 1))}
            aria-label="Next reference page"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-surface text-metro-ink disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
            aria-label="Zoom out reference"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <span className="text-[10px] font-mono tabular-nums text-metro-muted w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.15) * 100) / 100))}
            aria-label="Zoom in reference"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Single-page canvas viewport */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-auto p-3 flex items-start justify-center bg-metro-surface-alt/40"
      >
        {loading ? (
          <div className="py-12 flex items-center justify-center text-metro-accent">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : error ? (
          <div className="py-12 text-xs font-mono text-metro-muted">{error}</div>
        ) : (
          <div className="pdf-page-sheet border border-metro-border shadow-sm">
            <canvas ref={canvasRef} className="block" />
          </div>
        )}
      </div>
    </div>
  );
};

export default SplitViewPlugin;
