import React, { useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import {
  extractClozeAnswers,
  getNextClozeIndex,
  stripClozeMarkup,
  tokenizeForTapCloze,
  toggleTokenClozeAt,
  wrapSelectionAsCloze,
} from '../../utils/flashcardUtils';
import { ClozeText } from '../../components/OcclusionImage';

interface ClozeEditorProps {
  front: string;
  back: string;
  onChange: (next: { front: string; back: string }) => void;
}

/**
 * Interactive Cloze editor allowing full text editing, tapping words to hide/unhide,
 * wrapping selected phrases, choosing same-blank (`c1`) vs numbered blanks (`cN`),
 * clearing all blanks, and live card preview before saving.
 * Keeps the card's answer/note field in sync when blanked words change,
 * while preserving any custom note the user typed manually.
 */
function syncClozeBack(prevFront: string, nextFront: string, prevBack: string): string {
  const prevAnswers = extractClozeAnswers(prevFront);
  const nextAnswers = extractClozeAnswers(nextFront);
  const prevTrim = prevBack.trim();
  const prevAutoComma = prevAnswers.join(', ');
  const prevAutoDot = prevAnswers.join(' · ');

  const isAutoDerived =
    prevTrim === '' || prevTrim === prevAutoComma || prevTrim === prevAutoDot;

  if (isAutoDerived) {
    return nextAnswers.join(', ');
  }
  return prevBack;
}

export const ClozeEditor: React.FC<ClozeEditorProps> = ({
  front,
  back,
  onChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [blankMode, setBlankMode] = useState<'c1' | 'next'>('c1');
  const [previewMode, setPreviewMode] = useState(false);
  const [previewRevealed, setPreviewRevealed] = useState(false);
  const [previewClozes, setPreviewClozes] = useState<Set<number>>(() => new Set());
  const [hint, setHint] = useState<string | null>(null);

  const tokens = useMemo(
    () => (front.trim() ? tokenizeForTapCloze(front) : []),
    [front]
  );

  const answers = useMemo(() => extractClozeAnswers(front), [front]);

  const showTempHint = (msg: string) => {
    setHint(msg);
    window.setTimeout(() => setHint(null), 2600);
  };

  const applyFrontUpdate = (nextFront: string) => {
    onChange({
      front: nextFront,
      back: syncClozeBack(front, nextFront, back),
    });
  };

  const handleWrapSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const forcedIndex = blankMode === 'c1' ? 1 : getNextClozeIndex(front);
    const res = wrapSelectionAsCloze(front, el.selectionStart, el.selectionEnd, forcedIndex);
    if (!res) {
      showTempHint('Highlight a word or phrase inside the text box, or tap any word below.');
      return;
    }
    applyFrontUpdate(res.nextText);
    setHint(null);
  };

  const handleToggleToken = (idx: number) => {
    const targetIdx = blankMode === 'c1' ? 1 : getNextClozeIndex(front);
    const updated = toggleTokenClozeAt(front, idx, targetIdx);
    applyFrontUpdate(updated);
  };

  const handleClearBlanks = () => {
    const plain = stripClozeMarkup(front);
    applyFrontUpdate(plain);
  };

  return (
    <div className="space-y-2">
      {/* Toolbar: Edit/Preview + Blank Index Mode + Wrap + Clear */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <div className="inline-flex border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
          <button
            type="button"
            onClick={() => setPreviewMode(false)}
            aria-pressed={!previewMode}
            className={`h-6 px-2 text-[10px] font-mono cursor-pointer ${
              !previewMode
                ? 'bg-metro-ink text-metro-bg font-semibold'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setPreviewMode(true);
              setPreviewRevealed(false);
              setPreviewClozes(new Set());
            }}
            aria-pressed={previewMode}
            className={`h-6 px-2 text-[10px] font-mono border-l border-metro-border flex items-center gap-1 cursor-pointer ${
              previewMode
                ? 'bg-metro-ink text-metro-bg font-semibold'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Eye className="w-2.5 h-2.5" />
            <span>Preview</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {!previewMode && (
            <>
              <div
                role="group"
                aria-label="Blank grouping mode"
                className="inline-flex border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setBlankMode('c1')}
                  aria-pressed={blankMode === 'c1'}
                  title="Group tapped words under c1 (same blank)"
                  className={`h-6 px-1.5 text-[10px] font-mono cursor-pointer ${
                    blankMode === 'c1'
                      ? 'bg-metro-accent-soft text-metro-accent font-semibold'
                      : 'text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  c1
                </button>
                <button
                  type="button"
                  onClick={() => setBlankMode('next')}
                  aria-pressed={blankMode === 'next'}
                  title="Assign a new numbered blank (c2, c3…)"
                  className={`h-6 px-1.5 text-[10px] font-mono border-l border-metro-border cursor-pointer ${
                    blankMode === 'next'
                      ? 'bg-metro-accent-soft text-metro-accent font-semibold'
                      : 'text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  c+
                </button>
              </div>
              <button
                type="button"
                onClick={handleWrapSelection}
                title="Hide selected phrase as cloze"
                aria-label="Hide selected phrase as cloze"
                className="h-6 px-2 border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink text-[10px] font-mono font-bold rounded-[2px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <EyeOff className="w-3 h-3" />
                <span>[…]</span>
              </button>
              {answers.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearBlanks}
                  title="Remove all cloze blanks (keep text)"
                  aria-label="Clear cloze blanks"
                  className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-danger rounded-[2px] flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {previewMode ? (
        <div className="p-3 border border-metro-border bg-metro-surface rounded-[2px] space-y-2.5">
          <div className="text-xs font-serif leading-relaxed text-metro-ink whitespace-pre-wrap">
            {front.trim() ? (
              <ClozeText
                front={front}
                revealedAll={previewRevealed}
                revealedClozes={previewClozes}
                onToggleCloze={(blankIdx) =>
                  setPreviewClozes((prev) => {
                    const next = new Set(prev);
                    if (next.has(blankIdx)) next.delete(blankIdx);
                    else next.add(blankIdx);
                    return next;
                  })
                }
              />
            ) : (
              <span className="text-metro-muted">Enter statement text to preview.</span>
            )}
          </div>
          {answers.length > 0 && (
            <button
              type="button"
              onClick={() => setPreviewRevealed((v) => !v)}
              className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink text-[10px] font-mono rounded-[2px] cursor-pointer"
            >
              {previewRevealed ? 'Hide answers' : 'Reveal all'}
            </button>
          )}
        </div>
      ) : (
        <>
          <textarea
            ref={textareaRef}
            rows={4}
            value={front}
            onChange={(e) => applyFrontUpdate(e.target.value)}
            placeholder="Edit or paste statement, then highlight a phrase + […] or tap words below…"
            aria-label="Cloze statement"
            className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
          />
          {hint && <p className="text-[10px] text-metro-accent">{hint}</p>}

          {tokens.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono text-metro-muted flex items-center justify-between">
                <span>Tap words to hide/unhide</span>
                <span className="tabular-nums">
                  {answers.length === 0
                    ? '0 blanks'
                    : `${answers.length} ${answers.length === 1 ? 'blank' : 'blanks'}`}
                </span>
              </div>
              <div className="p-2 border border-metro-border bg-metro-surface rounded-[2px] text-xs leading-loose flex flex-wrap gap-y-1">
                {tokens.map((tok, i) => {
                  if (!tok.isWord) {
                    return (
                      <span key={i} className="whitespace-pre">
                        {tok.display}
                      </span>
                    );
                  }
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleToggleToken(i)}
                      className={`px-1 rounded-[2px] transition-colors cursor-pointer inline-flex items-center gap-0.5 ${
                        tok.isCloze
                          ? 'bg-metro-accent text-metro-accent-ink font-semibold'
                          : 'hover:bg-metro-accent-soft text-metro-ink'
                      }`}
                    >
                      <span>{tok.display}</span>
                      {tok.isCloze && tok.clozeIndex && tok.clozeIndex > 1 && (
                        <span className="text-[8.5px] opacity-80 font-mono">
                          {tok.clozeIndex}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      <input
        type="text"
        value={back}
        onChange={(e) => onChange({ front, back: e.target.value })}
        placeholder="Extra note (answers update automatically)"
        aria-label="Extra note"
        className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
      />
    </div>
  );
};
