import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Grid,
  Image as ImageIcon,
  List,
  Loader2,
  Pin,
  Search,
  X,
} from 'lucide-react';
import {
  getPageTextsByDoc,
  getStudyPageInfo,
  saveFocusPin,
  type FocusPinRecord,
} from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  extractVisualsFromDoc,
  getCachedFigureThumb,
  releaseFigureThumbCache,
  renderFigurePageThumb,
  visualsToMarkdown,
  type ExtractedVisualItem,
  type VisualKind,
} from './extractor';

type FilterKind = 'all' | VisualKind;

const PagePreviewThumb: React.FC<{
  docId: string;
  item: ExtractedVisualItem;
}> = ({ docId, item }) => {
  const [src, setSrc] = useState<string | null>(
    () => item.imageDataUrl ?? getCachedFigureThumb(docId, item.page)
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (item.imageDataUrl) {
      setSrc(item.imageDataUrl);
      return;
    }
    const existing = getCachedFigureThumb(docId, item.page);
    if (existing) {
      setSrc(existing);
      return;
    }
    let cancelled = false;
    setLoading(true);
    renderFigurePageThumb(docId, item.page)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [docId, item.imageDataUrl, item.page]);

  if (src) {
    return (
      <div className="relative w-full aspect-[4/3] bg-white border border-metro-border rounded-[2px] overflow-hidden">
        <img
          src={src}
          alt={item.label}
          className="w-full h-full object-contain object-top"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div className="w-full aspect-[4/3] bg-metro-surface border border-metro-border rounded-[2px] flex items-center justify-center text-metro-muted">
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
      ) : (
        <ImageIcon className="w-5 h-5 opacity-40" />
      )}
    </div>
  );
};

const FigureExtractorPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [items, setItems] = useState<ExtractedVisualItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [viewMode, setViewMode] = useState<'gallery' | 'list'>('gallery');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    return () => releaseFigureThumbCache();
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!doc) {
      setItems([]);
      return;
    }
    setLoading(true);
    getPageTextsByDoc(doc.id)
      .then((pages) => {
        if (!cancelled) {
          setItems(extractVisualsFromDoc(pages, ctx.focusPins));
        }
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc, ctx.focusPins]);

  const counts = useMemo(() => {
    const out = { all: items.length, table: 0, figure: 0, box: 0, pinned: 0 };
    for (const item of items) out[item.kind] += 1;
    return out;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q) ||
        String(item.page).includes(q)
      );
    });
  }, [items, filter, query]);

  const handleCopyMarkdown = async () => {
    if (!doc || filtered.length === 0) return;
    try {
      await navigator.clipboard.writeText(visualsToMarkdown(doc.title, filtered));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePinItem = async (item: ExtractedVisualItem) => {
    if (!doc || item.source === 'pin' || pinningId) return;
    setPinningId(item.id);
    try {
      const pin: FocusPinRecord = {
        id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        docId: doc.id,
        kind: item.kind === 'table' ? 'table' : 'zone',
        label: item.label,
        text: item.caption,
        page: item.page,
        bbox: item.bbox,
        createdAt: Date.now(),
      };
      await saveFocusPin(pin);
      setPinnedIds((prev) => new Set(prev).add(item.id));
      await ctx.refreshWorkspace();
    } finally {
      setPinningId(null);
    }
  };

  if (!doc) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 opacity-50" />
          Open a PDF to browse its tables and figures
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Tables and Figures"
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
          <ImageIcon className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">Tables & Figures — {doc.title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Tables and Figures"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Controls */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 min-w-0 relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tables, figures, captions…"
              aria-label="Filter tables and figures"
              className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </div>
          <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              aria-pressed={viewMode === 'gallery'}
              aria-label="Gallery view"
              className={`h-7 w-7 flex items-center justify-center cursor-pointer ${
                viewMode === 'gallery'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`h-7 w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleCopyMarkdown}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-metro-accent" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-metro-muted" />
            )}
            <span>{copied ? 'Copied' : 'List'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {(
            [
              ['all', `All (${counts.all})`],
              ['table', `Tables (${counts.table})`],
              ['figure', `Figures (${counts.figure})`],
              ['box', `Boxes (${counts.box})`],
              ['pinned', `Pinned (${counts.pinned})`],
            ] as Array<[FilterKind, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`h-6 px-2 border text-[11px] font-medium rounded-[2px] cursor-pointer ${
                filter === id
                  ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                  : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto bg-metro-bg min-h-[180px] p-2.5">
        {loading ? (
          <div className="py-12 flex items-center justify-center text-metro-muted">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-metro-muted space-y-1">
            <p>
              {items.length === 0
                ? 'No table or figure captions detected in indexed pages yet.'
                : 'No items match your filter.'}
            </p>
            {!doc.indexingComplete && items.length === 0 && (
              <p className="text-[11px]">
                More items appear automatically as background text indexing finishes, or when you snip/pin a region.
              </p>
            )}
          </div>
        ) : viewMode === 'gallery' ? (
          <div className="grid grid-cols-2 gap-2.5">
            {filtered.map((item) => {
              const pLabel = getStudyPageInfo(doc, item.page).label;
              const isPinned = item.source === 'pin' || pinnedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="border border-metro-border bg-metro-surface rounded-[2px] p-2 flex flex-col gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      ctx.jumpToTarget({
                        docId: doc.id,
                        page: item.page,
                        bbox: item.bbox,
                        flash: true,
                      });
                      onClose();
                    }}
                    className="text-left cursor-pointer group"
                    title={`Jump to page ${pLabel}`}
                  >
                    <PagePreviewThumb docId={doc.id} item={item} />
                  </button>
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold text-metro-ink truncate">
                        {item.label}
                      </div>
                      <p className="text-[10.5px] text-metro-muted line-clamp-2 leading-snug">
                        {item.caption}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-auto pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        ctx.jumpToTarget({
                          docId: doc.id,
                          page: item.page,
                          bbox: item.bbox,
                          flash: true,
                        });
                        onClose();
                      }}
                      className="h-5 px-1.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold tabular-nums rounded-[2px] cursor-pointer"
                    >
                      p.{pLabel}
                    </button>
                    {!isPinned && (
                      <button
                        type="button"
                        disabled={pinningId === item.id}
                        onClick={() => handlePinItem(item)}
                        className="h-5 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-[10px] text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Pin className="w-2.5 h-2.5" />
                        <span>Pin</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-metro-border/70 border border-metro-border rounded-[2px] bg-metro-surface">
            {filtered.map((item) => {
              const pLabel = getStudyPageInfo(doc, item.page).label;
              const isPinned = item.source === 'pin' || pinnedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="px-3 py-2 flex items-start justify-between gap-2.5 hover:bg-metro-bg"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-metro-ink">{item.label}</span>
                      <span className="text-[9px] font-mono uppercase px-1 border border-metro-border text-metro-muted rounded-[1px]">
                        {item.kind}
                      </span>
                    </div>
                    <p className="text-[11px] text-metro-muted leading-snug line-clamp-2">
                      {item.caption}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isPinned && (
                      <button
                        type="button"
                        disabled={pinningId === item.id}
                        onClick={() => handlePinItem(item)}
                        title="Pin to document Marks"
                        aria-label={`Pin ${item.label}`}
                        className="h-5 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-[10px] text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <Pin className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        ctx.jumpToTarget({
                          docId: doc.id,
                          page: item.page,
                          bbox: item.bbox,
                          flash: true,
                        });
                        onClose();
                      }}
                      className="min-w-7 h-5 px-1.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold tabular-nums rounded-[2px] cursor-pointer"
                    >
                      p.{pLabel}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default FigureExtractorPlugin;
