import React, { useMemo, useState } from 'react';
import {
  ListTree,
  Highlighter,
  Share2,
  Trash2,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ScanSearch,
  SlidersHorizontal,
  MessageSquare,
  BoxSelect,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  ALL_STUDY_TAGS,
  getStudyPageInfo,
  STUDY_TAG_LABELS,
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
}

const COLOR_DOTS: Record<HighlightColor, string> = {
  yellow: '#eab308',
  cyan: '#0ea5e9',
  magenta: '#d946ef',
  lime: '#65a30d',
};

interface PositionedNode extends ConceptNode {
  cx: number;
  cy: number;
  radius: number;
}

function layoutFullConceptGraph(graph: ConceptGraphData): {
  nodes: PositionedNode[];
  viewWidth: number;
  viewHeight: number;
} {
  const nodes = graph.nodes;
  if (nodes.length === 0) return { nodes: [], viewWidth: 320, viewHeight: 260 };

  const maxWeight = Math.max(1, ...nodes.map((n) => n.weight));
  const ringCapacities = [1, 6, 12, 18, 26, 36];
  const ringRadii = [0, 74, 144, 214, 284, 354];

  let placed = 0;
  let maxRingIdx = 0;
  const rawPositions: Array<{ node: ConceptNode; rx: number; ry: number; radius: number }> = [];

  for (let rIdx = 0; rIdx < ringCapacities.length && placed < nodes.length; rIdx++) {
    const cap = ringCapacities[rIdx];
    const slice = nodes.slice(placed, placed + cap);
    if (slice.length === 0) break;
    maxRingIdx = rIdx;
    const dist = ringRadii[rIdx];

    slice.forEach((node, i) => {
      const rSize = 6 + Math.round((node.weight / maxWeight) * 5);
      if (rIdx === 0) {
        rawPositions.push({ node, rx: 0, ry: 0, radius: rSize + 2 });
      } else {
        const angle = (i / slice.length) * Math.PI * 2 + rIdx * 0.42 - Math.PI / 2;
        rawPositions.push({
          node,
          rx: Math.cos(angle) * dist,
          ry: Math.sin(angle) * dist * 0.88,
          radius: rSize,
        });
      }
    });
    placed += slice.length;
  }

  let extraIdx = 0;
  while (placed < nodes.length) {
    const node = nodes[placed];
    const dist = 420 + Math.floor(extraIdx / 24) * 68;
    const angle = ((extraIdx % 24) / 24) * Math.PI * 2;
    rawPositions.push({
      node,
      rx: Math.cos(angle) * dist,
      ry: Math.sin(angle) * dist * 0.88,
      radius: 6,
    });
    maxRingIdx = Math.max(maxRingIdx, 5);
    placed += 1;
    extraIdx += 1;
  }

  const maxSpan = (ringRadii[maxRingIdx] || 110) + 68;
  const viewWidth = Math.max(320, maxSpan * 2);
  const viewHeight = Math.max(260, Math.round(maxSpan * 1.8));
  const cx0 = viewWidth / 2;
  const cy0 = viewHeight / 2;

  return {
    nodes: rawPositions.map((p) => ({
      ...p.node,
      cx: cx0 + p.rx,
      cy: cy0 + p.ry,
      radius: p.radius,
    })),
    viewWidth,
    viewHeight,
  };
}

export const RightCompanion: React.FC<RightCompanionProps> = ({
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
}) => {
  const [tocFilter, setTocFilter] = useState<'all' | 'toc' | 'index'>('all');
  const [hlSearch, setHlSearch] = useState('');
  const [hlFiltersOpen, setHlFiltersOpen] = useState(false);
  const [hlColorFilter, setHlColorFilter] = useState<HighlightColor | 'all'>('all');
  const [hlTagFilter, setHlTagFilter] = useState<StudyTag | 'all'>('all');
  const [editingNoteHlId, setEditingNoteHlId] = useState<string | null>(null);

  const [graphSearch, setGraphSearch] = useState('');
  const [graphZoom, setGraphZoom] = useState(1.0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const tocItems = doc?.toc ?? [];
  const hasTocEntries = tocItems.some((i) => i.source !== 'index-page');
  const hasIndexEntries = tocItems.some((i) => i.source === 'index-page');
  const showTocSwitch = hasTocEntries && hasIndexEntries;

  const visibleTocItems = useMemo(() => {
    if (tocFilter === 'toc') return tocItems.filter((i) => i.source !== 'index-page');
    if (tocFilter === 'index') return tocItems.filter((i) => i.source === 'index-page');
    return tocItems;
  }, [tocItems, tocFilter]);

  const filteredHighlights = useMemo(() => {
    const q = hlSearch.trim().toLowerCase();
    return highlights.filter((h) => {
      if (hlColorFilter !== 'all' && h.color !== hlColorFilter) return false;
      if (hlTagFilter !== 'all' && !(h.tags ?? []).includes(hlTagFilter)) return false;
      if (q && !h.text.toLowerCase().includes(q) && !h.note.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [highlights, hlSearch, hlColorFilter, hlTagFilter]);

  const filteredPins = useMemo(() => {
    const q = hlSearch.trim().toLowerCase();
    return focusPins.filter((p) => {
      if (hlColorFilter !== 'all') return false;
      if (hlTagFilter !== 'all' && !(p.tags ?? []).includes(hlTagFilter)) return false;
      if (q && !p.label.toLowerCase().includes(q) && !p.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [focusPins, hlSearch, hlColorFilter, hlTagFilter]);

  const activeGraph = useMemo<ConceptGraphData>(
    () => doc?.concepts ?? { nodes: [], edges: [] },
    [doc]
  );

  const { nodes: positionedNodes, viewWidth, viewHeight } = useMemo(
    () => layoutFullConceptGraph(activeGraph),
    [activeGraph]
  );

  const nodeMap = useMemo(() => {
    const m = new Map<string, PositionedNode>();
    for (const n of positionedNodes) m.set(n.id, n);
    return m;
  }, [positionedNodes]);

  const filteredTopicNodes = useMemo(() => {
    if (!graphSearch.trim()) return positionedNodes;
    const q = graphSearch.toLowerCase();
    return positionedNodes.filter((n) => n.label.toLowerCase().includes(q));
  }, [positionedNodes, graphSearch]);

  const focusedNodeId = hoveredNodeId ?? selectedNodeId;
  const activeNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const totalMarksCount = highlights.length + focusPins.length;

  return (
    <aside
      data-ui-id="pane-right-companion"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden"
    >
      {/* Clean 3-Tab Distribution: Outline | Marks | Concepts */}
      <div
        data-ui-id="companion-tabs"
        role="tablist"
        className="h-10 shrink-0 grid grid-cols-3 border-b border-metro-border bg-metro-bg select-none"
      >
        {(
          [
            { id: 'toc' as CompanionTab, label: 'Outline', icon: ListTree, count: tocItems.length },
            { id: 'highlights' as CompanionTab, label: 'Marks', icon: Highlighter, count: totalMarksCount },
            { id: 'graph' as CompanionTab, label: 'Concepts', icon: Share2, count: positionedNodes.length },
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
              onClick={() => onChangeTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer ${
                idx > 0 ? 'border-l border-metro-border' : ''
              } ${
                active
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    active ? 'opacity-85' : 'text-metro-muted'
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
            <div className="px-3 py-2 border-b border-metro-border bg-metro-surface flex items-center gap-1.5 shrink-0">
              {(['all', 'toc', 'index'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTocFilter(f)}
                  className={`h-6 px-2.5 text-[11px] rounded-full border cursor-pointer ${
                    tocFilter === f
                      ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'toc' ? 'Contents' : 'Index'}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {visibleTocItems.length === 0 ? (
              <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] space-y-2.5 text-xs text-metro-muted">
                <p className="font-semibold text-metro-ink">No Table of Contents detected</p>
                <p className="leading-relaxed">
                  Navigate to a Contents or Index page in your PDF and tap below to scan it.
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onScanCurrentPageAsToc('toc-page')}
                    className="h-7 px-2.5 border border-metro-accent bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer"
                  >
                    <ScanSearch className="w-3 h-3" />
                    <span>Scan TOC Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onScanCurrentPageAsToc('index-page')}
                    className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-ink text-[11px] font-medium rounded-[2px] cursor-pointer"
                  >
                    Scan Index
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
                  placeholder="Search highlights & selections..."
                  className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>
              <button
                type="button"
                onClick={() => setHlFiltersOpen((v) => !v)}
                aria-pressed={hlFiltersOpen}
                title="Filter marks by color or tag"
                className={`h-7 w-7 flex items-center justify-center border rounded-[2px] cursor-pointer ${
                  hlFiltersOpen || hlColorFilter !== 'all' || hlTagFilter !== 'all'
                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                    : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>

            {hlFiltersOpen && (
              <div className="space-y-1.5 pt-1 border-t border-metro-border">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHlColorFilter('all')}
                    className={`h-5 px-2 text-[10px] rounded-full border cursor-pointer ${
                      hlColorFilter === 'all'
                        ? 'bg-metro-ink text-metro-bg border-metro-ink'
                        : 'bg-metro-bg text-metro-muted border-metro-border'
                    }`}
                  >
                    All
                  </button>
                  {(['yellow', 'cyan', 'magenta', 'lime'] as HighlightColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setHlColorFilter(hlColorFilter === c ? 'all' : c)}
                      style={{ backgroundColor: COLOR_DOTS[c] }}
                      className={`w-4 h-4 rounded-full cursor-pointer ${
                        hlColorFilter === c ? 'ring-2 ring-offset-1 ring-metro-accent' : 'opacity-80'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {ALL_STUDY_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setHlTagFilter(hlTagFilter === tag ? 'all' : tag)}
                      className={`h-5 px-2 text-[10px] font-mono rounded-full border cursor-pointer ${
                        hlTagFilter === tag
                          ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                          : 'bg-metro-bg text-metro-muted border-metro-border'
                      }`}
                    >
                      {STUDY_TAG_LABELS[tag]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {filteredHighlights.length === 0 && filteredPins.length === 0 ? (
              <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] text-xs text-metro-muted">
                No marks yet. Highlight text or drag a selection box on the PDF to save passages, tables, or figures here.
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

                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1 flex-wrap">
                          {ALL_STUDY_TAGS.filter((t) => t !== 'image-occlusion').map((tag) => {
                            const active = (hl.tags ?? []).includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => onToggleHighlightTag(hl.id, tag)}
                                className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer ${
                                  active
                                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                    : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                                }`}
                              >
                                {STUDY_TAG_LABELS[tag]}
                              </button>
                            );
                          })}
                        </div>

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
                          placeholder="Add a brief margin note..."
                          className="w-full p-1.5 text-[11px] bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] resize-none focus:outline-none focus:border-metro-accent"
                        />
                      )}
                    </div>
                  );
                })}

                {filteredPins.map((pin) => {
                  const pageLbl = getStudyPageInfo(doc, pin.page).label;
                  return (
                    <div
                      key={pin.id}
                      className="border border-metro-border bg-metro-surface rounded-[2px] p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {pin.imageDataUrl ? (
                            <ImageIcon className="w-3.5 h-3.5 text-metro-accent shrink-0 mt-0.5" />
                          ) : (
                            <BoxSelect className="w-3.5 h-3.5 text-metro-accent shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs font-semibold text-metro-ink truncate">
                              {pin.label}
                            </div>
                            {pin.text && (
                              <p className="text-[11px] text-metro-muted line-clamp-2 font-serif">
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

                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1 flex-wrap">
                          {ALL_STUDY_TAGS.map((tag) => {
                            const active = (pin.tags ?? []).includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => onTogglePinTag(pin.id, tag)}
                                className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer ${
                                  active
                                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                    : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                                }`}
                              >
                                {STUDY_TAG_LABELS[tag]}
                              </button>
                            );
                          })}
                        </div>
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

      {/* TAB 3: CONCEPT GRAPH (FULL PDF) */}
      {activeTab === 'graph' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-metro-bg">
          <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="flex-1 relative">
                <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={graphSearch}
                  onChange={(e) => setGraphSearch(e.target.value)}
                  placeholder="Filter concepts..."
                  className="w-full h-7 pl-7 pr-6 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
                {graphSearch && (
                  <button
                    type="button"
                    onClick={() => setGraphSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                  aria-label="Zoom out graph"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink rounded-[2px] cursor-pointer"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setGraphZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
                  aria-label="Zoom in graph"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink rounded-[2px] cursor-pointer"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setGraphZoom(1)}
                  aria-label="Reset graph zoom"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink rounded-[2px] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {positionedNodes.length > 0 && (
              <div className="border border-metro-border bg-metro-surface rounded-[2px] overflow-auto max-h-56">
                <svg
                  width={Math.round(viewWidth * graphZoom)}
                  height={Math.round(viewHeight * graphZoom)}
                  viewBox={`0 0 ${viewWidth} ${viewHeight}`}
                  className="block mx-auto"
                >
                  {activeGraph.edges.map((e, idx) => {
                    const a = nodeMap.get(e.source);
                    const b = nodeMap.get(e.target);
                    if (!a || !b) return null;
                    const highlighted = focusedNodeId === a.id || focusedNodeId === b.id;
                    return (
                      <line
                        key={idx}
                        x1={a.cx}
                        y1={a.cy}
                        x2={b.cx}
                        y2={b.cy}
                        stroke="currentColor"
                        strokeOpacity={highlighted ? 0.65 : 0.18}
                        strokeWidth={highlighted ? 1.6 : 0.9}
                        className={highlighted ? 'text-metro-accent' : 'text-metro-muted'}
                      />
                    );
                  })}
                  {positionedNodes.map((n) => {
                    const active = selectedNodeId === n.id;
                    return (
                      <g
                        key={n.id}
                        onMouseEnter={() => setHoveredNodeId(n.id)}
                        onMouseLeave={() => setHoveredNodeId(null)}
                        onClick={() => setSelectedNodeId(active ? null : n.id)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={n.cx}
                          cy={n.cy}
                          r={n.radius}
                          className={
                            active
                              ? 'fill-metro-accent stroke-metro-ink'
                              : 'fill-metro-bg stroke-metro-accent'
                          }
                          strokeWidth={1.5}
                        />
                        <text
                          x={n.cx}
                          y={n.cy + n.radius + 11}
                          textAnchor="middle"
                          className="fill-metro-ink text-[9px] font-medium select-none"
                        >
                          {n.label.slice(0, 18)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {activeNode && (
              <div className="border border-metro-accent bg-metro-accent-soft/40 p-2.5 rounded-[2px] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-metro-ink">{activeNode.label}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="text-metro-muted hover:text-metro-ink cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeNode.pages.slice(0, 10).map((occ, idx) => (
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
                      className="w-6 h-6 rounded-full border border-metro-accent bg-metro-bg text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold cursor-pointer"
                    >
                      {getStudyPageInfo(doc, occ.page).label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {filteredTopicNodes.slice(0, 40).map((node) => (
                <div
                  key={node.id}
                  className="px-2.5 py-2 border border-metro-border bg-metro-surface rounded-[2px] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className="text-left text-xs font-medium text-metro-ink hover:text-metro-accent truncate cursor-pointer"
                  >
                    {node.label}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {node.pages.slice(0, 3).map((occ, idx) => (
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
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
