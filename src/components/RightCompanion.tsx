import React, { useEffect, useMemo, useState } from 'react';
import {
  ListTree,
  Highlighter,
  Trash2,
  Search,
  ScanSearch,
  SlidersHorizontal,
  MessageSquare,
  BoxSelect,
  Image as ImageIcon,
  Quote,
  ChevronRight,
  X,
  BookMarked,
  ChevronsDownUp,
  ChevronsUpDown,
  LayoutGrid,
} from 'lucide-react';
import {
  getStudyPageInfo,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type LexiconDocument,
  type NormalizedRect,
  type StudyTag,
  type TocItem,
} from '../db/schema';
import { TagEditor } from './TagEditor';

export type CompanionTab = 'toc' | 'highlights';

interface RightCompanionProps {
  width: number;
  doc: LexiconDocument | null;
  currentPage: number;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  activeTab: CompanionTab;
  onChangeTab: (tab: CompanionTab) => void;
  onJumpToOutline: (item: TocItem) => void;
  onScanCurrentPageAsToc: (kind: 'toc-page' | 'index-page') => void;
  onJumpToTarget: (target: { docId: string; page: number; bbox?: NormalizedRect; flash?: boolean }) => void;
  onDeleteHighlight: (id: string) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onToggleHighlightTag: (id: string, tag: StudyTag) => void;
  onTogglePinTag: (id: string, tag: StudyTag) => void;
  onRemoveFocusPin: (id: string) => void;
  workspaceTags?: string[];
}

interface TocTreeNode {
  item: TocItem;
  depth: number;
  children: TocTreeNode[];
}

const COLOR_DOTS: Record<HighlightColor, string> = {
  yellow: '#eab308',
  cyan: '#0ea5e9',
  magenta: '#d946ef',
  lime: '#65a30d',
};

function buildTocTree(items: TocItem[]): TocTreeNode[] {
  const roots: TocTreeNode[] = [];
  const stack: TocTreeNode[] = [];

  for (const item of items) {
    const level = Math.max(1, item.level || 1);
    while (stack.length > 0 && Math.max(1, stack[stack.length - 1].item.level || 1) >= level) {
      stack.pop();
    }
    const node: TocTreeNode = {
      item,
      depth: stack.length,
      children: [],
    };
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

function collectParentIds(nodes: TocTreeNode[], out: Set<string>): void {
  for (const n of nodes) {
    if (n.children.length > 0) {
      out.add(n.item.id);
      collectParentIds(n.children, out);
    }
  }
}

function filterTocTree(nodes: TocTreeNode[], query: string): TocTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  const out: TocTreeNode[] = [];
  for (const node of nodes) {
    const matchesSelf = node.item.title.toLowerCase().includes(q);
    const matchingChildren = filterTocTree(node.children, q);
    if (matchesSelf || matchingChildren.length > 0) {
      out.push({
        item: node.item,
        depth: node.depth,
        children: matchesSelf ? node.children : matchingChildren,
      });
    }
  }
  return out;
}

function getCollapsedStorageKey(docId: string): string {
  return `lexicon-toc-collapsed-${docId}`;
}

function loadCollapsedIds(docId: string | undefined): Set<string> {
  if (!docId) return new Set();
  try {
    const raw = window.localStorage.getItem(getCollapsedStorageKey(docId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

const RightCompanionInner: React.FC<RightCompanionProps> = ({
  width,
  doc,
  currentPage,
  highlights,
  focusPins,
  activeTab,
  onChangeTab,
  onJumpToOutline,
  onScanCurrentPageAsToc,
  onJumpToTarget,
  onDeleteHighlight,
  onUpdateHighlightNote,
  onToggleHighlightTag,
  onTogglePinTag,
  onRemoveFocusPin,
  workspaceTags = [],
}) => {
  const [tocFilter, setTocFilter] = useState<'all' | 'toc' | 'index'>('all');
  const [tocSearch, setTocSearch] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => loadCollapsedIds(doc?.id));
  const [hlSearch, setHlSearch] = useState('');
  const [hlFiltersOpen, setHlFiltersOpen] = useState(false);
  const [hlColorFilter, setHlColorFilter] = useState<HighlightColor | 'all'>('all');
  const [hlTagFilter, setHlTagFilter] = useState<StudyTag | 'all'>('all');
  const [marksKindFilter, setMarksKindFilter] = useState<'all' | 'excerpt'>('all');
  const [editingNoteHlId, setEditingNoteHlId] = useState<string | null>(null);

  useEffect(() => {
    setCollapsedIds(loadCollapsedIds(doc?.id));
    setTocSearch('');
  }, [doc?.id]);

  const persistCollapsed = (next: Set<string>) => {
    setCollapsedIds(next);
    if (!doc?.id) return;
    try {
      window.localStorage.setItem(getCollapsedStorageKey(doc.id), JSON.stringify(Array.from(next)));
    } catch {
      // ignore storage errors
    }
  };

  const tocItems = doc?.toc ?? [];
  const hasTocEntries = tocItems.some((i) => i.source !== 'index-page');
  const hasIndexEntries = tocItems.some((i) => i.source === 'index-page');
  const showTocSwitch = hasTocEntries && hasIndexEntries;

  const visibleTocItems = useMemo(() => {
    if (tocFilter === 'toc') return tocItems.filter((i) => i.source !== 'index-page');
    if (tocFilter === 'index') return tocItems.filter((i) => i.source === 'index-page');
    return tocItems;
  }, [tocItems, tocFilter]);

  const tocTree = useMemo(() => buildTocTree(visibleTocItems), [visibleTocItems]);
  const filteredTocTree = useMemo(
    () => filterTocTree(tocTree, tocSearch),
    [tocTree, tocSearch]
  );

  const allParentIds = useMemo(() => {
    const out = new Set<string>();
    collectParentIds(tocTree, out);
    return out;
  }, [tocTree]);

  const hasHierarchy = allParentIds.size > 0;
  const allCollapsed = hasHierarchy && Array.from(allParentIds).every((id) => collapsedIds.has(id));

  // Highlight the most recent heading at or before currentPage
  const activeTocId = useMemo(() => {
    let bestId: string | null = null;
    let bestPage = -1;
    for (const item of visibleTocItems) {
      if (item.page <= currentPage && item.page >= bestPage) {
        bestPage = item.page;
        bestId = item.id;
      }
    }
    return bestId;
  }, [visibleTocItems, currentPage]);

  const toggleNodeCollapsed = (id: string) => {
    const next = new Set(collapsedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persistCollapsed(next);
  };

  const handleToggleCollapseAll = () => {
    if (allCollapsed) {
      persistCollapsed(new Set());
    } else {
      persistCollapsed(new Set(allParentIds));
    }
  };

  const isSearchingToc = tocSearch.trim().length > 0;

  const renderTocNodes = (nodes: TocTreeNode[], isNested = false): React.ReactNode => {
    return nodes.map((node) => {
      const { item, depth, children } = node;
      const hasChildren = children.length > 0;
      const isExpanded = isSearchingToc || !collapsedIds.has(item.id);
      const isExactPage = item.page === currentPage;
      const isActive = item.id === activeTocId;
      const pageLbl = getStudyPageInfo(doc, item.page).label;

      return (
        <div
          key={item.id}
          className={isNested ? 'border-l border-metro-border/60 ml-2.5 pl-1' : undefined}
        >
          <div
            onClick={() => onJumpToOutline(item)}
            role="treeitem"
            aria-expanded={hasChildren ? isExpanded : undefined}
            aria-selected={isActive}
            className={`px-1.5 py-1.5 rounded-[2px] border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
              isActive
                ? 'border-metro-accent bg-metro-accent-soft/60 text-metro-ink'
                : 'border-transparent hover:border-metro-border hover:bg-metro-surface text-metro-ink'
            }`}
          >
            <div className="flex items-center gap-1 min-w-0 flex-1">
              {hasChildren ? (
                <button
                  type="button"
                  data-ui-id={`toc-toggle-${item.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleNodeCollapsed(item.id);
                  }}
                  title={isExpanded ? 'Collapse section' : 'Expand section'}
                  aria-label={isExpanded ? `Collapse ${item.title}` : `Expand ${item.title}`}
                  className="w-5 h-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt shrink-0 cursor-pointer"
                >
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isExpanded ? 'rotate-90 text-metro-accent' : ''
                    }`}
                  />
                </button>
              ) : (
                <span className="w-5 h-5 flex items-center justify-center shrink-0" aria-hidden="true">
                  <span className="w-1 h-1 rounded-full bg-metro-border" />
                </span>
              )}

              <span
                title={item.title}
                className={`text-xs leading-snug truncate ${
                  depth === 0 ? 'font-semibold' : depth === 1 ? 'font-medium' : 'font-normal'
                } ${isActive ? 'text-metro-ink' : ''}`}
              >
                {item.title}
              </span>

              {hasChildren && !isExpanded && (
                <span className="text-[9.5px] font-mono tabular-nums text-metro-muted border border-metro-border/70 bg-metro-surface px-1 rounded-[1px] shrink-0">
                  {children.length}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToOutline(item);
              }}
              title={`Jump to page ${pageLbl}`}
              className={`min-w-[24px] h-5 px-1.5 rounded-full border flex items-center justify-center text-[10px] font-mono tabular-nums shrink-0 cursor-pointer ${
                isExactPage || isActive
                  ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                  : 'bg-metro-surface text-metro-muted border-metro-border hover:border-metro-accent hover:text-metro-accent'
              }`}
            >
              {pageLbl}
            </button>
          </div>

          {hasChildren && isExpanded && (
            <div role="group" className="mt-0.5 space-y-0.5">
              {renderTocNodes(children, true)}
            </div>
          )}
        </div>
      );
    });
  };

  const excerptCount = useMemo(
    () => focusPins.filter((p) => p.kind === 'excerpt').length,
    [focusPins]
  );

  const availableTags = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (t: string) => {
      const lower = t.trim().toLowerCase();
      if (!lower || seen.has(lower)) return;
      seen.add(lower);
      out.push(t.trim());
    };
    for (const h of highlights) for (const t of h.tags ?? []) push(t);
    for (const p of focusPins) for (const t of p.tags ?? []) push(t);
    for (const t of workspaceTags) push(t);
    return out.sort((a, b) => a.localeCompare(b));
  }, [highlights, focusPins, workspaceTags]);

  const filteredHighlights = useMemo(() => {
    if (marksKindFilter === 'excerpt') return [];
    const q = hlSearch.trim().toLowerCase();
    return highlights.filter((h) => {
      if (hlColorFilter !== 'all' && h.color !== hlColorFilter) return false;
      if (hlTagFilter !== 'all' && !(h.tags ?? []).includes(hlTagFilter)) return false;
      if (q && !h.text.toLowerCase().includes(q) && !h.note.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [highlights, hlSearch, hlColorFilter, hlTagFilter, marksKindFilter]);

  const filteredPins = useMemo(() => {
    const q = hlSearch.trim().toLowerCase();
    return focusPins.filter((p) => {
      if (marksKindFilter === 'excerpt' && p.kind !== 'excerpt') return false;
      if (hlColorFilter !== 'all') return false;
      if (hlTagFilter !== 'all' && !(p.tags ?? []).includes(hlTagFilter)) return false;
      if (q && !p.label.toLowerCase().includes(q) && !p.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [focusPins, hlSearch, hlColorFilter, hlTagFilter, marksKindFilter]);

  const totalMarksCount = highlights.length + focusPins.length;

  return (
    <aside
      data-ui-id="pane-right-companion"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden"
    >
      {/* 2-Tab Distribution: Outline | Marks */}
      <div
        data-ui-id="companion-tabs"
        role="tablist"
        className="h-10 shrink-0 grid grid-cols-2 border-b border-metro-border bg-metro-bg select-none"
      >
        {(
          [
            { id: 'toc' as CompanionTab, label: 'Outline', icon: ListTree, count: tocItems.length },
            { id: 'highlights' as CompanionTab, label: 'Marks', icon: Highlighter, count: totalMarksCount },
          ] as const
        ).map((tab, idx) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.label}
              aria-label={`${tab.label}${tab.count > 0 ? ` (${tab.count})` : ''}`}
              onClick={() => onChangeTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 cursor-pointer ${
                idx > 0 ? 'border-l border-metro-border' : ''
              } ${
                active
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs font-medium">{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    active ? 'opacity-90' : 'text-metro-muted'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: COLLAPSIBLE MULTI-LEVEL OUTLINE */}
      {activeTab === 'toc' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-metro-bg">
          {tocItems.length > 0 && (
            <div className="px-2.5 py-2 border-b border-metro-border bg-metro-surface space-y-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <div className="flex-1 relative">
                  <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tocSearch}
                    onChange={(e) => setTocSearch(e.target.value)}
                    placeholder="Filter chapters..."
                    aria-label="Filter table of contents"
                    className="w-full h-7 pl-7 pr-6 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  {tocSearch && (
                    <button
                      type="button"
                      onClick={() => setTocSearch('')}
                      aria-label="Clear outline filter"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {hasHierarchy && (
                  <button
                    type="button"
                    data-ui-id="toc-collapse-all"
                    onClick={handleToggleCollapseAll}
                    title={allCollapsed ? 'Expand all chapters' : 'Collapse all chapters'}
                    aria-label={allCollapsed ? 'Expand all chapters' : 'Collapse all chapters'}
                    className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:border-metro-accent rounded-[2px] shrink-0 cursor-pointer"
                  >
                    {allCollapsed ? (
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {showTocSwitch && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'all' as const, label: 'All', icon: LayoutGrid },
                      { id: 'toc' as const, label: 'Contents', icon: ListTree },
                      { id: 'index' as const, label: 'Index', icon: BookMarked },
                    ] as const
                  ).map((f) => {
                    const Icon = f.icon;
                    const active = tocFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTocFilter(f.id)}
                        title={f.label}
                        aria-label={f.label}
                        aria-pressed={active}
                        className={`h-6 px-2 flex items-center gap-1 border rounded-[2px] text-[10.5px] font-medium cursor-pointer ${
                          active
                            ? 'bg-metro-ink text-metro-bg border-metro-ink'
                            : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div
            role="tree"
            aria-label="Table of Contents"
            className="flex-1 overflow-y-auto p-2 space-y-0.5"
          >
            {visibleTocItems.length === 0 ? (
              <div className="border border-dashed border-metro-border bg-metro-surface py-8 px-4 rounded-[2px] flex flex-col items-center gap-3 text-metro-muted">
                <ListTree className="w-6 h-6 opacity-40" />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onScanCurrentPageAsToc('toc-page')}
                    title="Scan current page as Contents"
                    aria-label="Scan current page as Contents"
                    className="h-8 w-8 border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <ScanSearch className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onScanCurrentPageAsToc('index-page')}
                    title="Scan current page as Index"
                    aria-label="Scan current page as Index"
                    className="h-8 w-8 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <BookMarked className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : filteredTocTree.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-metro-muted">
                No matching chapters.
              </div>
            ) : (
              renderTocNodes(filteredTocTree, false)
            )}
          </div>
        </div>
      )}

      {/* TAB 2: UNIFIED MARKS (HIGHLIGHTS + TAGGED REGION & OCCLUSION SELECTIONS) */}
      {activeTab === 'highlights' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-metro-bg">
          <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="flex-1 relative">
                <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={hlSearch}
                  onChange={(e) => setHlSearch(e.target.value)}
                  placeholder="Search..."
                  aria-label="Search marks"
                  className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>
              {excerptCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setMarksKindFilter((prev) => (prev === 'excerpt' ? 'all' : 'excerpt'))
                  }
                  title={`Excerpts (${excerptCount})`}
                  aria-label={`Filter excerpts (${excerptCount})`}
                  aria-pressed={marksKindFilter === 'excerpt'}
                  className={`h-7 px-1.5 flex items-center gap-1 border rounded-[2px] cursor-pointer shrink-0 ${
                    marksKindFilter === 'excerpt'
                      ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                  }`}
                >
                  <Quote className="w-3 h-3" />
                  <span className="text-[10px] font-mono tabular-nums">{excerptCount}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setHlFiltersOpen((v) => !v)}
                aria-pressed={hlFiltersOpen}
                title="Filter by color or tag"
                aria-label="Filter marks by color or tag"
                className={`h-7 w-7 flex items-center justify-center border rounded-[2px] cursor-pointer shrink-0 ${
                  hlFiltersOpen || hlColorFilter !== 'all' || hlTagFilter !== 'all'
                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                    : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>

            {hlFiltersOpen && (
              <div className="space-y-1.5 pt-1.5 border-t border-metro-border">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHlColorFilter('all')}
                    title="All colors"
                    aria-label="All colors"
                    className={`h-5 w-5 flex items-center justify-center rounded-[2px] border cursor-pointer ${
                      hlColorFilter === 'all'
                        ? 'bg-metro-ink text-metro-bg border-metro-ink'
                        : 'bg-metro-bg text-metro-muted border-metro-border'
                    }`}
                  >
                    <LayoutGrid className="w-2.5 h-2.5" />
                  </button>
                  {(['yellow', 'cyan', 'magenta', 'lime'] as HighlightColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setHlColorFilter(hlColorFilter === c ? 'all' : c)}
                      title={`Filter ${c}`}
                      aria-label={`Filter ${c} highlights`}
                      style={{ backgroundColor: COLOR_DOTS[c] }}
                      className={`w-4 h-4 rounded-full cursor-pointer ${
                        hlColorFilter === c ? 'ring-2 ring-offset-1 ring-metro-accent' : 'opacity-80'
                      }`}
                    />
                  ))}
                </div>
                {availableTags.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap">
                    {availableTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setHlTagFilter(hlTagFilter === tag ? 'all' : tag)}
                        className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border cursor-pointer ${
                          hlTagFilter === tag
                            ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                            : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {filteredHighlights.length === 0 && filteredPins.length === 0 ? (
              <div className="border border-dashed border-metro-border bg-metro-surface py-10 px-4 rounded-[2px] flex flex-col items-center text-metro-muted">
                <Highlighter className="w-6 h-6 opacity-40" />
              </div>
            ) : (
              <>
                {filteredHighlights.map((hl) => {
                  const pageLbl = getStudyPageInfo(doc, hl.page).label;
                  return (
                    <div
                      key={hl.id}
                      className="border border-metro-border bg-metro-surface rounded-[2px] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            style={{ backgroundColor: COLOR_DOTS[hl.color] }}
                            className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                          />
                          <p className="text-xs text-metro-ink font-serif leading-relaxed select-text">
                            “{hl.text}”
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            doc &&
                            onJumpToTarget({
                              docId: doc.id,
                              page: hl.page,
                              bbox: hl.rects[0],
                              flash: true,
                            })
                          }
                          title={`Jump to page ${pageLbl}`}
                          className="w-6 h-6 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold shrink-0 cursor-pointer"
                        >
                          {pageLbl}
                        </button>
                      </div>

                      <div className="flex items-start justify-between gap-1.5">
                        <TagEditor
                          tags={hl.tags ?? []}
                          availableTags={availableTags}
                          onToggleTag={(tag) => onToggleHighlightTag(hl.id, tag)}
                          compact
                          className="flex-1 min-w-0"
                        />

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingNoteHlId(editingNoteHlId === hl.id ? null : hl.id)
                            }
                            title="Add annotation note"
                            className="p-1 text-metro-muted hover:text-metro-ink cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl.id)}
                            title="Delete highlight"
                            className="p-1 text-metro-muted hover:text-metro-danger cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {(editingNoteHlId === hl.id || hl.note) && (
                        <textarea
                          rows={2}
                          value={hl.note}
                          onChange={(e) => onUpdateHighlightNote(hl.id, e.target.value)}
                          placeholder="Note..."
                          aria-label="Highlight note"
                          className="w-full p-1.5 text-[11px] bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] resize-none focus:outline-none focus:border-metro-accent"
                        />
                      )}
                    </div>
                  );
                })}

                {filteredPins.map((pin) => {
                  const pageLbl = getStudyPageInfo(doc, pin.page).label;
                  const isExcerpt = pin.kind === 'excerpt';
                  return (
                    <div
                      key={pin.id}
                      className="border border-metro-border bg-metro-surface rounded-[2px] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {isExcerpt ? (
                            <Quote className="w-3.5 h-3.5 text-metro-accent shrink-0 mt-0.5" />
                          ) : pin.imageDataUrl ? (
                            <ImageIcon className="w-3.5 h-3.5 text-metro-accent shrink-0 mt-0.5" />
                          ) : (
                            <BoxSelect className="w-3.5 h-3.5 text-metro-accent shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs font-semibold text-metro-ink truncate">
                              {pin.label}
                            </div>
                            {pin.text && (
                              <p
                                className={`text-[11px] font-serif leading-relaxed ${
                                  isExcerpt
                                    ? 'text-metro-ink line-clamp-4 select-text'
                                    : 'text-metro-muted line-clamp-2'
                                }`}
                              >
                                {pin.text}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            doc &&
                            onJumpToTarget({
                              docId: doc.id,
                              page: pin.page,
                              bbox: pin.bbox,
                              flash: true,
                            })
                          }
                          title={`Jump to page ${pageLbl}`}
                          className="w-6 h-6 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold shrink-0 cursor-pointer"
                        >
                          {pageLbl}
                        </button>
                      </div>

                      {isExcerpt && pin.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            doc &&
                            onJumpToTarget({
                              docId: doc.id,
                              page: pin.page,
                              bbox: pin.bbox,
                              flash: true,
                            })
                          }
                          className="block w-full border border-metro-border bg-white overflow-hidden rounded-[2px] cursor-pointer hover:border-metro-accent"
                        >
                          <img
                            src={pin.imageDataUrl}
                            alt={pin.label}
                            className="block w-full max-h-36 object-contain"
                          />
                        </button>
                      )}

                      <div className="flex items-start justify-between gap-1.5">
                        <TagEditor
                          tags={pin.tags ?? []}
                          availableTags={availableTags}
                          onToggleTag={(tag) => onTogglePinTag(pin.id, tag)}
                          compact
                          className="flex-1 min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() => onRemoveFocusPin(pin.id)}
                          title="Delete selection"
                          className="p-1 text-metro-muted hover:text-metro-danger cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

export const RightCompanion: React.FC<RightCompanionProps> = React.memo(RightCompanionInner);
