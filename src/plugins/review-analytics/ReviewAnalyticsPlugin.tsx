import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Flame, Loader2, X } from 'lucide-react';
import { getAllFlashcards, type FlashcardRecord } from '../../db/schema';
import { loadStudyStats } from '../study-timer/storage';
import type { PluginComponentProps } from '../types';
import { dateKeyOffset, loadReviewHistory } from './storage';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shortDayLabel(daysOffset: number): string {
  if (daysOffset === 0) return 'Today';
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return DAY_LABELS[d.getDay()];
}

const ReviewAnalyticsPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [scope, setScope] = useState<'all' | 'doc'>(ctx.activeDoc ? 'all' : 'all');
  const [allCards, setAllCards] = useState<FlashcardRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAllFlashcards()
      .then((cards) => {
        if (!cancelled) setAllCards(cards);
      })
      .catch(() => {
        if (!cancelled) setAllCards([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => loadStudyStats(), []);
  const history = useMemo(() => loadReviewHistory(), []);

  const scopedCards = useMemo(() => {
    if (scope === 'doc' && ctx.activeDocId) {
      return allCards.filter((c) => c.docId === ctx.activeDocId);
    }
    return allCards;
  }, [allCards, scope, ctx.activeDocId]);

  const now = Date.now();

  const summary = useMemo(() => {
    let newCount = 0;
    let learningCount = 0;
    let matureCount = 0;
    let dueNow = 0;
    let easeSum = 0;
    let reviewedCardCount = 0;

    for (const c of scopedCards) {
      if (c.dueDate <= now) dueNow += 1;
      if (c.repetitions === 0 && !c.lastReviewedAt) {
        newCount += 1;
      } else if (c.interval >= 21) {
        matureCount += 1;
      } else {
        learningCount += 1;
      }
      if (c.lastReviewedAt) {
        easeSum += c.easeFactor || 2.5;
        reviewedCardCount += 1;
      }
    }

    const totalRated = Object.values(history).reduce((acc, b) => acc + b.total, 0);
    const totalPassed = Object.values(history).reduce(
      (acc, b) => acc + b.hard + b.good + b.easy,
      0
    );
    const retentionPct = totalRated > 0 ? Math.round((totalPassed / totalRated) * 100) : null;
    const avgEase = reviewedCardCount > 0 ? (easeSum / reviewedCardCount).toFixed(2) : '—';

    return {
      total: scopedCards.length,
      dueNow,
      newCount,
      learningCount,
      matureCount,
      retentionPct,
      avgEase,
    };
  }, [scopedCards, history, now]);

  // Last 14 days activity
  const last14 = useMemo(() => {
    const items = [];
    let maxVal = 1;
    for (let i = -13; i <= 0; i++) {
      const key = dateKeyOffset(i);
      const bucket = history[key];
      const count = bucket?.total ?? 0;
      if (count > maxVal) maxVal = count;
      items.push({ key, offset: i, count });
    }
    return { items, maxVal };
  }, [history]);

  // Next 7 days due forecast
  const next7 = useMemo(() => {
    const counts = new Array<number>(7).fill(0);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const dayMs = 86_400_000;

    for (const c of scopedCards) {
      const diffDays = Math.floor((c.dueDate - startOfToday.getTime()) / dayMs);
      if (diffDays <= 0) {
        counts[0] += 1;
      } else if (diffDays < 7) {
        counts[diffDays] += 1;
      }
    }
    const maxVal = Math.max(1, ...counts);
    return {
      items: counts.map((count, i) => ({
        label: shortDayLabel(i),
        count,
        idx: i,
      })),
      maxVal,
    };
  }, [scopedCards]);

  // Per-document breakdown
  const deckRows = useMemo(() => {
    const map = new Map<string, { docId: string; title: string; total: number; due: number }>();
    for (const d of ctx.documents) {
      map.set(d.id, { docId: d.id, title: d.title, total: 0, due: 0 });
    }
    for (const c of allCards) {
      const existing = map.get(c.docId) ?? {
        docId: c.docId,
        title: 'Document',
        total: 0,
        due: 0,
      };
      existing.total += 1;
      if (c.dueDate <= now) existing.due += 1;
      map.set(c.docId, existing);
    }
    return Array.from(map.values())
      .filter((r) => r.total > 0)
      .sort((a, b) => b.due - a.due || b.total - a.total);
  }, [allCards, ctx.documents, now]);

  const maturityTotal = Math.max(1, summary.total);

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <BarChart3 className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Review Analytics</span>
        </span>
        <div className="flex items-center gap-1.5">
          {ctx.activeDoc && (
            <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
                className={`h-6 px-2 text-[10px] font-mono cursor-pointer ${
                  scope === 'all'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'bg-metro-surface text-metro-muted hover:text-metro-ink'
                }`}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={scope === 'doc'}
                onClick={() => setScope('doc')}
                className={`h-6 px-2 text-[10px] font-mono cursor-pointer ${
                  scope === 'doc'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'bg-metro-surface text-metro-muted hover:text-metro-ink'
                }`}
              >
                Active
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review analytics"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center text-metro-muted bg-metro-surface">
          <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
        </div>
      ) : (
        <div className="p-3.5 space-y-3.5 overflow-y-auto bg-metro-surface">
          {/* KPI strip */}
          <div className="grid grid-cols-4 gap-2">
            <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
              <div className="text-[10px] font-mono uppercase text-metro-muted flex items-center gap-1">
                <Flame className="w-3 h-3 text-metro-accent" />
                <span>Streak</span>
              </div>
              <div className="text-base font-mono font-bold tabular-nums text-metro-ink">
                {stats.streakDays}d
              </div>
            </div>
            <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
              <div className="text-[10px] font-mono uppercase text-metro-muted">Today</div>
              <div className="text-base font-mono font-bold tabular-nums text-metro-ink">
                {stats.todayReviewed}
              </div>
            </div>
            <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
              <div className="text-[10px] font-mono uppercase text-metro-muted">Retention</div>
              <div className="text-base font-mono font-bold tabular-nums text-metro-ink">
                {summary.retentionPct === null ? '—' : `${summary.retentionPct}%`}
              </div>
            </div>
            <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
              <div className="text-[10px] font-mono uppercase text-metro-muted">Due Now</div>
              <div className="text-base font-mono font-bold tabular-nums text-metro-accent">
                {summary.dueNow}
              </div>
            </div>
          </div>

          {/* Card maturity bar */}
          <div className="space-y-1.5 border border-metro-border bg-metro-bg p-2.5 rounded-[2px]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-metro-ink">Deck Maturity ({summary.total})</span>
              <span className="font-mono text-[10px] text-metro-muted">Avg Ease {summary.avgEase}</span>
            </div>
            <div className="h-2.5 w-full bg-metro-surface-alt border border-metro-border flex overflow-hidden rounded-[1px]">
              <div
                className="h-full bg-metro-muted/45"
                style={{ width: `${(summary.newCount / maturityTotal) * 100}%` }}
                title={`New: ${summary.newCount}`}
              />
              <div
                className="h-full bg-amber-500/80"
                style={{ width: `${(summary.learningCount / maturityTotal) * 100}%` }}
                title={`Learning: ${summary.learningCount}`}
              />
              <div
                className="h-full bg-metro-accent"
                style={{ width: `${(summary.matureCount / maturityTotal) * 100}%` }}
                title={`Mature: ${summary.matureCount}`}
              />
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono tabular-nums text-metro-muted">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 bg-metro-muted/45 inline-block" />
                New {summary.newCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 bg-amber-500/80 inline-block" />
                Learning {summary.learningCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 bg-metro-accent inline-block" />
                Mature {summary.matureCount}
              </span>
            </div>
          </div>

          {/* 14-day review activity SVG bar chart */}
          <div className="space-y-1.5 border border-metro-border bg-metro-bg p-2.5 rounded-[2px]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-metro-ink">Last 14 Days</span>
              <span className="font-mono text-[10px] text-metro-muted tabular-nums">
                Total {stats.totalReviewed}
              </span>
            </div>
            <div className="h-20 flex items-end gap-1 pt-2">
              {last14.items.map((d) => {
                const hPct = d.count > 0 ? Math.max(10, Math.round((d.count / last14.maxVal) * 100)) : 2;
                return (
                  <div
                    key={d.key}
                    className="flex-1 h-full flex flex-col items-center justify-end"
                    title={`${d.key}: ${d.count} review${d.count === 1 ? '' : 's'}`}
                  >
                    <div
                      className={`w-full rounded-[1px] ${
                        d.count > 0
                          ? d.offset === 0
                            ? 'bg-metro-accent'
                            : 'bg-metro-accent/60'
                          : 'bg-metro-border/70'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[9px] font-mono text-metro-muted">
              <span>14d ago</span>
              <span>Today</span>
            </div>
          </div>

          {/* 7-day due forecast */}
          <div className="space-y-1.5 border border-metro-border bg-metro-bg p-2.5 rounded-[2px]">
            <div className="text-[11px] font-semibold text-metro-ink">7-Day Due Forecast</div>
            <div className="h-20 flex items-end gap-2 pt-2">
              {next7.items.map((d) => {
                const hPct = d.count > 0 ? Math.max(12, Math.round((d.count / next7.maxVal) * 100)) : 2;
                return (
                  <div
                    key={d.idx}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-0.5"
                    title={`${d.label}: ${d.count} due`}
                  >
                    <span className="text-[9px] font-mono tabular-nums text-metro-muted leading-none">
                      {d.count > 0 ? d.count : ''}
                    </span>
                    <div
                      className={`w-full rounded-[1px] ${
                        d.idx === 0 && d.count > 0
                          ? 'bg-metro-accent'
                          : d.count > 0
                          ? 'bg-metro-ink/55'
                          : 'bg-metro-border/70'
                      }`}
                      style={{ height: `${Math.min(78, hPct)}%` }}
                    />
                    <span className="text-[9px] font-mono text-metro-muted leading-none mt-0.5">
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-deck summary */}
          {deckRows.length > 0 && (
            <div className="border border-metro-border bg-metro-bg rounded-[2px] divide-y divide-metro-border/70">
              {deckRows.map((row) => (
                <button
                  key={row.docId}
                  type="button"
                  onClick={() => {
                    ctx.openDocument(row.docId);
                    onClose();
                  }}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-metro-surface cursor-pointer"
                >
                  <span className="text-xs text-metro-ink truncate">{row.title}</span>
                  <span className="flex items-center gap-2 font-mono text-[10px] tabular-nums shrink-0">
                    <span className={row.due > 0 ? 'text-metro-accent font-semibold' : 'text-metro-muted'}>
                      {row.due} due
                    </span>
                    <span className="text-metro-muted">/{row.total}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReviewAnalyticsPlugin;
