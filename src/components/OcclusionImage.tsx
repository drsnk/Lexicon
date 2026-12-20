import React from 'react';
import { Eye } from 'lucide-react';
import type { FlashcardRecord } from '../db/schema';
import { getCardTargetIndices } from '../utils/flashcardUtils';

interface OcclusionImageProps {
  card: FlashcardRecord;
  url: string;
  isOcclusion: boolean;
  cardRevealed: boolean;
  revealedMasks: Set<number>;
  peekOtherMasks: boolean;
  maxHeightClass?: string;
  onToggleMask: (idx: number) => void;
}

export const OcclusionImage: React.FC<OcclusionImageProps> = ({
  card,
  url,
  isOcclusion,
  cardRevealed,
  revealedMasks,
  peekOtherMasks,
  maxHeightClass = 'max-h-56',
  onToggleMask,
}) => {
  const rects = card.occlusionRects ?? [];
  const targetIndices = isOcclusion ? getCardTargetIndices(card) : [];
  const targetSet = new Set(targetIndices);
  const hasTargets = targetIndices.length > 0;
  const mode =
    card.occlusionMode ?? (hasTargets ? 'hide-one-guess-one' : 'all-at-once');

  return (
    <div className="border border-metro-border bg-metro-surface-alt p-1.5 flex items-center justify-center rounded-[2px]">
      <div className="relative inline-block bg-white border border-metro-border leading-none">
        <img
          src={url}
          alt={card.front || 'Flashcard figure'}
          className={`block max-w-full ${maxHeightClass} w-auto h-auto`}
        />
        {isOcclusion &&
          rects.map((mask, idx) => {
            const isTarget = hasTargets && targetSet.has(idx);
            const isOther = hasTargets && !targetSet.has(idx);

            // In Hide 1 mode, keep non-target labels visible as clean context
            if (mode === 'hide-one-guess-one' && isOther) {
              return null;
            }

            const isUncovered = hasTargets
              ? isTarget
                ? cardRevealed || revealedMasks.has(idx)
                : peekOtherMasks || revealedMasks.has(idx)
              : cardRevealed || revealedMasks.has(idx);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onToggleMask(idx)}
                title={
                  isTarget
                    ? isUncovered
                      ? 'Target uncovered — tap to hide'
                      : 'Target mask — tap to reveal'
                    : isUncovered
                    ? `Mask #${idx + 1} uncovered — tap to hide`
                    : `Tap to peek mask #${idx + 1}`
                }
                aria-label={
                  isTarget
                    ? `Target mask ${idx + 1}`
                    : `Mask ${idx + 1}`
                }
                style={{
                  left: `${mask.x * 100}%`,
                  top: `${mask.y * 100}%`,
                  width: `${mask.w * 100}%`,
                  height: `${mask.h * 100}%`,
                }}
                className={`absolute flex items-center justify-center gap-0.5 text-[9px] font-mono font-bold cursor-pointer ${
                  isUncovered
                    ? isTarget
                      ? 'bg-transparent border-2 border-dashed border-metro-success text-metro-success'
                      : 'bg-transparent border border-dashed border-metro-muted/70 text-metro-muted'
                    : isTarget
                    ? 'bg-amber-500 border-2 border-white text-white shadow-sm'
                    : isOther
                    ? 'bg-slate-700/95 border border-slate-500/80 text-slate-200'
                    : 'bg-metro-accent border border-white text-white'
                }`}
              >
                {!isUncovered &&
                  (isTarget ? (
                    <span className="text-[10px] font-bold">?</span>
                  ) : isOther ? (
                    <span className="sr-only">Hidden mask #{idx + 1}</span>
                  ) : (
                    <>
                      <Eye className="w-2.5 h-2.5 shrink-0" />
                      <span>#{idx + 1}</span>
                    </>
                  ))}
              </button>
            );
          })}
      </div>
    </div>
  );
};

interface ClozeTextProps {
  front: string;
  revealedAll: boolean;
  revealedClozes: Set<number>;
  onToggleCloze: (blankIdx: number) => void;
}

export const ClozeText: React.FC<ClozeTextProps> = ({
  front,
  revealedAll,
  revealedClozes,
  onToggleCloze,
}) => {
  const parts = front.split(/(\{\{c\d+::[^}]+\}\})/g);
  let clozeSeq = 0;
  return (
    <>
      {parts.map((part, idx) => {
        const m = part.match(/^\{\{c\d+::([^}]+)\}\}$/);
        if (!m) return <React.Fragment key={idx}>{part}</React.Fragment>;
        const blankIdx = clozeSeq++;
        const isShown = revealedAll || revealedClozes.has(blankIdx);
        if (isShown) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                if (revealedAll) return;
                onToggleCloze(blankIdx);
              }}
              className="inline px-1 mx-0.5 font-semibold bg-metro-accent-soft text-metro-accent border-b border-metro-accent rounded-[1px] cursor-pointer"
            >
              {m[1]}
            </button>
          );
        }
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onToggleCloze(blankIdx)}
            title="Tap to reveal this blank"
            className="inline px-1.5 mx-0.5 font-mono text-[11px] bg-metro-surface-alt border border-metro-accent text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer"
          >
            [...]
          </button>
        );
      })}
    </>
  );
};
