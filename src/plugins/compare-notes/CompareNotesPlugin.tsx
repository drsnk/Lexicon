import React, { useEffect, useMemo, useState } from 'react';
import { Columns3, Loader2, X } from 'lucide-react';
import {
  getAllFlashcards,
  getAllHighlights,
  type FlashcardRecord,
  type HighlightRecord,
} from '../../db/schema';
import type { PluginComponentProps } from '../types';

const CompareNotesPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [docA, setDocA] = useState<string>(ctx.documents[0]?.id ?? '');
  const [docB, setDocB] = useState<string>(ctx.documents[1]?.id ?? ctx.documents[0]?.id ?? '');
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [cards, setCards] = useState<FlashcardRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([getAllHighlights(), getAllFlashcards()])
      .then(([hl, fc]) => {
        if (!cancelled) {
          setHighlights(hl);
          setCards(fc);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const statsA = useMemo(
    () => ({
      hl: highlights.filter((h) => h.docId === docA),
      fc: cards.filter((c) => c.docId === docA),
    }),
    [highlights, cards, docA]
  );

  const statsB = useMemo(
    () => ({
      hl: highlights.filter((h) => h.docId === docB),
      fc: cards.filter((c) => c.docId === docB),
    }),
    [highlights, cards, docB]
  );

  const sharedTags = useMemo(() => {
    const a = new Set<string>();
    const b = new Set<string>();
    for (const h of statsA.hl) for (const t of h.tags ?? []) a.add(t);
    for (const c of statsA.fc) for (const t of c.tags ?? []) a.add(t);
    for (const h of statsB.hl) for (const t of h.tags ?? []) b.add(t);
    for (const c of statsB.fc) for (const t of c.tags ?? []) b.add(t);
    return Array.from(a).filter((t) => b.has(t)).sort();
  }, [statsA, statsB]);

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Columns3 className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Compare Notes</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close compare notes"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {ctx.documents.length < 2 ? (
        <div className="p-6 text-center text-xs text-metro-muted bg-metro-surface">
          Add at least two PDFs to compare highlights and flashcards side by side.
        </div>
      ) : loading ? (
        <div className="py-10 flex items-center justify-center bg-metro-surface">
          <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
        </div>
      ) : (
        <div className="flex-1 overflow-hidden flex flex-col bg-metro-surface">
          <div className="grid grid-cols-2 gap-2 p-2.5 border-b border-metro-border shrink-0">
            <select
              value={docA}
              onChange={(e) => setDocA(e.target.value)}
              className="h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink truncate"
            >
              {ctx.documents.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
            <select
              value={docB}
              onChange={(e) => setDocB(e.target.value)}
              className="h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink truncate"
            >
              {ctx.documents.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
          </div>

          {sharedTags.length > 0 && (
            <div className="px-3 py-1.5 border-b border-metro-border bg-metro-bg flex items-center gap-1.5 flex-wrap text-[10px] font-mono shrink-0">
              <span className="text-metro-muted">Shared tags:</span>
              {sharedTags.map((t) => (
                <span key={t} className="px-1.5 py-0.5 bg-metro-accent-soft text-metro-accent border border-metro-accent/40 rounded-[2px]">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="flex-1 grid grid-cols-2 divide-x divide-metro-border overflow-hidden min-h-[220px]">
            {[statsA, statsB].map((s, idx) => (
              <div key={idx} className="overflow-y-auto p-2.5 space-y-2 bg-metro-bg">
                <div className="text-[10px] font-mono uppercase text-metro-muted">
                  {s.hl.length} highlights · {s.fc.length} cards
                </div>
                {s.hl.slice(0, 30).map((h) => (
                  <div key={h.id} className="p-2 border border-metro-border bg-metro-surface rounded-[2px] text-[11px] text-metro-ink space-y-1">
                    <div className="line-clamp-3">{h.text}</div>
                    {h.note && <div className="text-metro-muted italic">{h.note}</div>}
                    <div className="text-[9.5px] font-mono text-metro-muted">p.{h.page}</div>
                  </div>
                ))}
                {s.hl.length === 0 && (
                  <div className="text-[11px] text-metro-muted py-4 text-center">No highlights</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default CompareNotesPlugin;
