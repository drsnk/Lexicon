import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  FileText,
  Library,
  CaseSensitive,
  WholeWord,
  ChevronUp,
  ChevronDown,
  Pin,
  Loader2,
} from 'lucide-react';
import type { LexiconDocument, NormalizedRect } from '../db/schema';
import {
  searchDocuments,
  type DocumentSearchResponse,
  type DocumentSearchResult,
  type DocumentSearchScope,
} from '../utils/documentSearch';

interface SearchModalProps {
  open: boolean;
  documents: LexiconDocument[];
  activeDocId: string | null;
  openDocIds?: string[];
  onClose: () => void;
  onJumpToResult: (target: {
    docId: string;
    page: number;
    bbox?: NormalizedRect;
    flash: boolean;
  }) => void;
}

function renderHighlightedSnippet(
  snippet: string,
  ranges: Array<{ start: number; end: number }>
): React.ReactNode {
  if (ranges.length === 0) return snippet;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < ranges.length; i++) {
    const { start, end } = ranges[i];
    if (start < cursor) continue;
    if (start > cursor) {
      nodes.push(snippet.slice(cursor, start));
    }
    nodes.push(
      <mark
        key={`m-${i}-${start}`}
        className="bg-metro-accent-soft text-metro-accent font-semibold rounded-[1px] px-0.5"
      >
        {snippet.slice(start, end)}
      </mark>
    );
    cursor = end;
  }
  if (cursor < snippet.length) {
    nodes.push(snippet.slice(cursor));
  }
  return nodes;
}

const EMPTY_RESPONSE: DocumentSearchResponse = {
  results: [],
  totalMatches: 0,
  totalPagesSearched: 0,
  truncated: false,
};

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  documents,
  activeDocId,
  openDocIds,
  onClose,
  onJumpToResult,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<DocumentSearchScope>(() =>
    activeDocId ? 'current' : 'all'
  );
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [docFilterId, setDocFilterId] = useState<string>('all');
  const [searching, setSearching] = useState(false);
  const [response, setResponse] = useState<DocumentSearchResponse>(EMPTY_RESPONSE);
  const [activeIndex, setActiveIndex] = useState(0);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? null,
    [documents, activeDocId]
  );

  // Focus & select query cleanly whenever opened
  useEffect(() => {
    if (!open) return;
    if (!activeDocId && scope === 'current') {
      setScope('all');
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open, activeDocId, scope]);

  // Dismiss on outside click when unpinned
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (pinned) return;
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        // Ignore clicks on the top-bar search toggle so it can toggle cleanly
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-ui-id="btn-doc-search"]')) return;
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, pinned, onClose]);

  // Reset per-doc filter when scope changes
  useEffect(() => {
    setDocFilterId('all');
  }, [scope]);

  // Debounced local-first search across memory + IndexedDB pageTexts
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      reqIdRef.current += 1;
      setResponse(EMPTY_RESPONSE);
      setSearching(false);
      setActiveIndex(0);
      return;
    }

    const reqId = ++reqIdRef.current;
    setSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await searchDocuments({
          query: trimmed,
          scope,
          activeDocId,
          openDocIds,
          documents,
          caseSensitive,
          wholeWord,
          maxResults: 120,
        });
        if (reqIdRef.current !== reqId) return;
        setResponse(res);
        setActiveIndex(0);
      } finally {
        if (reqIdRef.current === reqId) setSearching(false);
      }
    }, 110);

    return () => window.clearTimeout(timer);
  }, [open, query, scope, activeDocId, openDocIds, documents, caseSensitive, wholeWord]);

  const matchingDocOptions = useMemo(() => {
    if (scope === 'current') return [];
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const r of response.results) {
      const existing = map.get(r.docId);
      if (existing) existing.count += r.matchCount;
      else map.set(r.docId, { id: r.docId, title: r.docTitle, count: r.matchCount });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [response.results, scope]);

  useEffect(() => {
    if (
      docFilterId !== 'all' &&
      !matchingDocOptions.some((d) => d.id === docFilterId)
    ) {
      setDocFilterId('all');
    }
  }, [docFilterId, matchingDocOptions]);

  const visibleResults = useMemo(() => {
    if (scope === 'current' || docFilterId === 'all') return response.results;
    return response.results.filter((r) => r.docId === docFilterId);
  }, [response.results, scope, docFilterId]);

  useEffect(() => {
    if (activeIndex >= visibleResults.length) {
      setActiveIndex(Math.max(0, visibleResults.length - 1));
    }
  }, [activeIndex, visibleResults.length]);

  // Keep active row scrolled into view
  useEffect(() => {
    if (!open || visibleResults.length === 0) return;
    const el = listRef.current?.querySelector(`[data-search-idx="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex, visibleResults.length]);

  const jumpTo = useCallback(
    (item: DocumentSearchResult, closeAfter = false) => {
      onJumpToResult({
        docId: item.docId,
        page: item.page,
        bbox: item.bbox,
        flash: Boolean(item.bbox),
      });
      if (closeAfter && !pinned) {
        onClose();
      }
    },
    [onJumpToResult, onClose, pinned]
  );

  const stepMatch = useCallback(
    (delta: 1 | -1) => {
      if (visibleResults.length === 0) return;
      const nextIdx = (activeIndex + delta + visibleResults.length) % visibleResults.length;
      setActiveIndex(nextIdx);
      jumpTo(visibleResults[nextIdx], false);
    },
    [activeIndex, visibleResults, jumpTo]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleResults.length > 0) {
        setActiveIndex((prev) => (prev + 1) % visibleResults.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleResults.length > 0) {
        setActiveIndex((prev) => (prev - 1 + visibleResults.length) % visibleResults.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visibleResults.length > 0) {
        if (e.shiftKey) {
          stepMatch(-1);
        } else {
          jumpTo(visibleResults[activeIndex], false);
        }
      }
    }
  };

  if (!open) return null;

  const hasQuery = query.trim().length > 0;
  const isIndexingActive =
    scope === 'current'
      ? activeDoc?.indexingComplete === false
      : documents.some((d) => d.indexingComplete === false);

  return (
    <div
      className="fixed inset-x-0 top-12 z-50 flex justify-center px-3 pointer-events-none"
      data-ui-id="doc-search-overlay"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Search documents"
        onKeyDown={handleKeyDown}
        className="pointer-events-auto w-full max-w-xl border border-metro-border bg-metro-surface rounded-[2px] shadow-xl overflow-hidden flex flex-col max-h-[calc(100dvh-4.5rem)]"
      >
        {/* Top Search Input Row */}
        <div className="px-2.5 h-11 border-b border-metro-border bg-metro-bg flex items-center gap-1.5 shrink-0">
          {searching ? (
            <Loader2 className="w-4 h-4 text-metro-accent shrink-0 animate-spin" />
          ) : (
            <Search className="w-4 h-4 text-metro-muted shrink-0" />
          )}

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={scope === 'current' ? 'Search document…' : 'Search all documents…'}
            aria-label="Search query"
            className="flex-1 min-w-0 h-8 bg-transparent text-xs text-metro-ink placeholder:text-metro-muted/80 focus:outline-none"
          />

          {hasQuery && visibleResults.length > 0 && (
            <div className="flex items-center gap-0.5 shrink-0 pr-1 border-r border-metro-border mr-0.5">
              <span className="text-[10px] font-mono tabular-nums text-metro-muted px-1">
                {activeIndex + 1}/{visibleResults.length}
              </span>
              <button
                type="button"
                onClick={() => stepMatch(-1)}
                title="Previous match (Shift+Enter)"
                aria-label="Previous match"
                className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                title="Next match (Enter)"
                aria-label="Next match"
                className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title="Match case"
            aria-label="Match case"
            aria-pressed={caseSensitive}
            className={`h-6 w-6 flex items-center justify-center rounded-[2px] border cursor-pointer shrink-0 ${
              caseSensitive
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                : 'border-transparent text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <CaseSensitive className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setWholeWord((v) => !v)}
            title="Whole word"
            aria-label="Whole word"
            aria-pressed={wholeWord}
            className={`h-6 w-6 flex items-center justify-center rounded-[2px] border cursor-pointer shrink-0 ${
              wholeWord
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                : 'border-transparent text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <WholeWord className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setPinned((v) => !v)}
            title={pinned ? 'Unpin panel' : 'Keep panel open'}
            aria-label={pinned ? 'Unpin search panel' : 'Keep search panel open'}
            aria-pressed={pinned}
            className={`h-6 w-6 flex items-center justify-center rounded-[2px] border cursor-pointer shrink-0 ${
              pinned
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                : 'border-transparent text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          {hasQuery && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              title="Clear query"
              aria-label="Clear query"
              className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Close (Esc)"
            aria-label="Close search"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope & Status Strip */}
        <div className="px-2.5 py-1.5 border-b border-metro-border bg-metro-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <div className="flex items-center border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
              <button
                type="button"
                disabled={!activeDocId}
                onClick={() => setScope('current')}
                title="Current document"
                aria-label="Search current document"
                aria-pressed={scope === 'current'}
                className={`h-6 px-2 flex items-center gap-1 text-[11px] font-medium cursor-pointer disabled:opacity-40 ${
                  scope === 'current'
                    ? 'bg-metro-ink text-metro-bg'
                    : 'text-metro-muted hover:text-metro-ink'
                }`}
              >
                <FileText className="w-3 h-3" />
                <span className="truncate max-w-[120px]">
                  {activeDoc ? activeDoc.title : 'Current'}
                </span>
              </button>
              {openDocIds && openDocIds.length > 1 && (
                <button
                  type="button"
                  onClick={() => setScope('open')}
                  title="Search open/split documents"
                  aria-label="Search open documents"
                  aria-pressed={scope === 'open'}
                  className={`h-6 px-2 flex items-center gap-1 text-[11px] font-medium border-l border-metro-border cursor-pointer ${
                    scope === 'open'
                      ? 'bg-metro-ink text-metro-bg'
                      : 'text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  <span>Open ({openDocIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setScope('all')}
                title="All documents"
                aria-label="Search all documents"
                aria-pressed={scope === 'all'}
                className={`h-6 px-2 flex items-center gap-1 text-[11px] font-medium border-l border-metro-border cursor-pointer ${
                  scope === 'all'
                    ? 'bg-metro-ink text-metro-bg'
                    : 'text-metro-muted hover:text-metro-ink'
                }`}
              >
                <Library className="w-3 h-3" />
                <span>All ({documents.length})</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-metro-muted shrink-0">
            {isIndexingActive && (
              <span title="Background text indexing in progress" className="text-metro-accent">
                indexing…
              </span>
            )}
            {hasQuery && !searching && (
              <span>
                {response.totalMatches} hit{response.totalMatches === 1 ? '' : 's'}
                {response.truncated ? '+' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Dynamic Per-Document Filter Chips (only when searching multi-doc & >1 doc matches) */}
        {scope !== 'current' && matchingDocOptions.length > 1 && (
          <div className="px-2.5 py-1.5 border-b border-metro-border bg-metro-bg/60 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setDocFilterId('all')}
              aria-pressed={docFilterId === 'all'}
              className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border shrink-0 cursor-pointer ${
                docFilterId === 'all'
                  ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                  : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
              }`}
            >
              All
            </button>
            {matchingDocOptions.map((d) => {
              const active = docFilterId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDocFilterId(active ? 'all' : d.id)}
                  aria-pressed={active}
                  title={d.title}
                  className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border shrink-0 flex items-center gap-1 max-w-[160px] cursor-pointer ${
                    active
                      ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                      : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink hover:border-metro-accent'
                  }`}
                >
                  <span className="truncate">{d.title}</span>
                  <span className="opacity-75 tabular-nums">{d.count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Results List */}
        {hasQuery && (
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg"
          >
            {!searching && visibleResults.length === 0 ? (
              <div className="py-8 px-4 flex flex-col items-center gap-1.5 text-metro-muted">
                <Search className="w-5 h-5 opacity-35" />
                <span className="text-[11px] font-mono">0</span>
              </div>
            ) : (
              visibleResults.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-search-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      setActiveIndex(idx);
                      jumpTo(item, !pinned);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-start gap-2.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-metro-surface-alt'
                        : 'bg-metro-bg hover:bg-metro-surface'
                    }`}
                  >
                    <span
                      title={`Page ${item.studyPageLabel}`}
                      className={`mt-0.5 min-w-6 h-5 px-1 rounded-full border text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                          : 'border-metro-border bg-metro-surface text-metro-accent'
                      }`}
                    >
                      {item.studyPageLabel}
                    </span>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      {(scope !== 'current' || item.matchCount > 1) && (
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-metro-muted">
                          {scope !== 'current' ? (
                            <span className="truncate font-medium text-metro-ink/80">
                              {item.docTitle}
                            </span>
                          ) : (
                            <span />
                          )}
                          {item.matchCount > 1 && (
                            <span className="tabular-nums shrink-0">×{item.matchCount}</span>
                          )}
                        </div>
                      )}
                      <p
                        className={`text-xs leading-snug text-metro-ink line-clamp-2 ${
                          item.isHeading ? 'font-semibold' : 'font-serif'
                        }`}
                      >
                        {renderHighlightedSnippet(item.snippet, item.matchRanges)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
