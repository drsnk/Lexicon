import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Loader2, X } from 'lucide-react';
import { getPageTextsByDoc } from '../../db/schema';
import type { PluginComponentProps } from '../types';

const WPM_KEY = 'lexicon-reading-wpm-v1';

function formatEta(minutes: number): string {
  if (minutes < 1) return '< 1 min';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

const ReadingEtaPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [wpm, setWpm] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(WPM_KEY));
      return saved >= 60 && saved <= 1000 ? saved : 220;
    } catch {
      return 220;
    }
  });
  const [pageWords, setPageWords] = useState<Array<{ page: number; words: number }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!doc) {
      setPageWords([]);
      return;
    }
    setLoading(true);
    getPageTextsByDoc(doc.id)
      .then((pages) => {
        if (cancelled) return;
        setPageWords(
          pages.map((p) => ({
            page: p.page,
            words: (p.fullText || '').trim().split(/\s+/).filter(Boolean).length,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setPageWords([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const metrics = useMemo(() => {
    if (!doc || pageWords.length === 0) return null;
    const totalWords = pageWords.reduce((s, p) => s + p.words, 0);
    const remainingWords = pageWords
      .filter((p) => p.page >= ctx.currentPage)
      .reduce((s, p) => s + p.words, 0);
    const avgPerPage = Math.max(1, Math.round(totalWords / pageWords.length));
    const unindexedPages = Math.max(0, doc.pageCount - pageWords.length);
    const estRemainingWords = remainingWords + unindexedPages * avgPerPage;
    const estTotalWords = totalWords + unindexedPages * avgPerPage;
    return {
      avgPerPage,
      estRemainingWords,
      estTotalWords,
      etaMin: estRemainingWords / Math.max(60, wpm),
      totalMin: estTotalWords / Math.max(60, wpm),
      pctDone: estTotalWords > 0 ? Math.min(100, Math.round(((estTotalWords - estRemainingWords) / estTotalWords) * 100)) : 0,
    };
  }, [doc, pageWords, ctx.currentPage, wpm]);

  const updateWpm = (next: number) => {
    const clamped = Math.min(1000, Math.max(60, Math.round(next)));
    setWpm(clamped);
    try {
      window.localStorage.setItem(WPM_KEY, String(clamped));
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Clock className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Reading ETA</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reading ETA"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-3 bg-metro-surface">
        {!doc ? (
          <p className="text-xs text-metro-muted py-3 text-center">Open a PDF to estimate reading time.</p>
        ) : loading ? (
          <div className="py-6 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : !metrics ? (
          <p className="text-xs text-metro-muted py-3 text-center">No indexed text on this PDF yet.</p>
        ) : (
          <>
            <div className="p-3 border border-metro-border bg-metro-bg rounded-[2px] text-center space-y-1">
              <div className="text-[10px] font-mono uppercase text-metro-muted">Remaining</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-metro-accent">
                {formatEta(metrics.etaMin)}
              </div>
              <div className="text-[11px] font-mono text-metro-muted tabular-nums">
                {metrics.estRemainingWords.toLocaleString()} words left · {metrics.pctDone}% done
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
                <div className="text-[10px] font-mono uppercase text-metro-muted">Full PDF</div>
                <div className="text-xs font-mono font-semibold text-metro-ink">
                  {formatEta(metrics.totalMin)}
                </div>
              </div>
              <div className="p-2 border border-metro-border bg-metro-bg rounded-[2px]">
                <div className="text-[10px] font-mono uppercase text-metro-muted">Avg / Page</div>
                <div className="text-xs font-mono font-semibold text-metro-ink">
                  {metrics.avgPerPage} w
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-metro-ink">Reading Speed</span>
                <span className="font-mono font-semibold tabular-nums text-metro-accent">
                  {wpm} WPM
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={600}
                step={10}
                value={wpm}
                onChange={(e) => updateWpm(Number(e.target.value))}
                className="w-full accent-metro-accent cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-metro-muted">
                <button type="button" onClick={() => updateWpm(160)} className="hover:text-metro-accent cursor-pointer">
                  Dense (160)
                </button>
                <button type="button" onClick={() => updateWpm(220)} className="hover:text-metro-accent cursor-pointer">
                  Normal (220)
                </button>
                <button type="button" onClick={() => updateWpm(350)} className="hover:text-metro-accent cursor-pointer">
                  Skim (350)
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ReadingEtaPlugin;
