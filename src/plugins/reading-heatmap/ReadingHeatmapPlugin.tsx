import React, { useMemo, useState } from 'react';
import { Grid3x3, RotateCcw, X } from 'lucide-react';
import { getStudyPageInfo } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import { clearDocVisits, getVisitedPages } from './tracker';

type FilterMode = 'all' | 'unread' | 'visited' | 'highlights' | 'cards';

interface PageCell {
  page: number;
  label: string;
  visits: number;
  highlights: number;
  cards: number;
  pins: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const LEVEL_CLASSES: Record<PageCell['level'], string> = {
  0: 'bg-metro-bg border-metro-border/70 text-metro-muted',
  1: 'bg-metro-accent/15 border-metro-accent/30 text-metro-ink',
  2: 'bg-metro-accent/35 border-metro-accent/50 text-metro-ink',
  3: 'bg-metro-accent/65 border-metro-accent/80 text-white',
  4: 'bg-metro-accent border-metro-accent text-metro-accent-ink',
};

const ReadingHeatmapPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [filter, setFilter] = useState<FilterMode>('all');
  const [hoveredPage, setHoveredPage] = useState<number | null>(null);
  const [visitVersion, setVisitVersion] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  const cells = useMemo<PageCell[]>(() => {
    if (!doc) return [];
    const visitsMap = getVisitedPages(doc.id);
    const hlCounts = new Map<number, number>();
    const cardCounts = new Map<number, number>();
    const pinCounts = new Map<number, number>();

    for (const h of ctx.highlights) {
      hlCounts.set(h.page, (hlCounts.get(h.page) ?? 0) + 1);
    }
    for (const c of ctx.flashcards) {
      cardCounts.set(c.page, (cardCounts.get(c.page) ?? 0) + 1);
    }
    for (const p of ctx.focusPins) {
      pinCounts.set(p.page, (pinCounts.get(p.page) ?? 0) + 1);
    }

    const list: PageCell[] = [];
    for (let page = 1; page <= doc.pageCount; page += 1) {
      const visits = Math.max(visitsMap[page] ?? 0, page === ctx.currentPage ? 1 : 0);
      const highlights = hlCounts.get(page) ?? 0;
      const cards = cardCounts.get(page) ?? 0;
      const pins = pinCounts.get(page) ?? 0;

      const score =
        (visits > 0 ? 1 : 0) +
        (visits >= 3 ? 1 : 0) +
        (highlights > 0 ? 1 : 0) +
        (cards > 0 || pins > 0 ? 2 : 0);
      const level: PageCell['level'] =
        score >= 4 ? 4 : score === 3 ? 3 : score === 2 ? 2 : score === 1 ? 1 : 0;

      list.push({
        page,
        label: getStudyPageInfo(doc, page).label,
        visits,
        highlights,
        cards,
        pins,
        level,
      });
    }
    return list;
  }, [doc, ctx.highlights, ctx.flashcards, ctx.focusPins, ctx.currentPage, visitVersion]);

  const stats = useMemo(() => {
    let visited = 0;
    let withHighlights = 0;
    let withCards = 0;
    for (const c of cells) {
      if (c.visits > 0 || c.highlights > 0 || c.cards > 0 || c.pins > 0) visited += 1;
      if (c.highlights > 0) withHighlights += 1;
      if (c.cards > 0) withCards += 1;
    }
    const total = cells.length;
    const pct = total > 0 ? Math.round((visited / total) * 100) : 0;
    return { total, visited, unread: total - visited, withHighlights, withCards, pct };
  }, [cells]);

  const activeCell = useMemo(() => {
    if (hoveredPage !== null) return cells[hoveredPage - 1] ?? null;
    return cells[ctx.currentPage - 1] ?? null;
  }, [cells, hoveredPage, ctx.currentPage]);

  const matchesFilter = (cell: PageCell): boolean => {
    if (filter === 'all') return true;
    if (filter === 'unread') {
      return cell.visits === 0 && cell.highlights === 0 && cell.cards === 0 && cell.pins === 0;
    }
    if (filter === 'visited') return cell.visits > 0;
    if (filter === 'highlights') return cell.highlights > 0;
    return cell.cards > 0;
  };

  if (!doc) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <Grid3x3 className="w-4 h-4 opacity-50" />
          Open a PDF to view its reading heat map
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Reading Heat Map"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const dense = doc.pageCount > 180;
  const showNumbers = doc.pageCount <= 120;

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <Grid3x3 className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">Reading Heat Map — {doc.title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Reading Heat Map"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Stats strip */}
      <div className="px-3 py-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="border border-metro-border bg-metro-bg rounded-[2px] py-1.5">
            <div className="text-sm font-mono font-semibold tabular-nums text-metro-ink">
              {stats.pct}%
            </div>
            <div className="text-[10px] text-metro-muted">Covered</div>
          </div>
          <div className="border border-metro-border bg-metro-bg rounded-[2px] py-1.5">
            <div className="text-sm font-mono font-semibold tabular-nums text-metro-ink">
              {stats.unread}
            </div>
            <div className="text-[10px] text-metro-muted">Unread</div>
          </div>
          <div className="border border-metro-border bg-metro-bg rounded-[2px] py-1.5">
            <div className="text-sm font-mono font-semibold tabular-nums text-metro-ink">
              {stats.withHighlights}
            </div>
            <div className="text-[10px] text-metro-muted">Highlighted</div>
          </div>
          <div className="border border-metro-border bg-metro-bg rounded-[2px] py-1.5">
            <div className="text-sm font-mono font-semibold tabular-nums text-metro-ink">
              {stats.withCards}
            </div>
            <div className="text-[10px] text-metro-muted">With Cards</div>
          </div>
        </div>

        {/* Filter & legend */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                ['all', 'All'],
                ['unread', 'Unread'],
                ['visited', 'Visited'],
                ['highlights', 'Highlights'],
                ['cards', 'Cards'],
              ] as Array<[FilterMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`h-6 px-2 border text-[10.5px] font-medium rounded-[2px] cursor-pointer ${
                  filter === id
                    ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                    : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 text-[10px] text-metro-muted">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`w-2.5 h-2.5 rounded-[1px] border ${LEVEL_CLASSES[lvl]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Heat map grid */}
      <div className="flex-1 overflow-y-auto p-3 bg-metro-bg min-h-[160px]">
        <div
          className={`flex flex-wrap ${dense ? 'gap-[3px]' : 'gap-1'}`}
          role="list"
          aria-label="Pages heat map"
        >
          {cells.map((cell) => {
            const isCurrent = cell.page === ctx.currentPage;
            const visibleMatch = matchesFilter(cell);
            return (
              <button
                key={cell.page}
                type="button"
                onClick={() => {
                  ctx.jumpToTarget({ docId: doc.id, page: cell.page, flash: true });
                  onClose();
                }}
                onMouseEnter={() => setHoveredPage(cell.page)}
                onFocus={() => setHoveredPage(cell.page)}
                title={`p.${cell.label} · ${cell.visits} visit${cell.visits === 1 ? '' : 's'} · ${cell.highlights} highlights · ${cell.cards} cards`}
                aria-label={`Jump to page ${cell.label}`}
                className={`${
                  showNumbers
                    ? 'min-w-[28px] h-7 px-1 text-[10px] font-mono tabular-nums'
                    : dense
                    ? 'w-3 h-3'
                    : 'w-4 h-4'
                } border rounded-[2px] flex items-center justify-center cursor-pointer transition-opacity ${
                  LEVEL_CLASSES[cell.level]
                } ${isCurrent ? 'ring-2 ring-metro-ink ring-offset-1 ring-offset-metro-bg' : ''} ${
                  visibleMatch ? 'opacity-100' : 'opacity-15'
                }`}
              >
                {showNumbers ? cell.label : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer inspector */}
      <div className="px-3 py-2 border-t border-metro-border bg-metro-surface flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="text-[11px] text-metro-ink font-mono tabular-nums flex items-center gap-2 flex-wrap">
          {activeCell ? (
            <>
              <span className="font-semibold">p.{activeCell.label}</span>
              <span className="text-metro-muted">
                {activeCell.visits} visit{activeCell.visits === 1 ? '' : 's'}
              </span>
              <span className="text-metro-muted">· {activeCell.highlights} marks</span>
              <span className="text-metro-muted">· {activeCell.cards} cards</span>
              {activeCell.pins > 0 && (
                <span className="text-metro-muted">· {activeCell.pins} pins</span>
              )}
              {activeCell.page === ctx.currentPage && (
                <span className="text-metro-accent font-sans font-medium">(current)</span>
              )}
            </>
          ) : (
            <span className="text-metro-muted font-sans">Hover or click any square to jump.</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {confirmClear ? (
            <>
              <span className="text-[10.5px] text-metro-muted">Clear visit log?</span>
              <button
                type="button"
                onClick={() => {
                  clearDocVisits(doc.id);
                  setConfirmClear(false);
                  setVisitVersion((v) => v + 1);
                }}
                className="h-6 px-2 bg-metro-danger text-white text-[10.5px] font-medium rounded-[2px] cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="h-6 px-2 border border-metro-border bg-metro-bg text-[10.5px] text-metro-muted rounded-[2px] cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="h-6 px-2 border border-metro-border bg-metro-bg hover:text-metro-ink text-[10.5px] text-metro-muted rounded-[2px] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset visits</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReadingHeatmapPlugin;
