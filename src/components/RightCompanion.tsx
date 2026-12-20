import React, { useMemo, useState } from 'react';
import {
  ListTree,
  Highlighter,
  Share2,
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
  Link2,
  FileText,
  ChevronsDownUp,
  LayoutGrid,
} from 'lucide-react';
import {
  getStudyPageInfo,
  type ConceptGraphData,
  type ConceptNode,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type LexiconDocument,
  type NormalizedRect,
  type StudyTag,
  type TocItem,
} from '../db/schema';
import { TagEditor } from './TagEditor';

export type CompanionTab = 'toc' | 'highlights' | 'graph';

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

const COLOR_DOTS: Record<HighlightColor, string> = {
  yellow: '#eab308',
  cyan: '#0ea5e9',
  magenta: '#d946ef',
  lime: '#65a30d',
};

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
  const [hlSearch, setHlSearch] = useState('');
  const [hlFiltersOpen, setHlFiltersOpen] = useState(false);
  const [hlColorFilter, setHlColorFilter] = useState<HighlightColor | 'all'>('all');
  const [hlTagFilter, setHlTagFilter] = useState<StudyTag | 'all'>('all');
  const [marksKindFilter, setMarksKindFilter] = useState<'all' | 'excerpt'>('all');
  const [editingNoteHlId, setEditingNoteHlId] = useState<string | null>(null);

  const [graphSearch, setGraphSearch] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const tocItems = doc?.toc ?? [];
  const hasTocEntries = tocItems.some((i) => i.source !== 'index-page');
  const hasIndexEntries = tocItems.some((i) => i.source === 'index-page');
  const showTocSwitch = hasTocEntries && hasIndexEntries;

  const visibleTocItems = useMemo(() => {
    if (tocFilter === 'toc') return tocItems.filter((i) => i.source !== 'index-page');
    if (tocFilter === 'index') return tocItems.filter((i) => i.source === 'index-page');
    return tocItems;
  }, [tocItems, tocFilter]);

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

  const activeGraph = useMemo<ConceptGraphData>(
    () => doc?.concepts ?? { nodes: [], edges: [] },
    [doc]
  );

  const conceptNodes = useMemo(() => activeGraph.nodes, [activeGraph]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, ConceptNode>();
    for (const n of conceptNodes) m.set(n.id, n);
    return m;
  }, [conceptNodes]);

  const relatedMap = useMemo(() => {
    const m = new Map<string, Array<{ node: ConceptNode; weight: number }>>();
    for (const edge of activeGraph.edges) {
      const a = nodeMap.get(edge.source);
      const b = nodeMap.get(edge.target);
      if (!a || !b) continue;
      if (!m.has(a.id)) m.set(a.id, []);
      if (!m.has(b.id)) m.set(b.id, []);
      m.get(a.id)!.push({ node: b, weight: edge.weight });
      m.get(b.id)!.push({ node: a, weight: edge.weight });
    }
    for (const list of m.values()) {
      list.sort((x, y) => y.weight - x.weight);
    }
    return m;
  }, [activeGraph.edges, nodeMap]);

  const filteredTopicNodes = useMemo(() => {
    const q = graphSearch.trim().toLowerCase();
    if (!q) return conceptNodes;
    return conceptNodes.filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        (n.excerpt && n.excerpt.toLowerCase().includes(q))
    );
  }, [conceptNodes, graphSearch]);

  const totalMarksCount = highlights.length + focusPins.length;

  return (
    <aside
      data-ui-id="pane-right-companion"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden"
    >
      {/* Icon-Only 3-Tab Distribution: Outline | Marks | Concepts */}
      <div
        data-ui-id="companion-tabs"
        role="tablist"
        className="h-10 shrink-0 grid grid-cols-3 border-b border-metro-border bg-metro-bg select-none"
      >
        {(
          [
            { id: 'toc' as CompanionTab, label: 'Outline', icon: ListTree, count: tocItems.length },
            { id: 'highlights' as CompanionTab, label: 'Marks', icon: Highlighter, count: totalMarksCount },
            { id: 'graph' as CompanionTab, label: 'Concepts', icon: Share2, count: conceptNodes.length },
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

      {/* TAB 1: OUTLINE */}
      {activeTab === 'toc' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-metro-bg">
          {showTocSwitch && (
            <div className="px-2.5 py-2 border-b border-metro-border bg-metro-surface flex items-center gap-1 shrink-0">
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
                    className={`h-6 w-7 flex items-center justify-center border rounded-[2px] cursor-pointer ${
                      active
                        ? 'bg-metro-ink text-metro-bg border-metro-ink'
                        : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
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
            ) : (
              visibleTocItems.map((item) => {
                const isActive = item.page === currentPage;
                const pageLbl = getStudyPageInfo(doc, item.page).label;
                return (
                  <div
                    key={item.id}
                    onClick={() => onJumpToOutline(item)}
                    className={`px-2.5 py-2 rounded-[2px] border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'border-metro-accent bg-metro-accent-soft/60 text-metro-ink font-semibold'
                        : 'border-transparent hover:border-metro-border hover:bg-metro-surface text-metro-ink'
                    }`}
                    style={{ paddingLeft: `${10 + Math.min(2, item.level - 1) * 14}px` }}
                  >
                    <span className="text-xs leading-snug truncate">{item.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJumpToOutline(item);
                      }}
                      title={`Jump to page ${pageLbl}`}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-mono tabular-nums shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                          : 'bg-metro-surface text-metro-muted border-metro-border hover:border-metro-accent hover:text-metro-accent'
                      }`}
                    >
                      {pageLbl}
                    </button>
                  </div>
                );
              })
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

      {/* TAB 3: CORE CONCEPTS EXPLORER */}
      {activeTab === 'graph' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-metro-bg">
          <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-1.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={graphSearch}
                onChange={(e) => setGraphSearch(e.target.value)}
                placeholder="Search..."
                aria-label="Filter concepts"
                className="w-full h-7 pl-7 pr-6 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />
              {graphSearch && (
                <button
                  type="button"
                  onClick={() => setGraphSearch('')}
                  aria-label="Clear concept filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-metro-muted px-0.5">
              <span>{filteredTopicNodes.length}</span>
              {selectedNodeId && (
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  title="Collapse expanded concept"
                  aria-label="Collapse expanded concept"
                  className="p-0.5 hover:text-metro-ink cursor-pointer"
                >
                  <ChevronsDownUp className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {filteredTopicNodes.length === 0 ? (
              <div className="border border-dashed border-metro-border bg-metro-surface py-10 px-4 rounded-[2px] flex flex-col items-center text-metro-muted">
                <Share2 className="w-6 h-6 opacity-40" />
              </div>
            ) : (
              filteredTopicNodes.map((node) => {
                const isExpanded = selectedNodeId === node.id;
                const related = (relatedMap.get(node.id) ?? []).slice(0, 4);
                return (
                  <div
                    key={node.id}
                    className={`border rounded-[2px] transition-colors ${
                      isExpanded
                        ? 'border-metro-accent bg-metro-surface'
                        : 'border-metro-border bg-metro-surface hover:border-metro-muted/60'
                    }`}
                  >
                    <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(isExpanded ? null : node.id)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 text-metro-muted transition-transform ${
                            isExpanded ? 'rotate-90 text-metro-accent' : ''
                          }`}
                        />
                        <span
                          className={`text-xs font-semibold truncate ${
                            isExpanded ? 'text-metro-accent' : 'text-metro-ink'
                          }`}
                        >
                          {node.label}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] font-mono tabular-nums text-metro-muted mr-0.5">
                          {node.pages.length}p
                        </span>
                        {node.pages.slice(0, 2).map((occ, idx) => (
                          <button
                            key={`${occ.docId}-${occ.page}-${idx}`}
                            type="button"
                            onClick={() =>
                              onJumpToTarget({
                                docId: occ.docId || doc?.id || '',
                                page: occ.page,
                                bbox: occ.bbox,
                                flash: true,
                              })
                            }
                            title={`Jump to page ${getStudyPageInfo(doc, occ.page).label}`}
                            className="w-6 h-6 rounded-full border border-metro-border bg-metro-bg hover:border-metro-accent hover:text-metro-accent flex items-center justify-center text-[10px] font-mono tabular-nums text-metro-muted cursor-pointer"
                          >
                            {getStudyPageInfo(doc, occ.page).label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-2.5 pb-2.5 pt-2 border-t border-metro-border/70 bg-metro-bg/60 space-y-2">
                        {node.excerpt && (
                          <p className="text-[11px] text-metro-ink/90 leading-relaxed italic bg-metro-surface border border-metro-border/70 px-2 py-1.5 rounded-[2px]">
                            {node.excerpt}
                          </p>
                        )}

                        {related.length > 0 && (
                          <div className="flex items-start gap-1.5">
                            <Link2 className="w-3 h-3 text-metro-muted shrink-0 mt-1" />
                            <div className="flex flex-wrap gap-1">
                              {related.map((rel) => (
                                <button
                                  key={rel.node.id}
                                  type="button"
                                  onClick={() => setSelectedNodeId(rel.node.id)}
                                  className="px-2 py-0.5 text-[11px] border border-metro-border bg-metro-surface text-metro-ink hover:border-metro-accent hover:text-metro-accent rounded-[2px] cursor-pointer"
                                >
                                  {rel.node.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-1.5">
                          <FileText className="w-3 h-3 text-metro-muted shrink-0" />
                          <div className="flex items-center gap-1 flex-wrap">
                            {node.pages.slice(0, 12).map((occ, idx) => (
                              <button
                                key={`${occ.docId}-${occ.page}-${idx}`}
                                type="button"
                                onClick={() =>
                                  onJumpToTarget({
                                    docId: occ.docId || doc?.id || '',
                                    page: occ.page,
                                    bbox: occ.bbox,
                                    flash: true,
                                  })
                                }
                                title={`Jump to page ${getStudyPageInfo(doc, occ.page).label}`}
                                className="w-6 h-6 rounded-full border border-metro-accent/70 bg-metro-surface text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold cursor-pointer"
                              >
                                {getStudyPageInfo(doc, occ.page).label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

export const RightCompanion: React.FC<RightCompanionProps> = React.memo(RightCompanionInner);
