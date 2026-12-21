import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  FileText,
  Highlighter,
  Layers,
  LayoutGrid,
  Library,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  getAllFlashcards,
  getAllHighlights,
  type LexiconDocument,
} from '../db/schema';

interface LibraryViewProps {
  documents: LexiconDocument[];
  openDocIds: string[];
  activeDocId: string | null;
  activeDocTitle?: string | null;
  importing: boolean;
  importStatus?: string | null;
  importError?: string | null;
  canReturnToReader: boolean;
  onReturnToReader: () => void;
  onImportFiles: (files: FileList) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
}

type SortKey = 'recent' | 'title' | 'progress' | 'pages';
type ViewMode = 'grid' | 'list';

interface DocStudyStats {
  highlights: number;
  cards: number;
  dueCards: number;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getProgressPct(doc: LexiconDocument): number {
  const total = Math.max(1, doc.pageCount || doc.studyPageCount || 1);
  const current = Math.max(1, Math.min(total, doc.lastPage || 1));
  if (current <= 1 && doc.lastOpenedAt <= doc.addedAt) return 0;
  return Math.min(100, Math.round((current / total) * 100));
}

function formatRelativeTime(ts: number): string {
  if (!ts) return '—';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

const VIEW_PREF_KEY = 'lexicon-library-view-v1';

export const LibraryView: React.FC<LibraryViewProps> = ({
  documents,
  openDocIds,
  activeDocId,
  activeDocTitle,
  importing,
  importStatus,
  importError,
  canReturnToReader,
  onReturnToReader,
  onImportFiles,
  onOpenDocument,
  onDeleteDocument,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return window.localStorage.getItem(VIEW_PREF_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statsByDoc, setStatsByDoc] = useState<Record<string, DocStudyStats>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_PREF_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [allHl, allCards] = await Promise.all([getAllHighlights(), getAllFlashcards()]);
        if (cancelled) return;
        const now = Date.now();
        const next: Record<string, DocStudyStats> = {};
        for (const h of allHl) {
          const entry = next[h.docId] ?? { highlights: 0, cards: 0, dueCards: 0 };
          entry.highlights += 1;
          next[h.docId] = entry;
        }
        for (const c of allCards) {
          const entry = next[c.docId] ?? { highlights: 0, cards: 0, dueCards: 0 };
          entry.cards += 1;
          if (c.dueDate <= now) entry.dueCards += 1;
          next[c.docId] = entry;
        }
        setStatsByDoc(next);
      } catch {
        // leave stats empty if IndexedDB query fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documents.length]);

  const openSet = useMemo(() => new Set(openDocIds), [openDocIds]);

  const totalStats = useMemo(() => {
    let pages = 0;
    let highlights = 0;
    let cards = 0;
    let due = 0;
    for (const d of documents) pages += d.studyPageCount || d.pageCount || 0;
    for (const s of Object.values(statsByDoc)) {
      highlights += s.highlights;
      cards += s.cards;
      due += s.dueCards;
    }
    return { docs: documents.length, pages, highlights, cards, due };
  }, [documents, statsByDoc]);

  const visibleDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? documents.filter(
          (d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)
        )
      : [...documents];
    filtered.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'progress') return getProgressPct(b) - getProgressPct(a);
      if (sortBy === 'pages') return (b.pageCount || 0) - (a.pageCount || 0);
      return (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0);
    });
    return filtered;
  }, [documents, query, sortBy]);

  const recentDoc = useMemo(() => {
    if (documents.length === 0) return null;
    return [...documents].sort(
      (a, b) => (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0)
    )[0];
  }, [documents]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <main
      data-ui-id="integrated-library-view"
      className="flex-1 min-w-0 h-full bg-metro-bg flex flex-col overflow-hidden relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingOver) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Integrated Library Header Bar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-metro-border bg-metro-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {canReturnToReader && (
            <button
              type="button"
              onClick={onReturnToReader}
              title={activeDocTitle ? `Back to ${activeDocTitle}` : 'Back to Reader'}
              aria-label="Back to Reader"
              className="h-7 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent hover:text-metro-accent rounded-[2px] flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reader</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <Library className="w-4 h-4 text-metro-accent shrink-0" />
            <h1 className="text-sm font-semibold text-metro-ink truncate">Library</h1>
            <span className="text-[11px] font-mono tabular-nums text-metro-muted">
              {totalStats.docs}
            </span>
          </div>
          <div className="hidden md:flex items-center gap-3 pl-3 ml-1 border-l border-metro-border text-[11px] font-mono tabular-nums text-metro-muted">
            <span className="inline-flex items-center gap-1" title="Total highlights">
              <Highlighter className="w-3 h-3" />
              {totalStats.highlights}
            </span>
            <span className="inline-flex items-center gap-1" title="Total flashcards">
              <Layers className="w-3 h-3" />
              {totalStats.cards}
              {totalStats.due > 0 && (
                <span className="text-metro-accent font-semibold">({totalStats.due} due)</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter PDFs..."
              aria-label="Filter library documents"
              className="w-36 sm:w-48 h-7 pl-7 pr-6 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center border border-metro-border bg-metro-bg rounded-[2px] h-7 px-1.5 gap-1">
            <ArrowUpDown className="w-3 h-3 text-metro-muted shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort documents"
              className="bg-transparent text-[11px] text-metro-ink focus:outline-none cursor-pointer"
            >
              <option value="recent">Recent</option>
              <option value="title">Title</option>
              <option value="progress">Progress</option>
              <option value="pages">Pages</option>
            </select>
          </div>

          <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`h-7 w-7 flex items-center justify-center cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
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
            data-ui-id="btn-import-pdf"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2.5 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (e.target.files && e.target.files.length > 0) {
                await onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* Status banners */}
      {importing && importStatus && (
        <div className="px-4 py-1.5 border-b border-metro-border bg-metro-accent-soft text-[11px] font-mono text-metro-accent flex items-center gap-2 shrink-0">
          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
          <span className="truncate">{importStatus}</span>
        </div>
      )}
      {importError && (
        <div className="px-4 py-1.5 border-b border-metro-danger bg-metro-surface text-[11px] text-metro-danger shrink-0">
          {importError}
        </div>
      )}

      {/* Drag-and-drop full-pane overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 bg-metro-bg/85 border-2 border-dashed border-metro-accent flex flex-col items-center justify-center gap-2 text-metro-accent pointer-events-none">
          <Upload className="w-8 h-8" />
          <span className="text-sm font-semibold">Drop PDF files to add to Library</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Quick Resume Strip (shown when no search filter and a recent doc exists) */}
        {!query && recentDoc && documents.length > 1 && (
          <div className="border border-metro-border bg-metro-surface rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 border border-metro-accent/40 bg-metro-accent-soft text-metro-accent flex items-center justify-center rounded-[2px] shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-metro-muted">
                  Continue Reading
                </div>
                <div className="text-xs font-semibold text-metro-ink truncate">
                  {recentDoc.title}
                </div>
                <div className="text-[10.5px] font-mono tabular-nums text-metro-muted">
                  Page {recentDoc.lastPage || 1} of {recentDoc.pageCount} · {getProgressPct(recentDoc)}% ·{' '}
                  {formatRelativeTime(recentDoc.lastOpenedAt || recentDoc.addedAt)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenDocument(recentDoc.id)}
              className="h-7 px-3 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] cursor-pointer shrink-0"
            >
              Resume
            </button>
          </div>
        )}

        {visibleDocs.length === 0 ? (
          <div className="border border-dashed border-metro-border bg-metro-surface py-14 px-6 rounded-[2px] flex flex-col items-center gap-3 text-center">
            <FileText className="w-8 h-8 text-metro-muted opacity-40" />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-metro-ink">
                {query ? 'No matching PDFs' : 'Your Library is empty'}
              </div>
              <p className="text-[11px] text-metro-muted">
                {query
                  ? 'Try clearing your filter or search term.'
                  : 'Drop PDFs anywhere here or import from your device.'}
              </p>
            </div>
            {!query && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Import PDF</span>
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleDocs.map((doc) => {
              const isActive = doc.id === activeDocId;
              const isOpenTab = openSet.has(doc.id);
              const pct = getProgressPct(doc);
              const stats = statsByDoc[doc.id] ?? { highlights: 0, cards: 0, dueCards: 0 };
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenDocument(doc.id);
                    }
                  }}
                  className={`border rounded-[2px] p-3 flex flex-col gap-2.5 cursor-pointer transition-colors ${
                    isActive
                      ? 'border-metro-accent bg-metro-accent-soft/40'
                      : 'border-metro-border bg-metro-surface hover:border-metro-accent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <FileText
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isActive ? 'text-metro-accent' : 'text-metro-muted'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-metro-ink line-clamp-2 leading-snug">
                          {doc.title}
                        </div>
                        <div className="mt-0.5 text-[10.5px] font-mono tabular-nums text-metro-muted">
                          {doc.studyPageCount || doc.pageCount}p · {formatFileSize(doc.sizeBytes)}
                        </div>
                      </div>
                    </div>
                    {(isActive || isOpenTab) && (
                      <span
                        className={`px-1.5 py-0.5 text-[9.5px] font-mono uppercase border rounded-[1px] shrink-0 ${
                          isActive
                            ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                            : 'bg-metro-bg text-metro-muted border-metro-border'
                        }`}
                      >
                        {isActive ? 'Active' : 'Open'}
                      </span>
                    )}
                  </div>

                  {/* Reading progress bar */}
                  <div className="space-y-1">
                    <div className="h-1 w-full bg-metro-bg border border-metro-border/50 overflow-hidden">
                      <div
                        className="h-full bg-metro-accent"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-metro-muted">
                      <span>
                        p.{doc.lastPage || 1}/{doc.pageCount} ({pct}%)
                      </span>
                      <span>{formatRelativeTime(doc.lastOpenedAt || doc.addedAt)}</span>
                    </div>
                  </div>

                  {/* Footer metrics + delete */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-metro-border/60">
                    <div className="flex items-center gap-2.5 text-[10.5px] font-mono tabular-nums text-metro-muted">
                      <span className="inline-flex items-center gap-1" title="Highlights">
                        <Highlighter className="w-3 h-3" />
                        {stats.highlights}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Flashcards">
                        <Layers className="w-3 h-3" />
                        {stats.cards}
                        {stats.dueCards > 0 && (
                          <span className="text-metro-accent font-semibold">
                            ·{stats.dueCards}
                          </span>
                        )}
                      </span>
                      {doc.indexingComplete === false && doc.pageCount > 60 && (
                        <span className="text-metro-accent">
                          {doc.indexedPageCount ?? 0}/{doc.pageCount}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteDocument(doc.id);
                            }}
                            title="Confirm delete"
                            aria-label={`Confirm delete ${doc.title}`}
                            className="h-6 px-1.5 bg-metro-danger text-white text-[10px] font-mono font-semibold rounded-[2px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Del</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            title="Cancel"
                            aria-label="Cancel delete"
                            className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          title="Remove from Library"
                          aria-label={`Remove ${doc.title}`}
                          className="h-6 w-6 text-metro-muted hover:text-metro-danger hover:bg-metro-bg rounded-[2px] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="border border-metro-border rounded-[2px] divide-y divide-metro-border bg-metro-surface overflow-hidden">
            {visibleDocs.map((doc) => {
              const isActive = doc.id === activeDocId;
              const isOpenTab = openSet.has(doc.id);
              const pct = getProgressPct(doc);
              const stats = statsByDoc[doc.id] ?? { highlights: 0, cards: 0, dueCards: 0 };
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => onOpenDocument(doc.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenDocument(doc.id);
                    }
                  }}
                  className={`px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                    isActive
                      ? 'bg-metro-accent-soft/45'
                      : 'hover:bg-metro-bg'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <FileText
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-metro-accent' : 'text-metro-muted'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-metro-ink truncate">
                          {doc.title}
                        </span>
                        {(isActive || isOpenTab) && (
                          <span
                            className={`px-1 py-0 text-[9px] font-mono uppercase border rounded-[1px] shrink-0 ${
                              isActive
                                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                : 'bg-metro-bg text-metro-muted border-metro-border'
                            }`}
                          >
                            {isActive ? 'Active' : 'Open'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10.5px] font-mono tabular-nums text-metro-muted flex items-center gap-2">
                        <span>{doc.studyPageCount || doc.pageCount}p</span>
                        <span>·</span>
                        <span>{formatFileSize(doc.sizeBytes)}</span>
                        <span>·</span>
                        <span>{pct}% read</span>
                        {stats.highlights > 0 && (
                          <>
                            <span>·</span>
                            <span>{stats.highlights} hl</span>
                          </>
                        )}
                        {stats.cards > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {stats.cards} cards
                              {stats.dueCards > 0 ? ` (${stats.dueCards} due)` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block w-20 shrink-0">
                    <div className="h-1 w-full bg-metro-bg border border-metro-border/50 overflow-hidden">
                      <div className="h-full bg-metro-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteDocument(doc.id);
                          }}
                          className="h-6 px-1.5 bg-metro-danger text-white text-[10px] font-mono font-semibold rounded-[2px] cursor-pointer"
                        >
                          Del
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted rounded-[2px] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        title="Remove from Library"
                        aria-label={`Remove ${doc.title}`}
                        className="h-7 w-7 text-metro-muted hover:text-metro-danger hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};
