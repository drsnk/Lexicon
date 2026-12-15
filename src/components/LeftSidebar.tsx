import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Layers,
  Trash2,
  Download,
  Sparkles,
  Eye,
  EyeOff,
  Scissors,
  Pencil,
  Upload,
  FlipHorizontal2,
  Undo2,
  Check,
  Search,
  X,
  RotateCcw,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  formatIntervalLabel,
  getStudyPageInfo,
  type CitationRef,
  type FlashcardRecord,
  type FlashcardType,
  type FocusPinRecord,
  type HighlightRecord,
  type LexiconDocument,
  type NormalizedRect,
  type SrsRating,
} from '../db/schema';
import {
  extractClozeAnswers,
  tokenizeForTapCloze,
  toggleTokenClozeAt,
  wrapSelectionAsCloze,
  type ComposerCardType,
  type FlashcardDraft,
} from '../utils/flashcardUtils';

export type FlashcardPanelTab = 'review' | 'create';
type CardFilterType = 'all' | 'qa' | 'cloze' | 'image' | 'image-occlusion';

interface LeftSidebarProps {
  width: number;
  aiEnabled: boolean;
  doc: LexiconDocument | null;
  currentPage: number;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  flashcards: FlashcardRecord[];
  generatingDeck: boolean;
  deckNotice: string | null;
  activeTab: FlashcardPanelTab;
  draft: FlashcardDraft;
  onChangeTab: (tab: FlashcardPanelTab) => void;
  onChangeDraft: (next: FlashcardDraft) => void;
  onResetDraft: (type?: ComposerCardType) => void;
  onSaveDraft: (draft: FlashcardDraft) => void;
  onStartEditCard: (card: FlashcardRecord) => void;
  onRequestPdfSnip: (mode: 'image' | 'occlusion') => void;
  onGenerateAiCloze: () => void;
  onRateFlashcard: (cardId: string, rating: SrsRating) => void;
  onDeleteFlashcard: (cardId: string) => void;
  onJumpToCitation: (citation: CitationRef) => void;
}

const CARD_TYPE_LABELS: Record<FlashcardType, string> = {
  qa: 'Front/Back',
  cloze: 'Cloze',
  image: 'Image',
  'image-occlusion': 'Occlusion',
  table: 'Table',
};

const SHORT_TYPE_LABELS: Record<FlashcardType, string> = {
  qa: 'Q&A',
  cloze: 'Cloze',
  image: 'Img',
  'image-occlusion': 'Occl',
  table: 'Tbl',
};

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  width,
  aiEnabled,
  doc,
  currentPage,
  highlights,
  focusPins,
  flashcards,
  generatingDeck,
  deckNotice,
  activeTab,
  draft,
  onChangeTab,
  onChangeDraft,
  onResetDraft,
  onSaveDraft,
  onStartEditCard,
  onRequestPdfSnip,
  onGenerateAiCloze,
  onRateFlashcard,
  onDeleteFlashcard,
  onJumpToCitation,
}) => {
  // Review state
  const [typeFilter, setTypeFilter] = useState<CardFilterType>('all');
  const [deckSearch, setDeckSearch] = useState('');
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [cardRevealed, setCardRevealed] = useState(false);
  const [revealedMasks, setRevealedMasks] = useState<Set<number>>(new Set());
  const [revealedClozes, setRevealedClozes] = useState<Set<number>>(new Set());

  // Create state
  const clozeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const inlineOccRef = useRef<HTMLDivElement>(null);
  const inlineOccStartRef = useRef<{ x: number; y: number } | null>(null);
  const [inlineOccDrag, setInlineOccDrag] = useState<NormalizedRect | null>(null);
  const [inlineOccPeek, setInlineOccPeek] = useState(false);
  const [clozeHint, setClozeHint] = useState<string | null>(null);

  const now = Date.now();

  const filteredCards = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return flashcards.filter((c) => {
      if (typeFilter !== 'all') {
        if (typeFilter === 'qa') {
          if (c.type !== 'qa' && c.type !== 'table') return false;
        } else if (c.type !== typeFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${c.front} ${c.back} ${c.sourceQuote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [flashcards, typeFilter, deckSearch]);

  const dueCards = useMemo(
    () => filteredCards.filter((c) => c.dueDate <= now),
    [filteredCards, now]
  );

  const allDueCount = useMemo(
    () => flashcards.filter((c) => c.dueDate <= now).length,
    [flashcards, now]
  );

  const activeCard = useMemo(() => {
    if (selectedReviewId) {
      const explicit = filteredCards.find((c) => c.id === selectedReviewId);
      if (explicit) return explicit;
    }
    if (dueCards.length > 0) return dueCards[0];
    if (practiceAhead && filteredCards.length > 0) return filteredCards[0];
    return null;
  }, [selectedReviewId, filteredCards, dueCards, practiceAhead]);

  const resetRevealState = () => {
    setCardRevealed(false);
    setRevealedMasks(new Set());
    setRevealedClozes(new Set());
  };

  useEffect(() => {
    resetRevealState();
  }, [activeCard?.id]);

  // Keyboard shortcuts during Review (Space to reveal, 1-4 to rate)
  useEffect(() => {
    if (activeTab !== 'review' || !activeCard) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' && !cardRevealed) {
        e.preventDefault();
        setCardRevealed(true);
      } else if (cardRevealed && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        e.preventDefault();
        const rating = (parseInt(e.code.replace('Digit', ''), 10) - 1) as SrsRating;
        onRateFlashcard(activeCard.id, rating);
        setSelectedReviewId(null);
        resetRevealState();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeTab, activeCard, cardRevealed, onRateFlashcard]);

  const totalSelections = highlights.length + focusPins.length;

  const renderClozeProse = (front: string, revealedAll: boolean) => {
    const parts = front.split(/(\{\{c\d+::[^}]+\}\})/g);
    let clozeSeq = 0;
    return parts.map((part, idx) => {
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
              setRevealedClozes((prev) => {
                const next = new Set(prev);
                next.delete(blankIdx);
                return next;
              });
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
          onClick={() =>
            setRevealedClozes((prev) => {
              const next = new Set(prev);
              next.add(blankIdx);
              return next;
            })
          }
          title="Tap to reveal this blank"
          className="inline px-1.5 mx-0.5 font-mono text-[11px] bg-metro-surface-alt border border-metro-accent text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer"
        >
          [...]
        </button>
      );
    });
  };

  // Inline Occlusion Mask Drawing inside the Create Tab
  const handleInlineOccDown = (e: React.PointerEvent) => {
    if (!inlineOccRef.current) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const box = inlineOccRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    inlineOccStartRef.current = { x, y };
    setInlineOccDrag({ x, y, w: 0, h: 0 });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleInlineOccMove = (e: React.PointerEvent) => {
    if (!inlineOccStartRef.current || !inlineOccRef.current) return;
    const box = inlineOccRef.current.getBoundingClientRect();
    const cx = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const cy = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    const sx = inlineOccStartRef.current.x;
    const sy = inlineOccStartRef.current.y;
    setInlineOccDrag({
      x: Math.min(sx, cx),
      y: Math.min(sy, cy),
      w: Math.abs(cx - sx),
      h: Math.abs(cy - sy),
    });
  };

  const handleInlineOccUp = () => {
    if (!inlineOccStartRef.current) return;
    const rect = inlineOccDrag;
    inlineOccStartRef.current = null;
    setInlineOccDrag(null);
    if (rect && rect.w > 0.03 && rect.h > 0.03) {
      onChangeDraft({
        ...draft,
        occlusionRects: [...draft.occlusionRects, rect],
      });
    }
  };

  const handleUploadImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeDraft({
          ...draft,
          imageDataUrl: reader.result,
          page: draft.page || currentPage,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleWrapClozeSelection = () => {
    const el = clozeTextareaRef.current;
    if (!el) return;
    const res = wrapSelectionAsCloze(draft.front, el.selectionStart, el.selectionEnd);
    if (!res) {
      setClozeHint('Select a word or phrase inside the text box, or tap any word below.');
      window.setTimeout(() => setClozeHint(null), 2600);
      return;
    }
    const answers = extractClozeAnswers(res.nextText);
    onChangeDraft({
      ...draft,
      front: res.nextText,
      back: draft.back.trim() ? draft.back : answers.join(', '),
    });
    setClozeHint(null);
  };

  const clozeTokens = useMemo(
    () => (draft.type === 'cloze' && draft.front.trim() ? tokenizeForTapCloze(draft.front) : []),
    [draft.type, draft.front]
  );

  const canSaveDraft = useMemo(() => {
    if (!doc) return false;
    if (draft.type === 'qa') {
      return Boolean((draft.front.trim() || draft.imageDataUrl) && (draft.back.trim() || draft.backImageDataUrl));
    }
    if (draft.type === 'cloze') {
      return Boolean(draft.front.trim() && extractClozeAnswers(draft.front).length > 0);
    }
    if (draft.type === 'image') {
      return Boolean(draft.imageDataUrl);
    }
    if (draft.type === 'image-occlusion') {
      return Boolean(draft.imageDataUrl && draft.occlusionRects.length > 0);
    }
    return false;
  }, [doc, draft]);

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
          const fileName = `lexicon-card-${mediaIndex}.png`;
          zip.file(String(mediaIndex), base64, { base64: true });
          mediaMap[String(mediaIndex)] = fileName;
          mediaTag = `<br><img src="${fileName}" />`;
          mediaIndex += 1;
        }
      }
      const pLabel = getStudyPageInfo(doc, c.page).label;
      const frontText = c.front.replace(/\t|\n/g, ' ');
      const backText = c.back.replace(/\t|\n/g, ' ');
      const frontOut = c.imageSide === 'back' ? frontText : `${frontText}${mediaTag}`;
      const backOut = c.imageSide === 'back' ? `${backText}${mediaTag}` : backText;
      return `${frontOut}\t${backOut} [p. ${pLabel}]`;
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
            imageSide: c.imageSide ?? 'front',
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

  const renderCardImage = (
    card: FlashcardRecord,
    url: string,
    isOcclusion: boolean
  ) => (
    <div className="border border-metro-border bg-metro-surface-alt p-1.5 flex items-center justify-center rounded-[2px]">
      <div className="relative inline-block bg-white border border-metro-border leading-none">
        <img
          src={url}
          alt={card.front || 'Flashcard figure'}
          className="block max-w-full max-h-56 w-auto h-auto"
        />
        {isOcclusion &&
          (card.occlusionRects ?? []).map((mask, idx) => {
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
                    ? `Mask #${idx + 1} uncovered — tap to hide`
                    : `Tap to uncover mask #${idx + 1}`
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
  );

  return (
    <aside
      data-ui-id="pane-left-nav"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden select-none"
    >
      {/* Clean Flashcards Header */}
      <div className="h-10 px-3 shrink-0 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="text-xs font-bold tracking-tight text-metro-ink whitespace-nowrap">
            Flashcards
          </span>
          <span className="text-[11px] font-mono tabular-nums text-metro-muted truncate">
            {allDueCount} due · {flashcards.length}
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

      {/* Review | Create Primary Segmented Switch */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div
          role="tablist"
          aria-label="Flashcards mode"
          className="grid grid-cols-2 border border-metro-border bg-metro-bg rounded-[2px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'review'}
            onClick={() => onChangeTab('review')}
            className={`h-7 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'review'
                ? 'bg-metro-accent text-metro-accent-ink'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            Review ({allDueCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => onChangeTab('create')}
            className={`h-7 text-xs font-semibold border-l border-metro-border cursor-pointer whitespace-nowrap ${
              activeTab === 'create'
                ? 'bg-metro-accent text-metro-accent-ink'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            {draft.editingCardId ? 'Edit Card' : 'Create'}
          </button>
        </div>

        {deckNotice && (
          <div className="px-2 py-1.5 border border-metro-accent bg-metro-accent-soft text-[11px] text-metro-ink rounded-[2px]">
            {deckNotice}
          </div>
        )}
      </div>

      {/* TAB 1: REVIEW */}
      {activeTab === 'review' && (
        <div
          data-ui-id="panel-flashcards-review"
          className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 bg-metro-bg"
        >
          {/* Card Type Filter Bar */}
          {flashcards.length > 0 && (
            <div className="grid grid-cols-5 border border-metro-border bg-metro-surface rounded-[2px] shrink-0">
              {(
                [
                  { id: 'all' as CardFilterType, label: 'All' },
                  { id: 'qa' as CardFilterType, label: 'Q&A' },
                  { id: 'cloze' as CardFilterType, label: 'Cloze' },
                  { id: 'image' as CardFilterType, label: 'Image' },
                  { id: 'image-occlusion' as CardFilterType, label: 'Occl' },
                ] as const
              ).map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(item.id);
                    setSelectedReviewId(null);
                  }}
                  className={`h-6 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    idx > 0 ? 'border-l border-metro-border' : ''
                  } ${
                    typeFilter === item.id
                      ? 'bg-metro-ink text-metro-bg font-semibold'
                      : 'text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Active Review Stage */}
          <div data-ui-id="srs-card-viewer" className="space-y-3">
            {flashcards.length === 0 ? (
              <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] space-y-3 text-xs text-metro-muted">
                <p className="font-semibold text-metro-ink">No flashcards yet</p>
                <p className="leading-relaxed">
                  Select any text on the PDF to tap <strong className="text-metro-ink">Front</strong>,{' '}
                  <strong className="text-metro-ink">Back</strong>, or{' '}
                  <strong className="text-metro-ink">Cloze</strong>, or use{' '}
                  <strong className="text-metro-ink">Snip</strong> in the toolbar for Image and Occlusion cards.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeTab('create')}
                  className="w-full h-8 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Create First Flashcard
                </button>
              </div>
            ) : !activeCard ? (
              <div className="border border-metro-border bg-metro-surface p-4 rounded-[2px] space-y-2.5 text-xs text-metro-muted">
                <p className="font-semibold text-metro-ink">
                  {filteredCards.length === 0
                    ? 'No cards match this filter'
                    : 'All caught up for now'}
                </p>
                <p className="leading-relaxed">
                  {filteredCards.length === 0
                    ? 'Switch back to All or create a new card of this type.'
                    : `You have reviewed all due cards in this view (${filteredCards.length} total).`}
                </p>
                {filteredCards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPracticeAhead(true)}
                    className="w-full h-8 border border-metro-ink bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs font-semibold rounded-[2px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Practice Ahead</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="border border-metro-border bg-metro-surface rounded-[2px] overflow-hidden">
                  {/* Card Meta Row (Zero-pill clean text + circular page dot) */}
                  <div className="px-3 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-metro-muted">
                    <span className="truncate">
                      {CARD_TYPE_LABELS[activeCard.type]} · EF {activeCard.easeFactor.toFixed(2)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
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
                        onClick={() => onStartEditCard(activeCard)}
                        title="Edit flashcard"
                        aria-label="Edit flashcard"
                        className="text-metro-muted hover:text-metro-ink cursor-pointer p-1"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFlashcard(activeCard.id);
                          setSelectedReviewId(null);
                          resetRevealState();
                        }}
                        title="Delete flashcard"
                        aria-label="Delete flashcard"
                        className="text-metro-muted hover:text-metro-danger cursor-pointer p-1"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Card Front & Back Content */}
                  <div className="p-3.5 space-y-3 bg-metro-bg">
                    {/* Front Image (for Occlusion, Image-on-Front, or Front/Back with front image) */}
                    {activeCard.imageDataUrl && activeCard.imageSide !== 'back' &&
                      renderCardImage(
                        activeCard,
                        activeCard.imageDataUrl,
                        activeCard.type === 'image-occlusion'
                      )}

                    {/* Front Text */}
                    {activeCard.front.trim() && (
                      <div className="text-xs font-serif text-metro-ink leading-relaxed select-text whitespace-pre-wrap">
                        {activeCard.type === 'cloze'
                          ? renderClozeProse(activeCard.front, cardRevealed)
                          : activeCard.front}
                      </div>
                    )}

                    {/* Reveal Trigger OR Revealed Back */}
                    {!cardRevealed ? (
                      <button
                        type="button"
                        onClick={() => setCardRevealed(true)}
                        className="w-full h-8 border border-metro-ink bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-xs font-semibold rounded-[2px] cursor-pointer"
                      >
                        {activeCard.type === 'image-occlusion'
                          ? 'Reveal All Masks'
                          : 'Show Answer'}
                      </button>
                    ) : (
                      <div className="pt-3 border-t border-metro-border space-y-2.5">
                        {/* Back Image (if Image card set to Back, or Q&A with backImageDataUrl) */}
                        {activeCard.imageDataUrl &&
                          activeCard.imageSide === 'back' &&
                          renderCardImage(activeCard, activeCard.imageDataUrl, false)}
                        {activeCard.backImageDataUrl &&
                          renderCardImage(activeCard, activeCard.backImageDataUrl, false)}

                        {activeCard.back.trim() && (
                          <div className="text-xs font-semibold text-metro-accent leading-relaxed whitespace-pre-wrap select-text">
                            {activeCard.back}
                          </div>
                        )}

                        {activeCard.sourceQuote &&
                          activeCard.sourceQuote.trim() !== activeCard.front.trim() &&
                          activeCard.sourceQuote.trim() !== activeCard.back.trim() && (
                            <p className="text-[11px] text-metro-muted font-serif leading-snug">
                              “{activeCard.sourceQuote}”
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                </div>

                {/* SM-2 Rating Controls */}
                <div data-ui-id="srs-rating-buttons" className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { rating: 0 as SrsRating, label: 'Again', tone: 'text-metro-danger' },
                      { rating: 1 as SrsRating, label: 'Hard', tone: 'text-metro-warn' },
                      { rating: 2 as SrsRating, label: 'Good', tone: 'text-metro-accent' },
                      { rating: 3 as SrsRating, label: 'Easy', tone: 'text-metro-success' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      disabled={!cardRevealed}
                      onClick={() => {
                        onRateFlashcard(activeCard.id, btn.rating);
                        setSelectedReviewId(null);
                        resetRevealState();
                      }}
                      className="py-1.5 px-1 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt rounded-[2px] flex flex-col items-center cursor-pointer disabled:opacity-40"
                    >
                      <span className={`text-[11px] font-semibold ${btn.tone}`}>{btn.label}</span>
                      <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                        {formatIntervalLabel(activeCard, btn.rating)}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Deck Browser List */}
          {flashcards.length > 0 && (
            <div className="border-t border-metro-border pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-metro-muted">
                  Deck · {filteredCards.length} card{filteredCards.length === 1 ? '' : 's'}
                </span>
                {aiEnabled && totalSelections > 0 && (
                  <button
                    type="button"
                    disabled={generatingDeck}
                    onClick={onGenerateAiCloze}
                    className="text-[11px] font-medium text-metro-accent hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{generatingDeck ? 'Generating...' : 'AI from Marks'}</span>
                  </button>
                )}
              </div>

              {flashcards.length >= 6 && (
                <div className="relative">
                  <Search className="w-3 h-3 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={deckSearch}
                    onChange={(e) => setDeckSearch(e.target.value)}
                    placeholder="Search cards..."
                    className="w-full h-7 pl-6 pr-6 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  {deckSearch && (
                    <button
                      type="button"
                      onClick={() => setDeckSearch('')}
                      aria-label="Clear search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              <div className="divide-y divide-metro-border border border-metro-border rounded-[2px]">
                {filteredCards.map((c) => {
                  const isCurrent = activeCard?.id === c.id;
                  const pLbl = getStudyPageInfo(doc, c.page).label;
                  const previewText =
                    c.type === 'cloze'
                      ? c.front.replace(/\{\{c\d+::([^}]+)\}\}/g, '$1')
                      : c.front || c.back || 'Untitled card';
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedReviewId(c.id);
                        setPracticeAhead(true);
                        resetRevealState();
                      }}
                      className={`px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                        isCurrent
                          ? 'bg-metro-accent-soft/50 text-metro-ink'
                          : 'bg-metro-bg hover:bg-metro-surface text-metro-ink'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {c.imageDataUrl && (
                          <img
                            src={c.imageDataUrl}
                            alt=""
                            className="w-6 h-6 object-cover border border-metro-border rounded-[1px] shrink-0 bg-white"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-metro-ink">{previewText}</div>
                          <div className="text-[10px] font-mono text-metro-muted truncate">
                            {SHORT_TYPE_LABELS[c.type]}
                            {c.dueDate <= now ? ' · Due' : ` · ${c.interval}d`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartEditCard(c);
                          }}
                          title="Edit card"
                          aria-label="Edit card"
                          className="p-1 text-metro-muted hover:text-metro-ink cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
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
                          title={`Jump to page ${pLbl}`}
                          className="w-6 h-6 rounded-full border border-metro-border bg-metro-surface hover:border-metro-accent hover:text-metro-accent flex items-center justify-center text-[10px] font-mono tabular-nums text-metro-muted cursor-pointer"
                        >
                          {pLbl}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CREATE / EDIT FLASHCARD */}
      {activeTab === 'create' && (
        <div
          data-ui-id="panel-flashcards-create"
          className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 bg-metro-bg"
        >
          {/* Hidden local image upload input */}
          <input
            ref={imageUploadRef}
            type="file"
            accept="image/*"
            onChange={handleUploadImageFile}
            className="hidden"
          />

          {/* 4-Card-Type Segmented Selector */}
          <div className="grid grid-cols-4 border border-metro-border bg-metro-surface rounded-[2px] shrink-0">
            {(
              [
                { id: 'qa' as ComposerCardType, label: 'Front/Back' },
                { id: 'cloze' as ComposerCardType, label: 'Cloze' },
                { id: 'image' as ComposerCardType, label: 'Image' },
                { id: 'image-occlusion' as ComposerCardType, label: 'Occlusion' },
              ] as const
            ).map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeDraft({ ...draft, type: item.id })}
                className={`h-7 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                  idx > 0 ? 'border-l border-metro-border' : ''
                } ${
                  draft.type === item.id
                    ? 'bg-metro-ink text-metro-bg'
                    : 'text-metro-muted hover:text-metro-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* MODE A: FRONT / BACK */}
          {draft.type === 'qa' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-metro-ink">Front</label>
                  <span className="text-[10px] text-metro-muted">
                    Select PDF text → Front
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder="Question, term, or prompt..."
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-metro-ink">Back</label>
                  <span className="text-[10px] text-metro-muted">
                    Select PDF text → Back
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={draft.back}
                  onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                  placeholder="Answer, mechanism, or explanation..."
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
              </div>

              {/* Optional Image Attachment on Front or Back */}
              <div className="space-y-1.5 pt-1 border-t border-metro-border">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-metro-muted">
                    Optional Image
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRequestPdfSnip('image')}
                      className="h-6 px-2 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-[10px] font-medium rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <Scissors className="w-3 h-3 text-metro-accent" />
                      <span>Snip PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imageUploadRef.current?.click()}
                      className="h-6 px-2 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-[10px] font-medium rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload</span>
                    </button>
                  </div>
                </div>

                {draft.imageDataUrl && (
                  <div className="border border-metro-border bg-metro-surface p-2 rounded-[2px] space-y-2">
                    <img
                      src={draft.imageDataUrl}
                      alt="Attached flashcard image"
                      className="max-h-32 w-auto mx-auto border border-metro-border bg-white"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft({
                            ...draft,
                            imageSide: draft.imageSide === 'front' ? 'back' : 'front',
                          })
                        }
                        className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink text-[10px] font-medium rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <FlipHorizontal2 className="w-3 h-3 text-metro-accent" />
                        <span>On {draft.imageSide === 'front' ? 'Front' : 'Back'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeDraft({ ...draft, imageDataUrl: undefined })}
                        className="text-[10px] text-metro-danger hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE B: CLOZE */}
          {draft.type === 'cloze' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-metro-ink">
                    Cloze Statement
                  </label>
                  <button
                    type="button"
                    onClick={handleWrapClozeSelection}
                    className="h-6 px-2 border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink text-[10px] font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
                  >
                    Hide Selection
                  </button>
                </div>
                <textarea
                  ref={clozeTextareaRef}
                  rows={4}
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder="Paste or type a sentence, then select a phrase and tap Hide Selection — or tap words below."
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
                {clozeHint && (
                  <p className="text-[10px] text-metro-accent">{clozeHint}</p>
                )}
              </div>

              {/* Interactive Tap-to-Cloze Strip (effortless on desktop & iPad touch) */}
              {clozeTokens.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-medium text-metro-muted">
                    Tap any word to hide or unhide it:
                  </div>
                  <div className="p-2.5 border border-metro-border bg-metro-surface rounded-[2px] text-xs leading-loose flex flex-wrap gap-y-1">
                    {clozeTokens.map((tok, i) => {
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
                          onClick={() => {
                            const updated = toggleTokenClozeAt(draft.front, i);
                            const answers = extractClozeAnswers(updated);
                            onChangeDraft({
                              ...draft,
                              front: updated,
                              back: answers.join(', '),
                            });
                          }}
                          className={`px-1 rounded-[2px] transition-colors cursor-pointer ${
                            tok.isCloze
                              ? 'bg-metro-accent text-metro-accent-ink font-semibold'
                              : 'hover:bg-metro-accent-soft text-metro-ink'
                          }`}
                        >
                          {tok.display}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-metro-muted">
                  Extra Note (shown on reveal)
                </label>
                <input
                  type="text"
                  value={draft.back}
                  onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                  placeholder="Auto-filled from hidden words or add extra context..."
                  className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>
            </div>
          )}

          {/* MODE C: IMAGE CARD */}
          {draft.type === 'image' && (
            <div className="space-y-3">
              {!draft.imageDataUrl ? (
                <div className="border border-dashed border-metro-border bg-metro-surface p-4 rounded-[2px] text-center space-y-2.5">
                  <p className="text-xs text-metro-muted">
                    Snip any figure, equation, or table straight from the PDF.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRequestPdfSnip('image')}
                      className="h-8 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Snip from PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imageUploadRef.current?.click()}
                      className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs font-medium rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border border-metro-border bg-metro-surface p-2 rounded-[2px] space-y-2">
                  <img
                    src={draft.imageDataUrl}
                    alt="Image flashcard preview"
                    className="max-h-44 w-auto mx-auto border border-metro-border bg-white"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeDraft({
                          ...draft,
                          imageSide: draft.imageSide === 'front' ? 'back' : 'front',
                        })
                      }
                      className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink text-[11px] font-medium rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <FlipHorizontal2 className="w-3 h-3 text-metro-accent" />
                      <span>Image on {draft.imageSide === 'front' ? 'Front' : 'Back'}</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRequestPdfSnip('image')}
                        className="text-[11px] text-metro-accent hover:underline cursor-pointer"
                      >
                        Re-snip
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeDraft({ ...draft, imageDataUrl: undefined })}
                        className="text-[11px] text-metro-danger hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-metro-ink">
                  Front Prompt
                </label>
                <input
                  type="text"
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder={
                    draft.imageSide === 'front'
                      ? 'e.g. Identify this structure'
                      : 'e.g. Recall this pathway or diagram'
                  }
                  className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-metro-ink">
                  Back Answer
                </label>
                <textarea
                  rows={3}
                  value={draft.back}
                  onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                  placeholder="Answer, key points, or explanation..."
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
              </div>
            </div>
          )}

          {/* MODE D: IMAGE OCCLUSION */}
          {draft.type === 'image-occlusion' && (
            <div className="space-y-3">
              {!draft.imageDataUrl ? (
                <div className="border border-dashed border-metro-border bg-metro-surface p-4 rounded-[2px] text-center space-y-2.5">
                  <p className="text-xs text-metro-muted">
                    Snip a labeled diagram or table, then drag masks over labels to hide them.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRequestPdfSnip('occlusion')}
                      className="h-8 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Snip Diagram</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imageUploadRef.current?.click()}
                      className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs font-medium rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-metro-muted font-mono tabular-nums">
                      Drag on image · {draft.occlusionRects.length} mask
                      {draft.occlusionRects.length === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInlineOccPeek((v) => !v)}
                        title={inlineOccPeek ? 'Solid masks' : 'Peek underneath'}
                        className="h-6 px-1.5 border border-metro-border bg-metro-surface text-metro-ink rounded-[2px] flex items-center gap-1 text-[10px] cursor-pointer"
                      >
                        {inlineOccPeek ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>Peek</span>
                      </button>
                      <button
                        type="button"
                        disabled={draft.occlusionRects.length === 0}
                        onClick={() =>
                          onChangeDraft({
                            ...draft,
                            occlusionRects: draft.occlusionRects.slice(0, -1),
                          })
                        }
                        title="Undo mask"
                        aria-label="Undo mask"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-ink rounded-[2px] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={draft.occlusionRects.length === 0}
                        onClick={() => onChangeDraft({ ...draft, occlusionRects: [] })}
                        title="Clear masks"
                        aria-label="Clear masks"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-danger rounded-[2px] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Mask Drawing Canvas */}
                  <div className="border border-metro-border bg-metro-surface-alt p-2 flex items-center justify-center rounded-[2px]">
                    <div
                      ref={inlineOccRef}
                      onPointerDown={handleInlineOccDown}
                      onPointerMove={handleInlineOccMove}
                      onPointerUp={handleInlineOccUp}
                      onPointerCancel={handleInlineOccUp}
                      className="relative inline-block border border-metro-ink bg-white select-none cursor-crosshair touch-none leading-none"
                    >
                      <img
                        src={draft.imageDataUrl}
                        alt="Diagram for occlusion masking"
                        draggable={false}
                        className="block max-w-full max-h-56 w-auto h-auto pointer-events-none"
                      />
                      {draft.occlusionRects.map((mask, idx) => (
                        <div
                          key={idx}
                          style={{
                            left: `${mask.x * 100}%`,
                            top: `${mask.y * 100}%`,
                            width: `${mask.w * 100}%`,
                            height: `${mask.h * 100}%`,
                          }}
                          className={`absolute border flex items-center justify-center text-[9px] font-mono font-bold ${
                            inlineOccPeek
                              ? 'bg-metro-accent/25 border-metro-accent text-metro-accent'
                              : 'bg-metro-accent border-white text-white'
                          }`}
                        >
                          <span>#{idx + 1}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeDraft({
                                ...draft,
                                occlusionRects: draft.occlusionRects.filter((_, i) => i !== idx),
                              });
                            }}
                            aria-label={`Remove mask ${idx + 1}`}
                            className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-metro-ink text-metro-bg border border-white rounded-[1px] flex items-center justify-center cursor-pointer hover:bg-metro-danger"
                          >
                            <X className="w-2 h-2" />
                          </button>
                        </div>
                      ))}
                      {inlineOccDrag && (
                        <div
                          style={{
                            left: `${inlineOccDrag.x * 100}%`,
                            top: `${inlineOccDrag.y * 100}%`,
                            width: `${inlineOccDrag.w * 100}%`,
                            height: `${inlineOccDrag.h * 100}%`,
                          }}
                          className="absolute bg-metro-accent/45 border-2 border-dashed border-metro-accent pointer-events-none"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-metro-ink">Card Title</label>
                <input
                  type="text"
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder="e.g. Recall the masked anatomical labels"
                  className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-metro-muted">
                  Back Notes (optional)
                </label>
                <input
                  type="text"
                  value={draft.back}
                  onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                  placeholder="Optional answer key or study note..."
                  className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
              </div>
            </div>
          )}

          {/* Save / Clear Footer */}
          <div className="pt-2 border-t border-metro-border flex items-center justify-between gap-2 mt-auto">
            <span className="text-[11px] font-mono tabular-nums text-metro-muted">
              p. {getStudyPageInfo(doc, draft.page || currentPage).label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onResetDraft(draft.type)}
                className="h-8 px-2.5 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink text-xs rounded-[2px] cursor-pointer"
              >
                {draft.editingCardId ? 'Cancel' : 'Clear'}
              </button>
              <button
                type="button"
                disabled={!canSaveDraft}
                onClick={() => onSaveDraft(draft)}
                className="h-8 px-3.5 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{draft.editingCardId ? 'Update Card' : 'Save Card'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
