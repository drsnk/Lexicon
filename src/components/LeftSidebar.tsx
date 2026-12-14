import React, { useMemo, useState } from 'react';
import {
  Layers,
  Trash2,
  Download,
  Sparkles,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Code2,
  RotateCcw,
  Eye,
  Table2,
  Image as ImageIcon,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  ALL_STUDY_TAGS,
  formatIntervalLabel,
  getStudyPageInfo,
  STUDY_TAG_LABELS,
  type CitationRef,
  type FlashcardRecord,
  type FocusPinRecord,
  type HighlightRecord,
  type LexiconDocument,
  type MCQQuestion,
  type SrsRating,
  type StudyTag,
} from '../db/schema';

export type DeckTagScope = StudyTag | 'all';

interface LeftSidebarProps {
  width: number;
  aiEnabled: boolean;
  doc: LexiconDocument | null;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  flashcards: FlashcardRecord[];
  mcqs: MCQQuestion[];
  generatingDeck: boolean;
  deckNotice: string | null;
  explainingMcqId: string | null;
  deckSubMode: 'srs' | 'mcq';
  onChangeDeckSubMode: (mode: 'srs' | 'mcq') => void;
  onGenerateCloze: (tagFilter?: DeckTagScope) => void;
  onGenerateMcq: (tagFilter?: DeckTagScope) => void;
  onGenerateTableCards: () => void;
  onGenerateOcclusionCards: () => void;
  onRateFlashcard: (cardId: string, rating: SrsRating) => void;
  onDeleteFlashcard: (cardId: string) => void;
  onSelectMcqOption: (mcqId: string, optionIndex: number) => void;
  onExplainWrongMcq: (mcq: MCQQuestion, chosenIndex: number) => void;
  onResetMcqQuiz: () => void;
  onDeleteMcq: (mcqId: string) => void;
  onJumpToCitation: (citation: CitationRef) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  width,
  aiEnabled,
  doc,
  highlights,
  focusPins,
  flashcards,
  mcqs,
  generatingDeck,
  deckNotice,
  explainingMcqId,
  deckSubMode,
  onChangeDeckSubMode,
  onGenerateCloze,
  onGenerateMcq,
  onGenerateTableCards,
  onGenerateOcclusionCards,
  onRateFlashcard,
  onDeleteFlashcard,
  onSelectMcqOption,
  onExplainWrongMcq,
  onResetMcqQuiz,
  onDeleteMcq,
  onJumpToCitation,
}) => {
  const [deckTagFilter, setDeckTagFilter] = useState<DeckTagScope>('all');
  const [cardRevealed, setCardRevealed] = useState(false);
  const [revealedMasks, setRevealedMasks] = useState<Set<number>>(new Set());
  const [showMcqJson, setShowMcqJson] = useState(false);

  const dueCards = useMemo(() => {
    const now = Date.now();
    return flashcards.filter((c) => c.dueDate <= now);
  }, [flashcards]);

  const activeCard = dueCards[0] ?? flashcards[0] ?? null;

  const totalSelections = highlights.length + focusPins.length;
  const hasTableSelections =
    highlights.some((h) => (h.tags ?? []).includes('table')) ||
    focusPins.some((p) => (p.tags ?? []).includes('table') || p.kind === 'table');
  const hasOcclusionSelections = focusPins.some(
    (p) =>
      Boolean(p.imageDataUrl) &&
      ((p.tags ?? []).includes('image-occlusion') || p.kind === 'image-occlusion')
  );

  const quizStats = useMemo(() => {
    const answered = mcqs.filter((m) => m.selectedIndex !== null);
    const correct = answered.filter((m) => m.selectedIndex === m.correctIndex);
    const pct = answered.length > 0 ? Math.round((correct.length / answered.length) * 100) : 0;
    return { total: mcqs.length, answered: answered.length, correct: correct.length, pct };
  }, [mcqs]);

  const resetCardViewState = () => {
    setCardRevealed(false);
    setRevealedMasks(new Set());
  };

  const renderClozeFront = (front: string, revealed: boolean) => {
    const parts = front.split(/(\{\{c\d+::[^}]+\}\})/g);
    return parts.map((part, idx) => {
      const m = part.match(/^\{\{c\d+::([^}]+)\}\}$/);
      if (!m) return <React.Fragment key={idx}>{part}</React.Fragment>;
      if (revealed) {
        return (
          <span
            key={idx}
            className="px-1 font-semibold bg-metro-accent-soft text-metro-accent border-b border-metro-accent"
          >
            {m[1]}
          </span>
        );
      }
      return (
        <span
          key={idx}
          className="px-1.5 mx-0.5 font-mono text-xs bg-metro-surface-alt border border-metro-accent text-metro-accent"
        >
          [...]
        </span>
      );
    });
  };

  const handleExportApkg = async () => {
    if (flashcards.length === 0) return;
    const zip = new JSZip();
    const deckTitle = doc ? `Lexicon - ${doc.title}` : 'Lexicon Deck';
    const mediaMap: Record<string, string> = {};
    let mediaIndex = 0;

    const ankiLines = flashcards.map((c) => {
      let mediaTag = '';
      if (c.imageDataUrl && c.imageDataUrl.startsWith('data:image/')) {
        const base64 = c.imageDataUrl.split(',')[1];
        if (base64) {
          const fileName = `lexicon-occ-${mediaIndex}.png`;
          zip.file(String(mediaIndex), base64, { base64: true });
          mediaMap[String(mediaIndex)] = fileName;
          mediaTag = `<br><img src="${fileName}" />`;
          mediaIndex += 1;
        }
      }
      const pLabel = getStudyPageInfo(doc, c.page).label;
      return `${c.front.replace(/\t|\n/g, ' ')}${mediaTag}\t${c.back.replace(/\t|\n/g, ' ')} [p. ${pLabel}]`;
    });

    zip.file('media', JSON.stringify(mediaMap));
    zip.file(
      'collection.json',
      JSON.stringify(
        {
          deck: deckTitle,
          exportedAt: new Date().toISOString(),
          cardCount: flashcards.length,
          cards: flashcards.map((c) => ({
            type: c.type,
            front: c.front,
            back: c.back,
            page: c.page,
            sourceQuote: c.sourceQuote,
            occlusionRects: c.occlusionRects ?? [],
            intervalDays: c.interval,
            easeFactor: c.easeFactor,
            repetitions: c.repetitions,
          })),
        },
        null,
        2
      )
    );
    zip.file('anki_import_tsv.txt', ankiLines.join('\n'));

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc?.title ?? 'lexicon-deck').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 48)}.apkg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      data-ui-id="pane-left-nav"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden select-none"
    >
      {/* Recall-Only Header */}
      <div className="h-10 px-3 shrink-0 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Layers className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="text-xs font-bold tracking-tight text-metro-ink truncate">
            Recall
          </span>
        </div>

        <button
          type="button"
          data-ui-id="btn-export-apkg"
          disabled={flashcards.length === 0}
          onClick={handleExportApkg}
          title="Export deck as Anki .apkg"
          className="h-6 px-2 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-[11px] font-medium flex items-center gap-1 rounded-[2px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
        >
          <Download className="w-3 h-3" />
          <span>.apkg</span>
        </button>
      </div>

      {/* Sub-mode switcher: SM-2 Flashcards vs MCQ Practice Quiz */}
      <div
        data-ui-id="panel-recall-deck"
        className="flex-1 flex flex-col overflow-hidden bg-metro-bg"
      >
        <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
          <div className="grid grid-cols-2 border border-metro-border bg-metro-bg rounded-[2px]">
            <button
              type="button"
              onClick={() => onChangeDeckSubMode('srs')}
              className={`h-7 text-[11px] font-semibold font-mono tabular-nums cursor-pointer ${
                deckSubMode === 'srs'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-muted hover:text-metro-ink'
              }`}
            >
              Cards ({dueCards.length}/{flashcards.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeDeckSubMode('mcq')}
              className={`h-7 text-[11px] font-semibold font-mono tabular-nums border-l border-metro-border cursor-pointer ${
                deckSubMode === 'mcq'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-muted hover:text-metro-ink'
              }`}
            >
              Quiz ({mcqs.length})
            </button>
          </div>

          {/* Tag Filter Bar & AI Generators (hidden when AI is turned off) */}
          {aiEnabled && (
            <>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setDeckTagFilter('all')}
                  className={`h-6 px-2 text-[10px] font-mono border rounded-full whitespace-nowrap cursor-pointer ${
                    deckTagFilter === 'all'
                      ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                  }`}
                >
                  All ({totalSelections})
                </button>
                {ALL_STUDY_TAGS.filter((t) => t !== 'summary').map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setDeckTagFilter(deckTagFilter === tag ? 'all' : tag)}
                    className={`h-6 px-2 text-[10px] font-mono border rounded-full whitespace-nowrap cursor-pointer ${
                      deckTagFilter === tag
                        ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                        : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                    }`}
                  >
                    {STUDY_TAG_LABELS[tag]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-ui-id="btn-gen-cloze"
                  disabled={generatingDeck || !doc || totalSelections === 0}
                  onClick={() => {
                    onChangeDeckSubMode('srs');
                    onGenerateCloze(deckTagFilter);
                  }}
                  className="h-7 px-2 border border-metro-accent bg-metro-accent text-metro-accent-ink text-[11px] font-semibold flex items-center justify-center gap-1 rounded-[2px] whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>{generatingDeck ? 'Working...' : 'Gen Cards'}</span>
                </button>

                <button
                  type="button"
                  data-ui-id="btn-gen-mcq"
                  disabled={generatingDeck || !doc || totalSelections === 0}
                  onClick={() => {
                    onChangeDeckSubMode('mcq');
                    onGenerateMcq(deckTagFilter);
                  }}
                  className="h-7 px-2 border border-metro-ink bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-[11px] font-semibold flex items-center justify-center gap-1 rounded-[2px] whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <HelpCircle className="w-3 h-3 text-metro-accent shrink-0" />
                  <span>{generatingDeck ? 'Working...' : 'Gen Quiz'}</span>
                </button>
              </div>
            </>
          )}

          {(hasTableSelections || hasOcclusionSelections) && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={generatingDeck || !hasTableSelections}
                onClick={() => {
                  onChangeDeckSubMode('srs');
                  onGenerateTableCards();
                }}
                className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-[10px] font-medium flex items-center justify-center gap-1 rounded-[2px] cursor-pointer disabled:opacity-40"
              >
                <Table2 className="w-3 h-3 text-metro-accent" />
                <span>Table Cards</span>
              </button>
              <button
                type="button"
                disabled={generatingDeck || !hasOcclusionSelections}
                onClick={() => {
                  onChangeDeckSubMode('srs');
                  onGenerateOcclusionCards();
                }}
                className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-[10px] font-medium flex items-center justify-center gap-1 rounded-[2px] cursor-pointer disabled:opacity-40"
              >
                <ImageIcon className="w-3 h-3 text-metro-accent" />
                <span>Occlusion</span>
              </button>
            </div>
          )}

          {deckNotice && (
            <div className="px-2 py-1.5 border border-metro-accent bg-metro-accent-soft text-[11px] text-metro-ink rounded-[2px]">
              {deckNotice}
            </div>
          )}
        </div>

        {/* Sub-view A: SM-2 Flashcards */}
        {deckSubMode === 'srs' && (
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            <div data-ui-id="srs-card-viewer" className="space-y-3">
              {!activeCard ? (
                <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] space-y-2 text-xs text-metro-muted">
                  <p className="font-semibold text-metro-ink">No recall cards yet</p>
                  <p className="leading-relaxed">
                    {aiEnabled
                      ? 'Select any text or region on the PDF to create cards right from the selection tool, or highlight passages and tap Gen Cards.'
                      : 'Select text on the PDF and tap the Flashcard icon, or use Image Occlusion to mask diagrams and build your deck.'}
                  </p>
                </div>
              ) : (
                <div className="border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
                  <div className="px-3 py-1.5 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-metro-muted">
                    <span className="truncate">
                      {activeCard.type === 'image-occlusion'
                        ? 'Occlusion'
                        : activeCard.type === 'table'
                        ? 'Table'
                        : activeCard.type === 'cloze'
                        ? 'Cloze'
                        : 'Q&A'}{' '}
                      · EF {activeCard.easeFactor.toFixed(2)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!doc) return;
                          onJumpToCitation({
                            id: activeCard.id,
                            docId: doc.id,
                            docTitle: doc.title,
                            page: activeCard.page,
                            snippet: activeCard.sourceQuote,
                            bbox: activeCard.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
                          });
                        }}
                        title={`Jump to page ${getStudyPageInfo(doc, activeCard.page).label}`}
                        className="w-6 h-6 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold cursor-pointer"
                      >
                        {getStudyPageInfo(doc, activeCard.page).label}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFlashcard(activeCard.id);
                          resetCardViewState();
                        }}
                        aria-label="Delete flashcard"
                        className="text-metro-muted hover:text-metro-danger cursor-pointer p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3 space-y-3">
                    {activeCard.imageDataUrl && (
                      <div className="border border-metro-border bg-metro-surface-alt p-1.5 flex items-center justify-center">
                        <div className="relative inline-block bg-white border border-metro-border leading-none">
                          <img
                            src={activeCard.imageDataUrl}
                            alt={activeCard.front}
                            className="block max-w-full max-h-56 w-auto h-auto"
                          />
                          {activeCard.type === 'image-occlusion' &&
                            (activeCard.occlusionRects ?? []).map((mask, idx) => {
                              const isUncovered = cardRevealed || revealedMasks.has(idx);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    setRevealedMasks((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    });
                                  }}
                                  title={
                                    isUncovered
                                      ? `Mask #${idx + 1} revealed — Tap to re-hide`
                                      : `Tap to reveal masked section #${idx + 1}`
                                  }
                                  style={{
                                    left: `${mask.x * 100}%`,
                                    top: `${mask.y * 100}%`,
                                    width: `${mask.w * 100}%`,
                                    height: `${mask.h * 100}%`,
                                  }}
                                  className={`absolute flex items-center justify-center gap-0.5 text-[9px] font-mono font-bold cursor-pointer ${
                                    isUncovered
                                      ? 'bg-transparent border-2 border-dashed border-metro-success text-metro-success'
                                      : 'bg-metro-accent border border-white text-white'
                                  }`}
                                >
                                  {!isUncovered && (
                                    <>
                                      <Eye className="w-2.5 h-2.5 shrink-0" />
                                      <span>#{idx + 1}</span>
                                    </>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <p className="text-xs font-serif text-metro-ink leading-relaxed select-text whitespace-pre-wrap">
                      {activeCard.type === 'cloze'
                        ? renderClozeFront(activeCard.front, cardRevealed)
                        : activeCard.front}
                    </p>

                    {!cardRevealed ? (
                      <button
                        type="button"
                        onClick={() => setCardRevealed(true)}
                        className="w-full h-8 border border-metro-ink bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-xs font-semibold rounded-[2px] cursor-pointer"
                      >
                        Reveal Answer
                      </button>
                    ) : (
                      <div className="pt-2.5 border-t border-metro-border space-y-2">
                        <div className="text-xs font-semibold text-metro-accent whitespace-pre-wrap">
                          {activeCard.back}
                        </div>
                        {activeCard.sourceQuote && (
                          <p className="text-[11px] text-metro-muted font-serif leading-snug">
                            “{activeCard.sourceQuote}”
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SM-2 Rating Buttons */}
              <div
                data-ui-id="srs-rating-buttons"
                className="grid grid-cols-4 gap-1"
              >
                {(
                  [
                    { rating: 0 as SrsRating, label: 'Again', tone: 'text-metro-danger' },
                    { rating: 1 as SrsRating, label: 'Hard', tone: 'text-metro-warn' },
                    { rating: 2 as SrsRating, label: 'Good', tone: 'text-metro-accent' },
                    { rating: 3 as SrsRating, label: 'Easy', tone: 'text-metro-success' },
                  ]
                ).map((btn) => (
                  <button
                    key={btn.rating}
                    type="button"
                    disabled={!activeCard || !cardRevealed}
                    onClick={() => {
                      if (!activeCard) return;
                      onRateFlashcard(activeCard.id, btn.rating);
                      resetCardViewState();
                    }}
                    className="py-1.5 px-1 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt rounded-[2px] flex flex-col items-center cursor-pointer disabled:opacity-40"
                  >
                    <span className={`text-[11px] font-semibold ${btn.tone}`}>{btn.label}</span>
                    <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                      {activeCard ? formatIntervalLabel(activeCard, btn.rating) : '—'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {flashcards.length > 0 && (
              <div className="border-t border-metro-border pt-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-metro-muted">
                  Queue ({flashcards.length})
                </div>
                <div className="divide-y divide-metro-border border border-metro-border rounded-[2px]">
                  {flashcards.slice(0, 12).map((c) => (
                    <div
                      key={c.id}
                      className="px-2.5 py-1.5 bg-metro-bg flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate text-metro-ink">
                        <span className="font-mono text-[9px] text-metro-accent uppercase mr-1">
                          {c.type === 'image-occlusion' ? 'OCCL' : c.type}
                        </span>
                        {c.back}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!doc) return;
                          onJumpToCitation({
                            id: c.id,
                            docId: doc.id,
                            docTitle: doc.title,
                            page: c.page,
                            snippet: c.sourceQuote,
                            bbox: c.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
                          });
                        }}
                        title={`Jump to page ${getStudyPageInfo(doc, c.page).label}`}
                        className="w-6 h-6 rounded-full border border-metro-border bg-metro-surface hover:border-metro-accent hover:text-metro-accent flex items-center justify-center text-[10px] font-mono tabular-nums text-metro-muted shrink-0 cursor-pointer"
                      >
                        {getStudyPageInfo(doc, c.page).label}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sub-view B: MCQ Practice Quiz */}
        {deckSubMode === 'mcq' && (
          <div
            data-ui-id="mcq-practice-quiz"
            className="flex-1 overflow-y-auto p-3 space-y-3"
          >
            {mcqs.length > 0 && (
              <div className="border border-metro-border bg-metro-surface px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="text-metro-ink font-semibold">
                  {quizStats.correct}/{quizStats.answered} ({quizStats.pct}%)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowMcqJson((v) => !v)}
                    title="Inspect JSON"
                    className="h-6 px-1.5 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt flex items-center gap-1 rounded-[2px] cursor-pointer"
                  >
                    <Code2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onResetMcqQuiz}
                    title="Reset quiz answers"
                    className="h-6 px-1.5 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt flex items-center gap-1 rounded-[2px] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {showMcqJson && mcqs.length > 0 && (
              <pre className="p-2 border border-metro-border bg-metro-surface text-[10px] font-mono text-metro-ink overflow-x-auto max-h-44 select-text">
                {JSON.stringify(
                  mcqs.map((m) => ({
                    question: m.question,
                    options: m.options,
                    correctIndex: m.correctIndex,
                    page: m.page,
                    sourceQuote: m.sourceQuote,
                  })),
                  null,
                  2
                )}
              </pre>
            )}

            {mcqs.length === 0 ? (
              <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] space-y-2 text-xs text-metro-muted">
                <p className="font-semibold text-metro-ink">No quiz questions yet</p>
                <p className="leading-relaxed">
                  {aiEnabled
                    ? 'Select passages on the PDF and use the selection tool AI action or tag highlights as Quiz, then tap Gen Quiz.'
                    : 'Turn on AI Features in Settings to generate practice quizzes from your highlighted passages.'}
                </p>
              </div>
            ) : (
              mcqs.map((mcq, qIdx) => {
                const answered = mcq.selectedIndex !== null;
                const isCorrect = answered && mcq.selectedIndex === mcq.correctIndex;
                const isWrong = answered && mcq.selectedIndex !== mcq.correctIndex;
                const isExplaining = explainingMcqId === mcq.id;

                return (
                  <div
                    key={mcq.id}
                    className="border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden"
                  >
                    <div className="px-3 py-1.5 bg-metro-surface border-b border-metro-border flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="font-semibold text-metro-ink">Q{qIdx + 1}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToCitation({
                              id: mcq.id,
                              docId: mcq.docId,
                              docTitle: mcq.docTitle,
                              page: mcq.page,
                              snippet: mcq.sourceQuote,
                              bbox: mcq.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.18 },
                            })
                          }
                          title={`Jump to source on page ${getStudyPageInfo(doc, mcq.page).label}`}
                          className="w-6 h-6 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold cursor-pointer"
                        >
                          {getStudyPageInfo(doc, mcq.page).label}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMcq(mcq.id)}
                          aria-label="Delete question"
                          className="text-metro-muted hover:text-metro-danger cursor-pointer p-0.5"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 space-y-2">
                      <p className="text-xs font-semibold text-metro-ink leading-relaxed whitespace-pre-wrap">
                        {mcq.question}
                      </p>

                      <div className="space-y-1.5">
                        {mcq.options.map((opt, oIdx) => {
                          const selected = mcq.selectedIndex === oIdx;
                          const rightOpt = oIdx === mcq.correctIndex;
                          let styleCls =
                            'border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt';
                          if (answered) {
                            if (rightOpt) {
                              styleCls =
                                'border-metro-success bg-metro-surface text-metro-ink font-semibold';
                            } else if (selected && !rightOpt) {
                              styleCls =
                                'border-metro-danger bg-metro-surface text-metro-danger font-medium';
                            } else {
                              styleCls = 'border-metro-border bg-metro-bg text-metro-muted opacity-70';
                            }
                          }

                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => onSelectMcqOption(mcq.id, oIdx)}
                              className={`w-full text-left px-2 py-1.5 border rounded-[2px] text-xs flex items-start gap-1.5 cursor-pointer ${styleCls}`}
                            >
                              <span className="font-mono font-bold shrink-0">
                                {OPTION_LETTERS[oIdx]}.
                              </span>
                              <span className="flex-1 leading-snug">{opt}</span>
                              {answered && rightOpt && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-metro-success shrink-0 mt-0.5" />
                              )}
                              {answered && selected && !rightOpt && (
                                <XCircle className="w-3.5 h-3.5 text-metro-danger shrink-0 mt-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {isCorrect && (
                        <div className="p-2 border border-metro-success bg-metro-surface text-[11px] text-metro-ink space-y-1">
                          <div className="font-semibold text-metro-success">
                            Correct · p. {getStudyPageInfo(doc, mcq.page).label}
                          </div>
                          <p className="font-serif text-metro-muted leading-snug">
                            “{mcq.sourceQuote}”
                          </p>
                        </div>
                      )}

                      {isWrong && aiEnabled && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={isExplaining}
                            onClick={() =>
                              mcq.selectedIndex !== null &&
                              onExplainWrongMcq(mcq, mcq.selectedIndex)
                            }
                            className="w-full h-7 px-2 border border-metro-danger bg-metro-surface text-metro-danger hover:bg-metro-surface-alt text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-50"
                          >
                            {isExplaining ? 'Checking source...' : 'Explain Why Wrong'}
                          </button>

                          {mcq.wrongExplanation && (
                            <div className="p-2 border border-metro-border bg-metro-surface text-[11px] text-metro-ink leading-relaxed whitespace-pre-wrap select-text">
                              {mcq.wrongExplanation}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
