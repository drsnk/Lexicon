import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FlipHorizontal2,
  Folder,
  FolderOpen,
  Layers,
  LayoutGrid,
  RotateCcw,
  ScanEye,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  TextCursorInput,
  X,
} from 'lucide-react';
import { DEFAULT_DECK_FILTER } from '../../utils/deckUtils';
import {
  countForScope,
  isDeckCoveredByAncestor,
  isDeckSelected,
  isTagSelected,
  UNTAGGED_FILTER,
  type StudyCardTypeFilter,
  type StudyDeckTreeNode,
  type StudyDocStat,
  type StudyFilterState,
  type StudyScope,
  type StudyTagStat,
  type TagMatchMode,
} from './studyFilters';

export type StudyFilterMenu = 'sources' | 'decks' | 'tags' | 'more';

interface StudyFilterBarProps {
  filters: StudyFilterState;
  activeDocId: string | null;
  docStats: StudyDocStat[];
  deckTree: StudyDeckTreeNode[];
  generalDeckStats: { total: number; due: number; fresh: number };
  allDeckStats: { total: number; due: number; fresh: number };
  tagStats: StudyTagStat[];
  untaggedStats: { total: number; due: number; fresh: number };
  matchedCount: number;
  hiddenCount: number;
  activeFilterCount: number;
  openMenu: StudyFilterMenu | null;
  onChangeOpenMenu: (next: StudyFilterMenu | null) => void;
  onToggleDoc: (docId: string) => void;
  onToggleAllDocs: () => void;
  onToggleDeck: (path: string) => void;
  onClearDecks: () => void;
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
  onChangeTagMatchMode: (mode: TagMatchMode) => void;
  onToggleType: (type: StudyCardTypeFilter) => void;
  onChangeScope: (scope: StudyScope) => void;
  onChangePageFrom: (value: string) => void;
  onChangePageTo: (value: string) => void;
  onToggleIncludeHidden: () => void;
  onResetAll: () => void;
}

function nodeMatchesSearch(node: StudyDeckTreeNode, query: string): boolean {
  if (!query) return true;
  if (node.path.toLowerCase().includes(query) || node.name.toLowerCase().includes(query)) {
    return true;
  }
  return node.children.some((child) => nodeMatchesSearch(child, query));
}

function countTreeNodes(nodes: StudyDeckTreeNode[]): number {
  let total = 0;
  for (const n of nodes) total += 1 + countTreeNodes(n.children);
  return total;
}

/**
 * Compact single-row filter bar whose Sources, Decks & Subdecks, Tags, and
 * Type/Scope/Page popovers float over the recall stage so the flashcard
 * keeps virtually the entire viewport.
 */
export const StudyFilterBar: React.FC<StudyFilterBarProps> = ({
  filters,
  activeDocId,
  docStats,
  deckTree,
  generalDeckStats,
  allDeckStats,
  tagStats,
  untaggedStats,
  matchedCount,
  hiddenCount,
  activeFilterCount,
  openMenu,
  onChangeOpenMenu,
  onToggleDoc,
  onToggleAllDocs,
  onToggleDeck,
  onClearDecks,
  onToggleTag,
  onClearTags,
  onChangeTagMatchMode,
  onToggleType,
  onChangeScope,
  onChangePageFrom,
  onChangePageTo,
  onToggleIncludeHidden,
  onResetAll,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set());
  const [deckQuery, setDeckQuery] = useState('');
  const [tagQuery, setTagQuery] = useState('');

  // Close open popover on outside click
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onChangeOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [openMenu, onChangeOpenMenu]);

  const totalDeckNodes = useMemo(() => countTreeNodes(deckTree), [deckTree]);
  const cleanDeckQuery = deckQuery.trim().toLowerCase();
  const cleanTagQuery = tagQuery.trim().toLowerCase();

  const visibleTags = useMemo(() => {
    if (!cleanTagQuery) return tagStats;
    return tagStats.filter(
      (t) => t.key.includes(cleanTagQuery) || isTagSelected(t.tag, filters.selectedTags)
    );
  }, [tagStats, cleanTagQuery, filters.selectedTags]);

  const toggleMenu = (menu: StudyFilterMenu) => {
    onChangeOpenMenu(openMenu === menu ? null : menu);
  };

  const toggleCollapse = (path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  // Concise trigger labels
  const docsRestricted = docStats.length > 0 && filters.selectedDocIds.size < docStats.length;
  const docsLabel = docsRestricted
    ? `${filters.selectedDocIds.size}/${docStats.length} Sources`
    : 'Sources';

  const decksRestricted = filters.selectedDecks.size > 0;
  const decksLabel = useMemo(() => {
    if (filters.selectedDecks.size === 0) return 'Decks';
    if (filters.selectedDecks.size === 1) {
      const only = Array.from(filters.selectedDecks)[0];
      if (only === DEFAULT_DECK_FILTER) return 'General';
      const parts = only.split('::');
      return parts[parts.length - 1];
    }
    return `${filters.selectedDecks.size} Decks`;
  }, [filters.selectedDecks]);

  const tagsRestricted = filters.selectedTags.size > 0;
  const tagsLabel = useMemo(() => {
    if (filters.selectedTags.size === 0) return 'Tags';
    if (filters.selectedTags.size === 1) {
      const only = Array.from(filters.selectedTags)[0];
      return only === UNTAGGED_FILTER ? 'Untagged' : `#${only}`;
    }
    return `${filters.selectedTags.size} Tags`;
  }, [filters.selectedTags]);

  const moreActiveCount =
    (!filters.selectedTypes.has('all') ? 1 : 0) +
    (filters.scope !== 'all' ? 1 : 0) +
    (filters.pageFrom.trim() || filters.pageTo.trim() ? 1 : 0) +
    (filters.includeHidden ? 1 : 0);

  const moreLabel =
    filters.scope === 'due'
      ? 'Due'
      : filters.scope === 'new'
      ? 'New'
      : 'Filter';

  const allDocsSelected = docStats.length > 0 && filters.selectedDocIds.size === docStats.length;
  const allDecksActive = filters.selectedDecks.size === 0;
  const allTagsActive = filters.selectedTags.size === 0;
  const generalSelected = isDeckSelected(DEFAULT_DECK_FILTER, filters.selectedDecks);
  const untaggedSelected = isTagSelected(UNTAGGED_FILTER, filters.selectedTags);
  const allDeckCount = countForScope(allDeckStats, filters.scope);
  const generalCount = countForScope(generalDeckStats, filters.scope);
  const untaggedCount = countForScope(untaggedStats, filters.scope);

  const renderDeckNodes = (
    nodes: StudyDeckTreeNode[],
    nested = false
  ): React.ReactNode =>
    nodes.map((node) => {
      if (!nodeMatchesSearch(node, cleanDeckQuery)) return null;
      const hasChildren = node.children.length > 0;
      const expanded = cleanDeckQuery ? true : !collapsedPaths.has(node.path);
      const selected = isDeckSelected(node.path, filters.selectedDecks);
      const coveredByParent = isDeckCoveredByAncestor(node.path, filters.selectedDecks);
      const scopedCount = countForScope(
        { total: node.scopeTotal, due: node.scopeDue, fresh: node.scopeFresh },
        filters.scope
      );

      return (
        <div
          key={node.path}
          className={nested ? 'border-l border-metro-border/70 ml-3 pl-1.5' : undefined}
        >
          <div
            className={`px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-1.5 text-[11px] ${
              selected
                ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                : coveredByParent
                ? 'bg-metro-accent-soft/40 text-metro-ink'
                : 'hover:bg-metro-surface-alt text-metro-ink'
            }`}
          >
            <div className="flex items-center gap-1 min-w-0 flex-1">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleCollapse(node.path)}
                  aria-label={expanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                  className="w-4 h-4 flex items-center justify-center text-metro-muted hover:text-metro-ink shrink-0 cursor-pointer"
                >
                  <ChevronRight
                    className={`w-3 h-3 transition-transform ${
                      expanded ? 'rotate-90 text-metro-accent' : ''
                    }`}
                  />
                </button>
              ) : (
                <span className="w-4 h-4 shrink-0" />
              )}

              <button
                type="button"
                onClick={() => onToggleDeck(node.path)}
                aria-pressed={selected || coveredByParent}
                title={
                  coveredByParent
                    ? `Included via parent deck (${node.path})`
                    : `${node.path} (${node.scopeDue} due / ${node.scopeFresh} new / ${node.scopeTotal} total)`
                }
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <span
                  className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                    selected
                      ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                      : coveredByParent
                      ? 'border-metro-accent/60 bg-metro-accent-soft text-metro-accent'
                      : 'border-metro-border bg-metro-bg'
                  }`}
                >
                  {(selected || coveredByParent) && <Check className="w-2.5 h-2.5" />}
                </span>
                {hasChildren && expanded ? (
                  <FolderOpen className="w-3 h-3 text-metro-accent shrink-0" />
                ) : (
                  <Folder className="w-3 h-3 text-metro-muted shrink-0" />
                )}
                <span
                  className={`truncate ${
                    scopedCount === 0 && !selected && !coveredByParent ? 'text-metro-muted' : ''
                  }`}
                >
                  {node.name}
                </span>
              </button>
            </div>

            <span
              className={`text-[10px] font-mono tabular-nums shrink-0 ${
                scopedCount > 0 ? 'text-metro-muted' : 'text-metro-muted/50'
              }`}
            >
              {scopedCount}
            </span>
          </div>

          {hasChildren && expanded && (
            <div className="mt-0.5 space-y-0.5">{renderDeckNodes(node.children, true)}</div>
          )}
        </div>
      );
    });

  const triggerClass = (isOpen: boolean, isActive: boolean) =>
    `h-7 px-2 border rounded-[2px] flex items-center gap-1 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
      isOpen
        ? 'border-metro-ink bg-metro-ink text-metro-bg'
        : isActive
        ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
        : 'border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt'
    }`;

  const popoverClass =
    'fixed top-[50px] left-2 right-2 sm:absolute sm:top-full sm:left-0 sm:right-auto sm:mt-1.5 sm:w-72 z-40 border border-metro-border bg-metro-surface shadow-lg rounded-[2px] overflow-hidden';

  return (
    <div
      ref={rootRef}
      data-ui-id="study-filters"
      className="flex items-center gap-1.5 min-w-0"
    >
      {/* Sources Trigger + Popover */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggleMenu('sources')}
          aria-expanded={openMenu === 'sources'}
          title="Filter by PDF source"
          className={triggerClass(openMenu === 'sources', docsRestricted)}
        >
          <BookOpen className="w-3 h-3 shrink-0" />
          <span className="max-w-[100px] truncate">{docsLabel}</span>
          <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
        </button>

        {openMenu === 'sources' && (
          <div className={popoverClass} role="dialog" aria-label="Filter by PDF source">
            <div className="px-2.5 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted font-semibold">
                PDF Sources
              </span>
              <button
                type="button"
                onClick={onToggleAllDocs}
                className="text-[10px] font-mono text-metro-accent hover:underline flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                <span>{allDocsSelected ? 'Clear' : 'All'}</span>
              </button>
            </div>
            <div className="p-1.5 max-h-60 overflow-y-auto space-y-0.5">
              {docStats.length === 0 ? (
                <p className="px-2 py-2 text-[11px] text-metro-muted">No sources with cards.</p>
              ) : (
                docStats.map((d) => {
                  const active = filters.selectedDocIds.has(d.id);
                  const isCurrent = d.id === activeDocId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onToggleDoc(d.id)}
                      aria-pressed={active}
                      className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-[11px] text-left cursor-pointer ${
                        active
                          ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                          : 'hover:bg-metro-surface-alt text-metro-muted'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                            active
                              ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                              : 'border-metro-border bg-metro-bg'
                          }`}
                        >
                          {active && <Check className="w-2.5 h-2.5" />}
                        </span>
                        {isCurrent && (
                          <span className="w-1.5 h-1.5 rounded-full bg-metro-accent shrink-0" />
                        )}
                        <span className="truncate">{d.title}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-metro-muted shrink-0">
                        {countForScope(d, filters.scope)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Decks & Subdecks Trigger + Popover */}
      <div className="relative">
        <button
          type="button"
          data-ui-id="study-filter-decks-trigger"
          onClick={() => toggleMenu('decks')}
          aria-expanded={openMenu === 'decks'}
          title="Filter by deck or subdeck"
          className={triggerClass(openMenu === 'decks', decksRestricted)}
        >
          <Folder className="w-3 h-3 shrink-0" />
          <span className="max-w-[110px] truncate">{decksLabel}</span>
          <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
        </button>

        {openMenu === 'decks' && (
          <div
            data-ui-id="study-filter-decks"
            className={popoverClass}
            role="dialog"
            aria-label="Filter by deck and subdeck"
          >
            <div className="px-2.5 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted font-semibold">
                Decks &amp; Subdecks
              </span>
              {decksRestricted && (
                <button
                  type="button"
                  onClick={onClearDecks}
                  className="text-[10px] font-mono text-metro-accent hover:underline cursor-pointer"
                >
                  Clear ({filters.selectedDecks.size})
                </button>
              )}
            </div>

            {totalDeckNodes >= 5 && (
              <div className="px-2 py-1.5 border-b border-metro-border/60 relative">
                <Search className="w-3 h-3 text-metro-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={deckQuery}
                  onChange={(e) => setDeckQuery(e.target.value)}
                  placeholder="Filter decks…"
                  aria-label="Filter decks and subdecks"
                  className="w-full h-6 pl-5 pr-5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                />
                {deckQuery && (
                  <button
                    type="button"
                    onClick={() => setDeckQuery('')}
                    aria-label="Clear deck search"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            <div className="p-1.5 max-h-64 overflow-y-auto space-y-0.5">
              <button
                type="button"
                onClick={onClearDecks}
                aria-pressed={allDecksActive}
                className={`w-full px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                  allDecksActive
                    ? 'bg-metro-ink text-metro-bg font-semibold'
                    : 'hover:bg-metro-surface-alt text-metro-ink'
                }`}
              >
                <span className="truncate">All Decks &amp; Subdecks</span>
                <span className="text-[10px] font-mono tabular-nums opacity-80">
                  {allDeckCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onToggleDeck(DEFAULT_DECK_FILTER)}
                aria-pressed={generalSelected}
                className={`w-full px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                  generalSelected
                    ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                    : 'hover:bg-metro-surface-alt text-metro-ink'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                      generalSelected
                        ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                        : 'border-metro-border bg-metro-bg'
                    }`}
                  >
                    {generalSelected && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className="truncate">General (no deck)</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                  {generalCount}
                </span>
              </button>

              {deckTree.length > 0 ? (
                <div className="pt-1 border-t border-metro-border/60 space-y-0.5">
                  {renderDeckNodes(deckTree, false)}
                </div>
              ) : (
                <p className="px-1.5 pt-1.5 pb-1 text-[10.5px] text-metro-muted border-t border-metro-border/60">
                  Use <span className="font-mono">Parent::Sub</span> when editing cards to create decks.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Tags Trigger + Popover */}
      <div className="relative">
        <button
          type="button"
          data-ui-id="study-filter-tags-trigger"
          onClick={() => toggleMenu('tags')}
          aria-expanded={openMenu === 'tags'}
          title="Filter by tag"
          className={triggerClass(openMenu === 'tags', tagsRestricted)}
        >
          <Tag className="w-3 h-3 shrink-0" />
          <span className="max-w-[100px] truncate">{tagsLabel}</span>
          <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
        </button>

        {openMenu === 'tags' && (
          <div
            data-ui-id="study-filter-tags"
            className={popoverClass}
            role="dialog"
            aria-label="Filter by tag"
          >
            <div className="px-2.5 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted font-semibold">
                Tags
              </span>
              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Tag matching mode"
                  className="inline-flex border border-metro-border rounded-[2px] overflow-hidden bg-metro-surface"
                >
                  {(['any', 'all'] as const).map((mode, idx) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onChangeTagMatchMode(mode)}
                      aria-pressed={filters.tagMatchMode === mode}
                      title={
                        mode === 'any'
                          ? 'Match ANY selected tag (OR)'
                          : 'Match ALL selected tags (AND)'
                      }
                      className={`h-4 px-1.5 text-[9.5px] font-mono uppercase cursor-pointer ${
                        idx > 0 ? 'border-l border-metro-border' : ''
                      } ${
                        filters.tagMatchMode === mode
                          ? 'bg-metro-ink text-metro-bg font-semibold'
                          : 'text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {tagsRestricted && (
                  <button
                    type="button"
                    onClick={onClearTags}
                    className="text-[10px] font-mono text-metro-accent hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {tagStats.length >= 6 && (
              <div className="px-2 py-1.5 border-b border-metro-border/60 relative">
                <Search className="w-3 h-3 text-metro-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  placeholder="Filter tags…"
                  aria-label="Filter tags"
                  className="w-full h-6 pl-5 pr-5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                />
                {tagQuery && (
                  <button
                    type="button"
                    onClick={() => setTagQuery('')}
                    aria-label="Clear tag search"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            <div className="p-2 max-h-64 overflow-y-auto space-y-2">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={onClearTags}
                  aria-pressed={allTagsActive}
                  className={`h-6 px-2 text-[10.5px] font-mono rounded-[2px] border cursor-pointer ${
                    allTagsActive
                      ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                  }`}
                >
                  All Tags
                </button>
                <button
                  type="button"
                  onClick={() => onToggleTag(UNTAGGED_FILTER)}
                  aria-pressed={untaggedSelected}
                  className={`h-6 px-2 text-[10.5px] font-mono rounded-[2px] border flex items-center gap-1 cursor-pointer ${
                    untaggedSelected
                      ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink hover:border-metro-accent'
                  }`}
                >
                  <span>Untagged</span>
                  <span className="tabular-nums opacity-75">{untaggedCount}</span>
                </button>
              </div>

              {visibleTags.length > 0 ? (
                <div className="flex items-center gap-1 flex-wrap pt-1.5 border-t border-metro-border/60">
                  {visibleTags.map((t) => {
                    const selected = isTagSelected(t.tag, filters.selectedTags);
                    const scopedCount = countForScope(t, filters.scope);
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => onToggleTag(t.tag)}
                        aria-pressed={selected}
                        title={`#${t.tag} (${t.due} due / ${t.fresh} new / ${t.total} total)`}
                        className={`h-6 px-2 text-[10.5px] font-mono rounded-[2px] border flex items-center gap-1 cursor-pointer ${
                          selected
                            ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                            : scopedCount === 0
                            ? 'bg-metro-bg/60 text-metro-muted/60 border-metro-border/70 hover:text-metro-ink'
                            : 'bg-metro-bg text-metro-ink border-metro-border hover:border-metro-accent'
                        }`}
                      >
                        <span>#{t.tag}</span>
                        <span className="tabular-nums opacity-75">{scopedCount}</span>
                      </button>
                    );
                  })}
                </div>
              ) : tagStats.length === 0 ? (
                <p className="pt-1.5 text-[10.5px] text-metro-muted border-t border-metro-border/60">
                  No tags yet. Tag cards below to filter them here.
                </p>
              ) : (
                <p className="pt-1.5 text-[10.5px] text-metro-muted border-t border-metro-border/60">
                  No tags match “{tagQuery}”.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* More Filters (Scope, Card Type, Page Range, Hidden) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => toggleMenu('more')}
          aria-expanded={openMenu === 'more'}
          title="Scope, card type, page range & hidden cards"
          className={triggerClass(openMenu === 'more', moreActiveCount > 0)}
        >
          <SlidersHorizontal className="w-3 h-3 shrink-0" />
          <span className="hidden sm:inline">{moreLabel}</span>
          {moreActiveCount > 0 && (
            <span className="text-[10px] font-mono font-bold tabular-nums">
              {moreActiveCount}
            </span>
          )}
        </button>

        {openMenu === 'more' && (
          <div
            className="fixed top-[50px] left-2 right-2 sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-1.5 sm:w-72 z-40 border border-metro-border bg-metro-surface shadow-lg rounded-[2px] overflow-hidden"
            role="dialog"
            aria-label="Study session filters"
          >
            <div className="px-2.5 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted font-semibold">
                {matchedCount} {matchedCount === 1 ? 'card' : 'cards'} matched
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                  }}
                  className="text-[10px] font-mono text-metro-accent hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset all</span>
                </button>
              )}
            </div>

            <div className="p-2.5 space-y-3">
              {/* Scope */}
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted">
                  Queue Scope
                </span>
                <div className="grid grid-cols-3 border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
                  {(
                    [
                      { id: 'due' as StudyScope, label: 'Due', icon: Clock },
                      { id: 'new' as StudyScope, label: 'New', icon: Sparkles },
                      { id: 'all' as StudyScope, label: 'All', icon: Layers },
                    ] as const
                  ).map((item, idx) => {
                    const Icon = item.icon;
                    const active = filters.scope === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChangeScope(item.id)}
                        aria-pressed={active}
                        className={`h-7 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                          idx > 0 ? 'border-l border-metro-border' : ''
                        } ${
                          active
                            ? 'bg-metro-accent text-metro-accent-ink font-semibold'
                            : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Card Types */}
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted">
                  Card Type
                </span>
                <div className="grid grid-cols-4 border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
                  {(
                    [
                      { id: 'all' as StudyCardTypeFilter, label: 'All', icon: LayoutGrid },
                      { id: 'qa' as StudyCardTypeFilter, label: 'Card', icon: FlipHorizontal2 },
                      { id: 'cloze' as StudyCardTypeFilter, label: 'Cloze', icon: TextCursorInput },
                      { id: 'image-occlusion' as StudyCardTypeFilter, label: 'Occ', icon: ScanEye },
                    ] as const
                  ).map((item, idx) => {
                    const Icon = item.icon;
                    const active = filters.selectedTypes.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onToggleType(item.id)}
                        title={item.label}
                        aria-label={item.label}
                        aria-pressed={active}
                        className={`h-7 flex items-center justify-center gap-1 text-[10px] font-mono cursor-pointer ${
                          idx > 0 ? 'border-l border-metro-border' : ''
                        } ${
                          active
                            ? 'bg-metro-ink text-metro-bg font-semibold'
                            : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Page Range */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wide text-metro-muted">
                    Page Range
                  </span>
                  {(filters.pageFrom || filters.pageTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangePageFrom('');
                        onChangePageTo('');
                      }}
                      className="text-[10px] font-mono text-metro-accent hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-metro-muted">
                  <input
                    type="number"
                    min={1}
                    value={filters.pageFrom}
                    onChange={(e) => onChangePageFrom(e.target.value)}
                    placeholder="from"
                    aria-label="Filter start page"
                    className="flex-1 min-w-0 h-7 px-2 bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={1}
                    value={filters.pageTo}
                    onChange={(e) => onChangePageTo(e.target.value)}
                    placeholder="to"
                    aria-label="Filter end page"
                    className="flex-1 min-w-0 h-7 px-2 bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                  />
                </div>
              </div>

              {/* Buried / Suspended toggle */}
              {(hiddenCount > 0 || filters.includeHidden) && (
                <button
                  type="button"
                  onClick={onToggleIncludeHidden}
                  aria-pressed={filters.includeHidden}
                  className={`w-full h-7 px-2 border rounded-[2px] flex items-center justify-center gap-1.5 text-[11px] font-mono cursor-pointer ${
                    filters.includeHidden
                      ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                      : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>
                    {filters.includeHidden
                      ? 'Showing buried / suspended'
                      : `Include ${hiddenCount} hidden cards`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Subtle Reset icon button right in the bar if any filter is active */}
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={onResetAll}
          title="Reset all filters"
          aria-label="Reset all filters"
          className="h-7 w-7 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-accent hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
