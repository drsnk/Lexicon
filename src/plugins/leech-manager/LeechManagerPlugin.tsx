import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  getAllFlashcards,
  saveFlashcard,
  type FlashcardRecord,
} from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  clearCardLapse,
  loadCardLapses,
  loadSuspendedCardIds,
  setCardSuspended,
} from './storage';

const LeechManagerPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [cards, setCards] = useState<FlashcardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'leeches' | 'suspended'>('leeches');
  const [lapses, setLapses] = useState<Record<string, number>>(() => loadCardLapses());
  const [suspended, setSuspended] = useState<Set<string>>(() => loadSuspendedCardIds());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAllFlashcards()
      .then((all) => {
        if (!cancelled) setCards(all);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const leeches = useMemo(
    () =>
      cards
        .filter((c) => (lapses[c.id] ?? 0) >= 2 || (c.lastReviewedAt && c.easeFactor <= 1.85))
        .sort((a, b) => (lapses[b.id] ?? 0) - (lapses[a.id] ?? 0) || a.easeFactor - b.easeFactor),
    [cards, lapses]
  );

  const suspendedCards = useMemo(
    () => cards.filter((c) => suspended.has(c.id)),
    [cards, suspended]
  );

  const list = tab === 'leeches' ? leeches : suspendedCards;

  const docTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of ctx.documents) map.set(d.id, d.title);
    return map;
  }, [ctx.documents]);

  const toggleSuspend = async (card: FlashcardRecord) => {
    const nextSuspended = !suspended.has(card.id);
    const updatedSet = setCardSuspended(card.id, nextSuspended);
    setSuspended(new Set(updatedSet));
    // Push dueDate far out when suspended, restore to now when unsuspended
    const updatedCard: FlashcardRecord = {
      ...card,
      dueDate: nextSuspended ? Date.now() + 100 * 365 * 86_400_000 : Date.now(),
    };
    await saveFlashcard(updatedCard);
    setCards((prev) => prev.map((c) => (c.id === card.id ? updatedCard : c)));
    await ctx.refreshWorkspace();
  };

  const resetEase = async (card: FlashcardRecord) => {
    clearCardLapse(card.id);
    setLapses(loadCardLapses());
    const updatedCard: FlashcardRecord = {
      ...card,
      easeFactor: 2.5,
      interval: 0,
      repetitions: 0,
      dueDate: Date.now(),
    };
    await saveFlashcard(updatedCard);
    setCards((prev) => prev.map((c) => (c.id === card.id ? updatedCard : c)));
    await ctx.refreshWorkspace();
  };

  return (
    <div className="flex flex-col max-h-[80dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>Leeches & Suspended</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close leech manager"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-8 grid grid-cols-2 border-b border-metro-border bg-metro-surface-alt text-[11px] font-semibold shrink-0">
        <button
          type="button"
          aria-pressed={tab === 'leeches'}
          onClick={() => setTab('leeches')}
          className={`cursor-pointer border-r border-metro-border ${
            tab === 'leeches'
              ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
              : 'text-metro-muted hover:text-metro-ink'
          }`}
        >
          Leeches ({leeches.length})
        </button>
        <button
          type="button"
          aria-pressed={tab === 'suspended'}
          onClick={() => setTab('suspended')}
          className={`cursor-pointer ${
            tab === 'suspended'
              ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
              : 'text-metro-muted hover:text-metro-ink'
          }`}
        >
          Suspended ({suspendedCards.length})
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[180px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : list.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-metro-muted">
            {tab === 'leeches'
              ? 'No hard or repeatedly missed cards detected yet.'
              : 'No suspended cards.'}
          </div>
        ) : (
          list.map((card) => {
            const isSusp = suspended.has(card.id);
            const lapseCount = lapses[card.id] ?? 0;
            return (
              <div key={card.id} className="px-3 py-2 flex items-start justify-between gap-2.5 hover:bg-metro-surface">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-medium text-metro-ink line-clamp-2">
                    {card.front || card.sourceQuote || '(Image card)'}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-metro-muted">
                    <span className="truncate max-w-[160px]">
                      {docTitleById.get(card.docId) ?? 'Document'}
                    </span>
                    <span>EF {(card.easeFactor || 2.5).toFixed(2)}</span>
                    {lapseCount > 0 && <span className="text-amber-500">{lapseCount} lapses</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Reset ease & lapses"
                    onClick={() => void resetEase(card)}
                    className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-accent hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title={isSusp ? 'Unsuspend card' : 'Suspend card'}
                    onClick={() => void toggleSuspend(card)}
                    className={`h-6 px-2 border text-[10px] font-mono font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer ${
                      isSusp
                        ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                        : 'border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent'
                    }`}
                  >
                    {isSusp ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span>{isSusp ? 'Resume' : 'Pause'}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default LeechManagerPlugin;
