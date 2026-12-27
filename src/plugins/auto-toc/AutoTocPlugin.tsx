import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ListTree,
  Loader2,
  ScanText,
  Search,
  X,
} from 'lucide-react';
import {
  getPageTextsByDoc,
  getPdfBlob,
  getStudyPageInfo,
  savePageTextBatch,
  type PageTextData,
  type PageTextRecord,
} from '../../db/schema';
import { extractPageTextFromProxy, openPdfLoadingTask } from '../../utils/pdfProcessor';
import type { PluginComponentProps } from '../types';
import {
  detectHeadingsFromPages,
  headingsToMarkdown,
  headingsToTocItems,
  type DetectedHeading,
} from './detector';

type LevelFilter = 'all' | 'major' | 'sub';

const AutoTocPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [headings, setHeadings] = useState<DetectedHeading[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [indexedCount, setIndexedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [copied, setCopied] = useState(false);
  const cancelScanRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelScanRef.current = true;
    };
  }, []);

  const analyzePages = (targetDoc: NonNullable<typeof doc>, pages: Array<PageTextRecord | PageTextData>) => {
    const found = detectHeadingsFromPages(targetDoc, pages);
    setHeadings(found);
    setIndexedCount(pages.length);
    setSelectedIds(new Set(found.map((f) => f.id)));
  };

  useEffect(() => {
    let cancelled = false;
    if (!doc) {
      setHeadings([]);
      setSelectedIds(new Set());
      setIndexedCount(0);
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    setConfirmReplace(false);
    getPageTextsByDoc(doc.id)
      .then((pages) => {
        if (cancelled) return;
        analyzePages(doc, pages);
      })
      .catch(() => {
        if (!cancelled) setHeadings([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const handleScanPdf = async () => {
    if (!doc || scanning) return;
    cancelScanRef.current = false;
    setScanning(true);
    setStatusMsg(null);
    const maxPages = Math.min(doc.pageCount, 120);
    setScanProgress({ done: 0, total: maxPages });
    let loadingTask: Awaited<ReturnType<typeof openPdfLoadingTask>> | null = null;
    try {
      const existing = await getPageTextsByDoc(doc.id);
      const existingMap = new Map<number, PageTextRecord | PageTextData>();
      for (const p of existing) existingMap.set(p.page, p);

      const blob = await getPdfBlob(doc.id);
      if (!blob) {
        setStatusMsg('Could not read the PDF file locally.');
        return;
      }

      loadingTask = await openPdfLoadingTask(blob);
      const pdf = await loadingTask.promise;
      const batch: PageTextData[] = [];

      for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
        if (cancelScanRef.current) break;
        if (!existingMap.has(pageNum)) {
          const extracted = await extractPageTextFromProxy(pdf, pageNum);
          existingMap.set(pageNum, extracted);
          batch.push(extracted);
          if (batch.length >= 10) {
            await savePageTextBatch(doc.id, batch.splice(0, batch.length));
          }
        }
        setScanProgress({ done: pageNum, total: maxPages });
      }

      if (batch.length > 0) {
        await savePageTextBatch(doc.id, batch);
      }

      const allPages = Array.from(existingMap.values());
      analyzePages(doc, allPages);
      setStatusMsg(
        cancelScanRef.current
          ? `Scan paused (${allPages.length} pages analyzed).`
          : `Scanned ${maxPages} pages locally.`
      );
    } catch {
      setStatusMsg('Could not scan PDF pages.');
    } finally {
      if (loadingTask) await loadingTask.destroy().catch(() => {});
      setScanning(false);
      setScanProgress(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return headings.filter((h) => {
      if (levelFilter === 'major' && h.level > 1) return false;
      if (levelFilter === 'sub' && h.level === 1) return false;
      if (!q) return true;
      return h.title.toLowerCase().includes(q) || String(h.page).includes(q);
    });
  }, [headings, query, levelFilter]);

  const selectedItems = useMemo(
    () => headings.filter((h) => selectedIds.has(h.id)),
    [headings, selectedIds]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    const allSelected = filtered.length > 0 && filtered.every((h) => selectedIds.has(h.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const h of filtered) {
        if (allSelected) next.delete(h.id);
        else next.add(h.id);
      }
      return next;
    });
  };

  const handleMerge = async () => {
    if (!doc || !ctx.updateDocumentToc || selectedItems.length === 0) return;
    const incoming = headingsToTocItems(selectedItems);
    const existingKeys = new Set(doc.toc.map((t) => `${t.title.toLowerCase()}:${t.page}`));
    const fresh = incoming.filter((t) => !existingKeys.has(`${t.title.toLowerCase()}:${t.page}`));
    const merged = [...doc.toc, ...fresh].sort((a, b) => a.page - b.page || a.level - b.level);
    await ctx.updateDocumentToc(doc.id, merged);
    setStatusMsg(
      fresh.length === 0
        ? 'All selected headings are already in your outline.'
        : `Added ${fresh.length} heading${fresh.length === 1 ? '' : 's'} to the outline.`
    );
  };

  const handleReplace = async () => {
    if (!doc || !ctx.updateDocumentToc || selectedItems.length === 0) return;
    const nextToc = headingsToTocItems(selectedItems);
    await ctx.updateDocumentToc(doc.id, nextToc);
    setConfirmReplace(false);
    setStatusMsg(`Replaced outline with ${nextToc.length} detected headings.`);
  };

  const handleCopy = async () => {
    if (!doc || filtered.length === 0) return;
    try {
      await navigator.clipboard.writeText(headingsToMarkdown(doc.title, filtered));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!doc) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <ListTree className="w-4 h-4 opacity-50" />
          Open a PDF to detect headings and build an outline
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Auto Table of Contents"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <ListTree className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">Auto Table of Contents — {doc.title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Auto Table of Contents"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Controls */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex-1 min-w-[160px] relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter detected headings…"
              aria-label="Filter detected headings"
              className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </div>

          {scanning ? (
            <button
              type="button"
              onClick={() => {
                cancelScanRef.current = true;
              }}
              className="h-7 px-2.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-xs font-medium rounded-[2px] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="font-mono tabular-nums">
                {scanProgress ? `${scanProgress.done}/${scanProgress.total}` : 'Stop'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleScanPdf}
              className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ScanText className="w-3.5 h-3.5 text-metro-accent" />
              <span>Scan PDF</span>
            </button>
          )}

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleCopy}
            className="h-7 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-metro-accent" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-metro-muted" />
            )}
            <span>{copied ? 'Copied' : 'MD'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            {(
              [
                ['all', `All (${headings.length})`],
                ['major', 'Chapters'],
                ['sub', 'Subheadings'],
              ] as Array<[LevelFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={levelFilter === id}
                onClick={() => setLevelFilter(id)}
                className={`h-6 px-2 border text-[11px] font-medium rounded-[2px] cursor-pointer ${
                  levelFilter === id
                    ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                    : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="text-[10.5px] font-mono tabular-nums text-metro-muted">
            {indexedCount}/{doc.pageCount} indexed · {doc.toc.length} in outline
          </span>
        </div>

        {statusMsg && (
          <div className="text-[11px] text-metro-accent bg-metro-accent-soft border border-metro-accent/30 px-2 py-1 rounded-[2px]">
            {statusMsg}
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[180px]">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-metro-muted">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-metro-muted space-y-2">
            <p>
              {headings.length === 0
                ? 'No chapter or section headings found in indexed pages yet.'
                : 'No headings match this filter.'}
            </p>
            {headings.length === 0 && (
              <button
                type="button"
                onClick={handleScanPdf}
                disabled={scanning}
                className="h-7 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-medium rounded-[2px] cursor-pointer disabled:opacity-50"
              >
                Scan up to 120 pages now
              </button>
            )}
          </div>
        ) : (
          filtered.map((h) => {
            const checked = selectedIds.has(h.id);
            const pLabel = getStudyPageInfo(doc, h.page).label;
            return (
              <div
                key={h.id}
                className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-metro-surface"
              >
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleItem(h.id)}
                    className="accent-metro-accent shrink-0 cursor-pointer"
                  />
                  <span
                    className={`truncate ${
                      h.level === 1
                        ? 'text-xs font-semibold text-metro-ink'
                        : h.level === 2
                        ? 'text-[11.5px] text-metro-ink pl-3'
                        : 'text-[11px] text-metro-muted pl-6'
                    }`}
                  >
                    {h.title}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    ctx.jumpToTarget({
                      docId: doc.id,
                      page: h.page,
                      bbox: h.bbox,
                      flash: true,
                    });
                    onClose();
                  }}
                  title={`Jump to page ${pLabel}`}
                  className="min-w-7 h-5 px-1.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold tabular-nums rounded-[2px] shrink-0 cursor-pointer"
                >
                  p.{pLabel}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer actions */}
      {headings.length > 0 && (
        <div className="px-3 py-2 border-t border-metro-border bg-metro-surface flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={toggleAllFiltered}
            className="text-[11px] text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            {filtered.length > 0 && filtered.every((h) => selectedIds.has(h.id))
              ? 'Deselect visible'
              : 'Select visible'}
          </button>

          <div className="flex items-center gap-1.5">
            {confirmReplace ? (
              <>
                <span className="text-[10.5px] text-metro-muted">Replace {doc.toc.length} items?</span>
                <button
                  type="button"
                  onClick={handleReplace}
                  className="h-7 px-2.5 bg-metro-danger text-white text-[11px] font-medium rounded-[2px] cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReplace(false)}
                  className="h-7 px-2 border border-metro-border bg-metro-bg text-[11px] text-metro-muted rounded-[2px] cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                {doc.toc.length > 0 && (
                  <button
                    type="button"
                    disabled={selectedItems.length === 0}
                    onClick={() => setConfirmReplace(true)}
                    className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-medium text-metro-ink rounded-[2px] cursor-pointer disabled:opacity-40"
                  >
                    Replace Outline
                  </button>
                )}
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={handleMerge}
                  className="h-7 px-3 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-40"
                >
                  Merge ({selectedItems.length})
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AutoTocPlugin;
