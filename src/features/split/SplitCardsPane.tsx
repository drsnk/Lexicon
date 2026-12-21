import React, { useMemo, useState } from 'react';
import { BookMarked, EyeOff, ExternalLink, PauseCircle, RotateCcw } from 'lucide-react';
import type { FlashcardRecord, SrsRating } from '../../db/schema';
import { TermLookupText } from '../study/TermLookupText';
import {
  buryCardForToday,
  isCardHiddenFromStudy,
  loadCardStatusStore,
  toggleSuspendCard,
} from '../study/cardStatus';
import type { MedicalLookupResult } from '../../utils/medicalLookup';
import { MedicalLookupPopover } from '../../components/MedicalLookupPopover';

interface SplitCardsPaneProps {
  cards: FlashcardRecord[];
  onRateCard?: (cardId: string, rating: SrsRating) => void;
  onJumpToSource: (docId: string, page: number) => void;
}

/**
 * Compact active-recall review pane docked inside Split View so you can
 * review flashcards side-by-side with your textbook and jump/peek sources instantly.
 */
export const SplitCardsPane: React.FC<SplitCardsPaneProps> = ({
  cards,
  onRateCard,
  onJumpToSource,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [statusStore, setStatusStore] = useState(() => loadCardStatusStore());
  const [lookupHit, setLookupHit] = useState<{ res: MedicalLookupResult; word: string } | null>(
    null
  );
  const [index, setIndex] = useState(0);

  const dueQueue = useMemo(() => {
    const now = Date.now();
    return cards
      .filter((c) => !isCardHiddenFromStudy(c.id, statusStore))
      .sort((a, b) => {
        const aDue = a.dueDate <= now ? 0 : 1;
        const bDue = b.dueDate <= now ? 0 : 1;
        return aDue - bDue || a.dueDate - b.dueDate;
      });
  }, [cards, statusStore]);

  const card = dueQueue[index % Math.max(1, dueQueue.length)] ?? null;

  if (!card) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-metro-muted gap-2">
        <BookMarked className="w-6 h-6 opacity-40" />
        <span>No active flashcards available to review.</span>
      </div>
    );
  }

  const handleRate = (rating: SrsRating) => {
    onRateCard?.(card.id, rating);
    setRevealed(false);
    setLookupHit(null);
    setIndex((i) => i + 1);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-metro-bg overflow-y-auto p-3 gap-3">
      <div className="flex items-center justify-between text-[10.5px] font-mono text-metro-muted">
        <span>
          {(index % dueQueue.length) + 1} / {dueQueue.length} · {card.deck || 'General'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onJumpToSource(card.docId, card.page)}
            title="Jump to source PDF page"
            className="h-6 px-1.5 border border-metro-border bg-metro-surface hover:border-metro-accent text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" />
            <span>p.{card.page}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusStore(buryCardForToday(card.id));
              setRevealed(false);
            }}
            title="Bury for today"
            className="h-6 w-6 border border-metro-border bg-metro-surface hover:text-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusStore(toggleSuspendCard(card.id));
              setRevealed(false);
            }}
            title="Suspend card"
            className="h-6 w-6 border border-metro-border bg-metro-surface hover:text-metro-danger rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <PauseCircle className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="border border-metro-border bg-metro-surface rounded-[2px] p-4 space-y-3">
        <div className="text-[10px] font-mono uppercase tracking-wider text-metro-muted">Front</div>
        <div className="text-sm font-medium text-metro-ink leading-relaxed">
          <TermLookupText
            text={card.front}
            onLookupTerm={(res, word) => setLookupHit({ res, word })}
          />
        </div>
        {card.imageDataUrl && card.imageSide !== 'back' && (
          <img
            src={card.imageDataUrl}
            alt="Card prompt"
            className="max-h-44 rounded-[2px] border border-metro-border object-contain"
          />
        )}

        {revealed ? (
          <div className="pt-3 border-t border-metro-border space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-metro-accent">
              Answer
            </div>
            <div className="text-sm font-serif text-metro-ink leading-relaxed whitespace-pre-wrap">
              <TermLookupText
                text={card.back || card.sourceQuote || ''}
                onLookupTerm={(res, word) => setLookupHit({ res, word })}
              />
            </div>
            {card.imageDataUrl && card.imageSide === 'back' && (
              <img
                src={card.imageDataUrl}
                alt="Card answer"
                className="max-h-44 rounded-[2px] border border-metro-border object-contain"
              />
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full h-9 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] cursor-pointer"
          >
            Show Answer
          </button>
        )}
      </div>

      {revealed && (
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              [0, 'Again', 'border-metro-danger/60 text-metro-danger'],
              [1, 'Hard', 'border-metro-border text-metro-ink'],
              [2, 'Good', 'border-metro-accent text-metro-accent'],
              [3, 'Easy', 'border-metro-border text-metro-ink'],
            ] as Array<[SrsRating, string, string]>
          ).map(([r, label, cls]) => (
            <button
              key={r}
              type="button"
              onClick={() => handleRate(r)}
              className={`h-8 border bg-metro-surface hover:bg-metro-surface-alt text-[11px] font-semibold rounded-[2px] cursor-pointer ${cls}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {lookupHit && (
        <div className="border border-metro-border rounded-[2px] overflow-hidden">
          <MedicalLookupPopover
            initialResult={lookupHit.res}
            selectedQuery={lookupHit.word}
            onClose={() => setLookupHit(null)}
          />
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setRevealed(false);
            setLookupHit(null);
            setIndex((i) => i + 1);
          }}
          className="text-[10.5px] font-mono text-metro-muted hover:text-metro-ink flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Skip</span>
        </button>
      </div>
    </div>
  );
};
