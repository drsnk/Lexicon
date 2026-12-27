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
  Plus,
  LayoutGrid,
  TextCursorInput,
  Image as ImageIcon,
  ScanEye,
  Minus,
  Maximize2,
  ChevronsUp,
  EyeOff as HideIcon,
  Focus,
  Tag,
  ChevronRight,
} from 'lucide-react';
import { CardsModeSwitch } from '../features/study/CardsModeSwitch';
import {
  buildScopedTagStats,
  cardMatchesSelectedTags,
  isTagSelected,
  toggleTagSelection,
  UNTAGGED_FILTER,
  type TagMatchMode,
} from '../features/study/studyFilters';
import { loadCardStatusStore } from '../features/study/cardStatus';
import {
  DEFAULT_SHORTCUTS,
  formatIntervalLabel,
  getStudyPageInfo,
  toggleCustomTag,
  type CitationRef,
  type FlashcardRecord,
  type FlashcardType,
  type FocusPinRecord,
  type HighlightRecord,
  type KeyboardShortcutsConfig,
  type LexiconDocument,
  type NormalizedRect,
  type SrsRating,
} from '../db/schema';
import {
  extractClozeAnswers,
  getCardTargetIndices,
  getOcclusionBuckets,
  normalizeOcclusionGroups,
  OCCLUSION_MODE_OPTIONS,
  tokenizeForTapCloze,
  toggleTokenClozeAt,
  wrapSelectionAsCloze,
  type ComposerCardType,
  type FlashcardDraft,
} from '../utils/flashcardUtils';
import { ClozeText, OcclusionImage } from './OcclusionImage';
import { TagEditor } from './TagEditor';
import { CardImageSlot } from './CardImageSlot';
import { DeckInput, DeckTreePicker } from './DeckPicker';
import { cardMatchesDeckFilter, getDeckLeafName } from '../utils/deckUtils';
import { formatShortcutBinding, matchesShortcut } from '../utils/shortcuts';
import {
  extractImageFileFromDataTransfer,
  readImageFileAsDataUrl,
} from '../utils/imageInput';

export type FlashcardPanelTab = 'review' | 'create';
type CardFilterType = 'all' | 'qa' | 'cloze' | 'image-occlusion';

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
  onOpenStudyMode?: () => void;
  onIsolateOcclusionCard?: (cardId: string) => void;
  onSplitOcclusionCard?: (cardId: string) => void;
  onToggleCardTag?: (cardId: string, tag: string) => void;
  workspaceTags?: string[];
  shortcutsPaused?: boolean;
  shortcuts?: KeyboardShortcutsConfig;
  savedDecks?: string[];
  allCards?: FlashcardRecord[];
  selectedDeck?: string;
  onSelectDeck?: (path: string) => void;
  onCreateDeck?: (path: string) => void;
  onRenameDeck?: (oldPath: string, newPath: string) => void;
  onDeleteDeck?: (path: string) => void;
}

const CARD_TYPE_LABELS: Record<FlashcardType, string> = {
  qa: 'Card',
  cloze: 'Cloze',
  image: 'Card',
  'image-occlusion': 'Occlusion',
  table: 'Table',
};

const CardTypeIcon: React.FC<{ type: FlashcardType; className?: string }> = ({
  type,
  className = 'w-3 h-3',
}) => {
  if (type === 'cloze') return <TextCursorInput className={className} />;
  if (type === 'image') return <ImageIcon className={className} />;
  if (type === 'image-occlusion') return <ScanEye className={className} />;
  return <FlipHorizontal2 className={className} />;
};

const LeftSidebarInner: React.FC<LeftSidebarProps> = ({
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
  onOpenStudyMode,
  onIsolateOcclusionCard,
  onSplitOcclusionCard,
  onToggleCardTag,
  workspaceTags = [],
  shortcutsPaused = false,
  shortcuts,
  savedDecks = [],
  allCards,
  selectedDeck = 'all',
  onSelectDeck,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
}) => {
  // Review state
  const [typeFilter, setTypeFilter] = useState<CardFilterType>('all');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());
  const [tagMatchMode, setTagMatchMode] = useState<TagMatchMode>('any');
  const [tagFilterOpen, setTagFilterOpen] = useState(false);
  const [deckSearch, setDeckSearch] = useState('');
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [cardRevealed, setCardRevealed] = useState(false);
  const [revealedMasks, setRevealedMasks] = useState<Set<number>>(new Set());
  const [revealedClozes, setRevealedClozes] = useState<Set<number>>(new Set());

  // Create state
  const clozeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const backTextareaRef = useRef<HTMLTextAreaElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const inlineOccRef = useRef<HTMLDivElement>(null);
  const inlineOccStartRef = useRef<{ x: number; y: number } | null>(null);
  const [inlineOccDrag, setInlineOccDrag] = useState<NormalizedRect | null>(null);
  const [inlineOccPeek, setInlineOccPeek] = useState(false);
  const [selectedInlineMaskIdx, setSelectedInlineMaskIdx] = useState<number | null>(null);
  const [peekOtherMasks, setPeekOtherMasks] = useState(false);
  const [clozeHint, setClozeHint] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const now = useMemo(() => Date.now(), [flashcards]);

  const availableTags = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    for (const c of flashcards) {
      for (const t of c.tags ?? []) add(t);
    }
    for (const t of workspaceTags) add(t);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [flashcards, workspaceTags]);

  const selectedDeckSet = useMemo(
    () => (selectedDeck && selectedDeck !== 'all' ? new Set([selectedDeck]) : new Set<string>()),
    [selectedDeck]
  );

  const sidebarTagData = useMemo(
    () =>
      buildScopedTagStats(
        flashcards,
        workspaceTags,
        new Set(),
        selectedDeckSet,
        loadCardStatusStore(),
        true,
        now
      ),
    [flashcards, workspaceTags, selectedDeckSet, now]
  );

  const activeTagFilterLabel = useMemo(() => {
    if (selectedTags.size === 0) return 'All Tags';
    if (selectedTags.size === 1) {
      const only = Array.from(selectedTags)[0];
      return only === UNTAGGED_FILTER ? 'Untagged' : `#${only}`;
    }
    return `${selectedTags.size} tags (${tagMatchMode.toUpperCase()})`;
  }, [selectedTags, tagMatchMode]);

  const filteredCards = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return flashcards.filter((c) => {
      if (!cardMatchesDeckFilter(c, selectedDeck)) return false;
      if (typeFilter !== 'all') {
        if (typeFilter === 'qa') {
          if (c.type !== 'qa' && c.type !== 'image' && c.type !== 'table') return false;
        } else if (c.type !== typeFilter) {
          return false;
        }
      }
      if (!cardMatchesSelectedTags(c, selectedTags, tagMatchMode)) return false;
      if (q) {
        const tagsStr = (c.tags ?? []).join(' ');
        const hay = `${c.front} ${c.back} ${c.sourceQuote} ${tagsStr} ${c.deck ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [flashcards, selectedDeck, typeFilter, selectedTags, tagMatchMode, deckSearch]);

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
    setPeekOtherMasks(false);
  };

  useEffect(() => {
    resetRevealState();
  }, [activeCard?.id]);

  const sc = shortcuts ?? DEFAULT_SHORTCUTS;

  // Keyboard shortcuts during Review (configurable reveal + 4 rating keys)
  useEffect(() => {
    if (shortcutsPaused || activeTab !== 'review' || !activeCard) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!cardRevealed && matchesShortcut(e, sc.revealCard)) {
        e.preventDefault();
        setCardRevealed(true);
      } else if (cardRevealed) {
        let rating: SrsRating | null = null;
        if (matchesShortcut(e, sc.rateAgain)) rating = 0;
        else if (matchesShortcut(e, sc.rateHard)) rating = 1;
        else if (matchesShortcut(e, sc.rateGood)) rating = 2;
        else if (matchesShortcut(e, sc.rateEasy)) rating = 3;
        if (rating !== null) {
          e.preventDefault();
          onRateFlashcard(activeCard.id, rating);
          setSelectedReviewId(null);
          resetRevealState();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [shortcutsPaused, activeTab, activeCard, cardRevealed, onRateFlashcard, sc]);

  const totalSelections = highlights.length + focusPins.length;

  const renderClozeProse = (front: string, revealedAll: boolean) => (
    <ClozeText
      front={front}
      revealedAll={revealedAll}
      revealedClozes={revealedClozes}
      onToggleCloze={(blankIdx) =>
        setRevealedClozes((prev) => {
          const next = new Set(prev);
          if (next.has(blankIdx)) next.delete(blankIdx);
          else next.add(blankIdx);
          return next;
        })
      }
    />
  );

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
    if (rect && rect.w > 0.012 && rect.h > 0.012) {
      const nextIdx = draft.occlusionRects.length;
      setSelectedInlineMaskIdx(nextIdx);
      onChangeDraft({
        ...draft,
        occlusionRects: [...draft.occlusionRects, rect],
        occlusionLabels: [...(draft.occlusionLabels ?? []), ''],
        occlusionGroups: [
          ...normalizeOcclusionGroups(draft.occlusionRects.length, draft.occlusionGroups),
          Math.max(0, ...(draft.occlusionGroups ?? [])) + 1,
        ],
      });
    }
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await readImageFileAsDataUrl(file);
      onChangeDraft({
        ...draft,
        imageDataUrl: url,
        page: draft.page || currentPage,
      });
    } catch {
      // ignore invalid image
    }
  };

  const handleComposerPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const imgFile = extractImageFileFromDataTransfer(e.clipboardData);
    if (!imgFile) return;
    e.preventDefault();
    try {
      const url = await readImageFileAsDataUrl(imgFile);
      const pastingIntoBack =
        (draft.type === 'qa' || draft.type === 'image') &&
        backTextareaRef.current !== null &&
        document.activeElement === backTextareaRef.current;

      if (pastingIntoBack) {
        onChangeDraft({
          ...draft,
          type: 'qa',
          backImageDataUrl: url,
          page: draft.page || currentPage,
        });
        setPasteNotice('Image pasted to Back');
      } else {
        onChangeDraft({
          ...draft,
          type: draft.type === 'image' ? 'qa' : draft.type,
          imageDataUrl: url,
          imageSide: draft.type === 'qa' || draft.type === 'image' ? 'front' : draft.imageSide,
          page: draft.page || currentPage,
        });
        setPasteNotice(
          draft.type === 'qa' || draft.type === 'image'
            ? 'Image pasted to Front'
            : 'Image pasted'
        );
      }
      window.setTimeout(() => setPasteNotice(null), 1800);
    } catch {
      // ignore invalid clipboard image
    }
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
    if (draft.type === 'qa' || draft.type === 'image') {
      return Boolean(
        (draft.front.trim() || draft.imageDataUrl) &&
          (draft.back.trim() || draft.backImageDataUrl)
      );
    }
    if (draft.type === 'cloze') {
      return Boolean(draft.front.trim() && extractClozeAnswers(draft.front).length > 0);
    }
    if (draft.type === 'image-occlusion') {
      return Boolean(draft.imageDataUrl && draft.occlusionRects.length > 0);
    }
    return false;
  }, [doc, draft]);

  const handleExportApkg = async () => {
    if (flashcards.length === 0) return;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const deckTitle = doc ? `Lexicon - ${doc.title}` : 'Lexicon Deck';
    const mediaMap: Record<string, string> = {};
    let mediaIndex = 0;

    const addMediaDataUrl = (dataUrl?: string): string => {
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return '';
      const header = dataUrl.slice(5, commaIdx);
      const base64 = dataUrl.slice(commaIdx + 1);
      if (!base64) return '';
      const ext = header.includes('jpeg') || header.includes('jpg')
        ? 'jpg'
        : header.includes('webp')
        ? 'webp'
        : 'png';
      const fileName = `lexicon-card-${mediaIndex}.${ext}`;
      zip.file(String(mediaIndex), base64, { base64: true });
      mediaMap[String(mediaIndex)] = fileName;
      mediaIndex += 1;
      return `<br><img src="${fileName}" />`;
    };

    const ankiLines = flashcards.map((c) => {
      const primaryMedia = addMediaDataUrl(c.imageDataUrl);
      const backExtraMedia = addMediaDataUrl(c.backImageDataUrl);
      const pLabel = getStudyPageInfo(doc, c.page).label;
      const frontText = c.front.replace(/\t|\n/g, ' ');
      const backText = c.back.replace(/\t|\n/g, ' ');
      const frontOut =
        c.imageSide === 'back' ? frontText : `${frontText}${primaryMedia}`;
      const backOut =
        c.imageSide === 'back'
          ? `${backText}${primaryMedia}${backExtraMedia}`
          : `${backText}${backExtraMedia}`;
      const tagCol = [
        ...(c.tags ?? []).map((t) => t.replace(/\s+/g, '_')),
        ...(c.deck ? [`deck::${c.deck.replace(/\s+/g, '_')}`] : []),
      ].join(' ');
      return `${frontOut}\t${backOut} [p. ${pLabel}]\t${tagCol}`;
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
            deck: c.deck || undefined,
            front: c.front,
            back: c.back,
            page: c.page,
            imageSide: c.imageSide ?? 'front',
            hasBackImage: Boolean(c.backImageDataUrl),
            tags: c.tags ?? [],
            sourceQuote: c.sourceQuote,
            occlusionRects: c.occlusionRects ?? [],
            occlusionMode: c.occlusionMode,
            occlusionTargetIndex: c.occlusionTargetIndex,
            occlusionLabels: c.occlusionLabels,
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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderCardImage = (
    card: FlashcardRecord,
    url: string,
    isOcclusion: boolean
  ) => (
    <OcclusionImage
      card={card}
      url={url}
      isOcclusion={isOcclusion}
      cardRevealed={cardRevealed}
      revealedMasks={revealedMasks}
      peekOtherMasks={peekOtherMasks}
      onToggleMask={(idx) =>
        setRevealedMasks((prev) => {
          const next = new Set(prev);
          if (next.has(idx)) next.delete(idx);
          else next.add(idx);
          return next;
        })
      }
    />
  );

  return (
    <aside
      data-ui-id="pane-left-nav"
      style={{ width: `${width}px` }}
      className="h-full shrink-0 bg-metro-surface flex flex-col overflow-hidden select-none"
    >
      {/* Minimal Flashcards Header */}
      <div className="h-10 px-2.5 shrink-0 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0" title={`Flashcards: ${allDueCount} due, ${flashcards.length} total`}>
          <Layers className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="text-[11px] font-mono tabular-nums text-metro-ink font-semibold">
            {allDueCount}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-metro-muted">
            / {flashcards.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenStudyMode && (
            <button
              type="button"
              data-ui-id="btn-sidebar-study-mode"
              onClick={onOpenStudyMode}
              title="Expand Study to full screen (mix decks, shuffle, page cram)"
              aria-label="Expand Study to full screen"
              className="h-7 w-7 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-accent hover:bg-metro-surface-alt flex items-center justify-center rounded-[2px] shrink-0 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            data-ui-id="btn-export-apkg"
            disabled={flashcards.length === 0}
            onClick={handleExportApkg}
            title="Export deck (.apkg)"
            aria-label="Export deck as Anki .apkg"
            className="h-7 w-7 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt flex items-center justify-center rounded-[2px] shrink-0 cursor-pointer disabled:opacity-35"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Unified Study | Create Switch */}
      <div className="px-2.5 py-2 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <CardsModeSwitch
          activeTab={activeTab}
          dueCount={allDueCount}
          isEditing={Boolean(draft.editingCardId)}
          onChangeTab={onChangeTab}
        />

        {deckNotice && (
          <div className="px-2 py-1 border border-metro-accent bg-metro-accent-soft text-[11px] text-metro-ink rounded-[2px]">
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
          {/* Deck & Subdeck Collapsible Tree Picker */}
          {onSelectDeck && (flashcards.length > 0 || savedDecks.length > 0) && (
            <DeckTreePicker
              cards={flashcards}
              savedDecks={savedDecks}
              selectedDeck={selectedDeck}
              onSelectDeck={(deckPath) => {
                onSelectDeck(deckPath);
                setSelectedReviewId(null);
              }}
              onCreateDeck={onCreateDeck}
              onRenameDeck={onRenameDeck}
              onDeleteDeck={onDeleteDeck}
            />
          )}

          {/* Icon-Only Card Type Filter Bar */}
          {flashcards.length > 0 && (
            <div className="grid grid-cols-4 border border-metro-border bg-metro-surface rounded-[2px] shrink-0 overflow-hidden">
              {(
                [
                  { id: 'all' as CardFilterType, label: 'All cards', icon: LayoutGrid },
                  { id: 'qa' as CardFilterType, label: 'Card (Front/Back & Images)', icon: FlipHorizontal2 },
                  { id: 'cloze' as CardFilterType, label: 'Cloze', icon: TextCursorInput },
                  { id: 'image-occlusion' as CardFilterType, label: 'Occlusion', icon: ScanEye },
                ] as const
              ).map((item, idx) => {
                const Icon = item.icon;
                const active = typeFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTypeFilter(item.id);
                      setSelectedReviewId(null);
                    }}
                    title={item.label}
                    aria-label={item.label}
                    aria-pressed={active}
                    className={`h-7 flex items-center justify-center cursor-pointer ${
                      idx > 0 ? 'border-l border-metro-border' : ''
                    } ${
                      active
                        ? 'bg-metro-ink text-metro-bg'
                        : 'text-metro-muted hover:text-metro-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Tag Filter Bar (always shown when flashcards exist) */}
          {flashcards.length > 0 && (
            <div className="border border-metro-border bg-metro-surface rounded-[2px] shrink-0 overflow-hidden">
              <button
                type="button"
                data-ui-id="sidebar-tag-filter-toggle"
                onClick={() => setTagFilterOpen((v) => !v)}
                aria-expanded={tagFilterOpen}
                className="w-full h-7 px-2 flex items-center justify-between gap-2 text-xs hover:bg-metro-surface-alt cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                  <span className="font-medium text-metro-ink truncate">
                    {activeTagFilterLabel}
                  </span>
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-metro-muted transition-transform shrink-0 ${
                    tagFilterOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {tagFilterOpen && (
                <div className="border-t border-metro-border bg-metro-bg p-1.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTags(new Set());
                          setSelectedReviewId(null);
                        }}
                        aria-pressed={selectedTags.size === 0}
                        className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border cursor-pointer ${
                          selectedTags.size === 0
                            ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                            : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTags((prev) => toggleTagSelection(prev, UNTAGGED_FILTER));
                          setSelectedReviewId(null);
                        }}
                        aria-pressed={isTagSelected(UNTAGGED_FILTER, selectedTags)}
                        className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border flex items-center gap-1 cursor-pointer ${
                          isTagSelected(UNTAGGED_FILTER, selectedTags)
                            ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                            : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink hover:border-metro-accent'
                        }`}
                      >
                        <span>Untagged</span>
                        <span className="tabular-nums opacity-75">
                          {sidebarTagData.untagged.total}
                        </span>
                      </button>
                    </div>

                    <div className="inline-flex border border-metro-border rounded-[2px] overflow-hidden bg-metro-surface shrink-0">
                      {(['any', 'all'] as const).map((mode, idx) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setTagMatchMode(mode);
                            setSelectedReviewId(null);
                          }}
                          aria-pressed={tagMatchMode === mode}
                          title={
                            mode === 'any'
                              ? 'Match ANY selected tag (OR)'
                              : 'Match ALL selected tags (AND)'
                          }
                          className={`h-4 px-1.5 text-[9px] font-mono uppercase cursor-pointer ${
                            idx > 0 ? 'border-l border-metro-border' : ''
                          } ${
                            tagMatchMode === mode
                              ? 'bg-metro-ink text-metro-bg font-semibold'
                              : 'text-metro-muted hover:text-metro-ink'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  {sidebarTagData.tags.length > 0 ? (
                    <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-metro-border/60">
                      {sidebarTagData.tags.map((t) => {
                        const active = isTagSelected(t.tag, selectedTags);
                        return (
                          <button
                            key={t.key}
                            type="button"
                            onClick={() => {
                              setSelectedTags((prev) => toggleTagSelection(prev, t.tag));
                              setSelectedReviewId(null);
                            }}
                            aria-pressed={active}
                            className={`h-5 px-1.5 text-[10px] font-mono rounded-[2px] border flex items-center gap-1 cursor-pointer ${
                              active
                                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                                : t.total === 0
                                ? 'bg-metro-surface/60 text-metro-muted/60 border-metro-border/70 hover:text-metro-ink'
                                : 'bg-metro-surface text-metro-ink border-metro-border hover:border-metro-accent'
                            }`}
                          >
                            <span>#{t.tag}</span>
                            <span className="tabular-nums opacity-75">{t.total}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[10px] text-metro-muted pt-1 border-t border-metro-border/60">
                      No tags yet. Add tags on cards to filter here.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Active Review Stage */}
          <div data-ui-id="srs-card-viewer" className="space-y-3">
            {flashcards.length === 0 ? (
              <div className="border border-dashed border-metro-border bg-metro-surface py-8 px-4 rounded-[2px] flex flex-col items-center gap-3 text-metro-muted">
                <Layers className="w-6 h-6 opacity-40" />
                <button
                  type="button"
                  onClick={() => onChangeTab('create')}
                  title="Create flashcard"
                  aria-label="Create flashcard"
                  className="h-8 w-8 border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            ) : !activeCard ? (
              <div className="border border-metro-border bg-metro-surface py-7 px-4 rounded-[2px] flex flex-col items-center gap-2.5 text-metro-muted">
                <Check className="w-5 h-5 text-metro-success" />
                <span className="text-[11px] font-mono tabular-nums">
                  {filteredCards.length}
                </span>
                {filteredCards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPracticeAhead(true)}
                    title="Practice ahead"
                    aria-label="Practice ahead"
                    className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="border border-metro-border bg-metro-surface rounded-[2px] overflow-hidden">
                  {/* Card Meta Row */}
                  <div className="px-2.5 py-1.5 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-metro-muted">
                    <span className="flex items-center gap-1.5 truncate" title={CARD_TYPE_LABELS[activeCard.type]}>
                      <CardTypeIcon type={activeCard.type} className="w-3 h-3 text-metro-accent shrink-0" />
                      {activeCard.type === 'image-occlusion' &&
                        (activeCard.occlusionRects?.length ?? 0) > 0 &&
                        (() => {
                          const targets = getCardTargetIndices(activeCard);
                          const total = activeCard.occlusionRects!.length;
                          if (targets.length === 1 && total > 1) return `${targets[0] + 1}/${total}`;
                          if (targets.length > 1 && targets.length < total) return `${targets.length}/${total}`;
                          return total > 1 ? `×${total}` : null;
                        })()}
                      <span>{activeCard.easeFactor.toFixed(2)}</span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {activeCard.type === 'image-occlusion' &&
                        (activeCard.occlusionRects?.length ?? 0) > 1 &&
                        activeCard.occlusionMode === 'hide-all-guess-one' &&
                        getCardTargetIndices(activeCard).length > 0 &&
                        getCardTargetIndices(activeCard).length < activeCard.occlusionRects!.length &&
                        onIsolateOcclusionCard && (
                          <button
                            type="button"
                            onClick={() => onIsolateOcclusionCard(activeCard.id)}
                            title="Isolate target mask (remove sibling covers)"
                            aria-label="Isolate target mask"
                            className="text-metro-muted hover:text-metro-accent cursor-pointer p-1"
                          >
                            <Focus className="w-3 h-3" />
                          </button>
                        )}
                      {activeCard.type === 'image-occlusion' &&
                        (activeCard.occlusionRects?.length ?? 0) > 1 &&
                        activeCard.occlusionMode === 'all-at-once' &&
                        onSplitOcclusionCard && (
                          <button
                            type="button"
                            onClick={() => {
                              onSplitOcclusionCard(activeCard.id);
                              setSelectedReviewId(null);
                              resetRevealState();
                            }}
                            title="Split into individual cards"
                            aria-label="Split occlusion card"
                            className="text-metro-muted hover:text-metro-accent cursor-pointer p-1"
                          >
                            <Scissors className="w-3 h-3" />
                          </button>
                        )}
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
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCardRevealed(true)}
                          title={`Show answer (${formatShortcutBinding(sc.revealCard)})`}
                          aria-label="Show answer"
                          className="flex-1 h-8 border border-metro-ink bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {activeCard.type === 'image-occlusion' &&
                          activeCard.occlusionMode === 'hide-all-guess-one' &&
                          getCardTargetIndices(activeCard).length > 0 &&
                          (activeCard.occlusionRects?.length ?? 0) > getCardTargetIndices(activeCard).length && (
                            <button
                              type="button"
                              onClick={() => setPeekOtherMasks((v) => !v)}
                              title={peekOtherMasks ? 'Hide other masks' : 'Peek other masks'}
                              aria-label={peekOtherMasks ? 'Hide other masks' : 'Peek other masks'}
                              className={`h-8 w-8 border rounded-[2px] flex items-center justify-center cursor-pointer shrink-0 ${
                                peekOtherMasks
                                  ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                                  : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                              }`}
                            >
                              {peekOtherMasks ? (
                                <HideIcon className="w-3.5 h-3.5" />
                              ) : (
                                <Layers className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                      </div>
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

                    {onToggleCardTag && (
                      <div className="pt-2 border-t border-metro-border">
                        <TagEditor
                          tags={activeCard.tags ?? []}
                          availableTags={availableTags}
                          onToggleTag={(tag) => onToggleCardTag(activeCard.id, tag)}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* SM-2 Rating Controls (Icon + Interval + Keycap tooltip) */}
                <div data-ui-id="srs-rating-buttons" className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { rating: 0 as SrsRating, label: `Again (${formatShortcutBinding(sc.rateAgain)})`, icon: RotateCcw, tone: 'text-metro-danger' },
                      { rating: 1 as SrsRating, label: `Hard (${formatShortcutBinding(sc.rateHard)})`, icon: Minus, tone: 'text-metro-warn' },
                      { rating: 2 as SrsRating, label: `Good (${formatShortcutBinding(sc.rateGood)})`, icon: Check, tone: 'text-metro-accent' },
                      { rating: 3 as SrsRating, label: `Easy (${formatShortcutBinding(sc.rateEasy)})`, icon: ChevronsUp, tone: 'text-metro-success' },
                    ] as const
                  ).map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.rating}
                        type="button"
                        disabled={!cardRevealed}
                        title={btn.label}
                        aria-label={btn.label}
                        onClick={() => {
                          onRateFlashcard(activeCard.id, btn.rating);
                          setSelectedReviewId(null);
                          resetRevealState();
                        }}
                        className="py-1.5 px-1 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt rounded-[2px] flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35"
                      >
                        <Icon className={`w-3.5 h-3.5 ${btn.tone}`} />
                        <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                          {formatIntervalLabel(activeCard, btn.rating)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Deck Browser List */}
          {flashcards.length > 0 && (
            <div className="border-t border-metro-border pt-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono tabular-nums text-metro-muted">
                  {filteredCards.length}
                </span>
                {aiEnabled && totalSelections > 0 && (
                  <button
                    type="button"
                    disabled={generatingDeck}
                    onClick={onGenerateAiCloze}
                    title="Generate AI cloze cards from marks"
                    aria-label="Generate AI cloze cards from marks"
                    className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-accent hover:border-metro-accent rounded-[2px] cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className={`w-3 h-3 ${generatingDeck ? 'animate-pulse' : ''}`} />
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
                    placeholder="Search..."
                    aria-label="Search flashcards"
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
                      : c.front || c.back || 'Untitled';
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedReviewId(c.id);
                        setPracticeAhead(true);
                        resetRevealState();
                      }}
                      className={`px-2 py-1.5 flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                        isCurrent
                          ? 'bg-metro-accent-soft/50 text-metro-ink'
                          : 'bg-metro-bg hover:bg-metro-surface text-metro-ink'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {c.imageDataUrl || c.backImageDataUrl ? (
                          <img
                            src={c.imageDataUrl || c.backImageDataUrl}
                            alt=""
                            className="w-6 h-6 object-cover border border-metro-border rounded-[1px] shrink-0 bg-white"
                          />
                        ) : (
                          <CardTypeIcon type={c.type} className="w-3 h-3 text-metro-muted shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-metro-ink">{previewText}</div>
                          <div className="text-[10px] font-mono tabular-nums text-metro-muted flex items-center gap-1.5 min-w-0">
                            {c.dueDate <= now ? (
                              <span
                                className="inline-block w-1.5 h-1.5 rounded-full bg-metro-accent shrink-0"
                                title="Due"
                              />
                            ) : (
                              <span className="shrink-0">{c.interval}d</span>
                            )}
                            {c.deck && (
                              <span className="truncate text-[9.5px] opacity-75" title={c.deck}>
                                {getDeckLeafName(c.deck)}
                              </span>
                            )}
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
          onPaste={handleComposerPaste}
          className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 bg-metro-bg"
        >
          {/* Hidden local image upload input (used by Occlusion replace) */}
          <input
            ref={imageUploadRef}
            type="file"
            accept="image/*"
            onChange={handleUploadImageFile}
            className="hidden"
          />

          {pasteNotice && (
            <div className="px-2.5 py-1 border border-metro-accent bg-metro-accent-soft text-[11px] font-mono text-metro-accent rounded-[2px] flex items-center gap-1.5 shrink-0">
              <Check className="w-3 h-3 shrink-0" />
              <span>{pasteNotice}</span>
            </div>
          )}

          {/* 3-Card-Type Icon-Only Segmented Selector (Unified Card + Cloze + Occlusion) */}
          <div className="grid grid-cols-3 border border-metro-border bg-metro-surface rounded-[2px] shrink-0 overflow-hidden">
            {(
              [
                { id: 'qa' as ComposerCardType, label: 'Card (Front/Back & Images)', icon: FlipHorizontal2 },
                { id: 'cloze' as ComposerCardType, label: 'Cloze', icon: TextCursorInput },
                { id: 'image-occlusion' as ComposerCardType, label: 'Occlusion', icon: ScanEye },
              ] as const
            ).map((item, idx) => {
              const Icon = item.icon;
              const active =
                item.id === 'qa'
                  ? draft.type === 'qa' || draft.type === 'image'
                  : draft.type === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeDraft({ ...draft, type: item.id })}
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={active}
                  className={`h-7 flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                    idx > 0 ? 'border-l border-metro-border' : ''
                  } ${
                    active
                      ? 'bg-metro-ink text-metro-bg'
                      : 'text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.id === 'qa' ? 'Card' : item.label}</span>
                </button>
              );
            })}
          </div>

          {/* MODE A: UNIFIED CARD (FRONT / BACK WITH OPTIONAL IMAGES ON BOTH SIDES) */}
          {(draft.type === 'qa' || draft.type === 'image') && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <textarea
                  rows={3}
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder="Front (Ctrl/Cmd+V to paste image)"
                  aria-label="Front"
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
                <CardImageSlot
                  imageDataUrl={draft.imageDataUrl}
                  onChangeImage={(url) =>
                    onChangeDraft({
                      ...draft,
                      imageDataUrl: url,
                      imageSide: 'front',
                      page: draft.page || currentPage,
                    })
                  }
                  onRequestSnip={() => onRequestPdfSnip('image')}
                  label="Front image"
                  compact
                  previewMaxHeightClass="max-h-28"
                />
              </div>

              <div className="space-y-1">
                <textarea
                  ref={backTextareaRef}
                  rows={3}
                  value={draft.back}
                  onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                  placeholder="Back (Ctrl/Cmd+V to paste image)"
                  aria-label="Back"
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
                <CardImageSlot
                  imageDataUrl={draft.backImageDataUrl}
                  onChangeImage={(url) =>
                    onChangeDraft({
                      ...draft,
                      backImageDataUrl: url,
                      page: draft.page || currentPage,
                    })
                  }
                  label="Back image"
                  compact
                  previewMaxHeightClass="max-h-28"
                />
              </div>
            </div>
          )}

          {/* MODE B: CLOZE */}
          {draft.type === 'cloze' && (
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleWrapClozeSelection}
                    title="Hide selected phrase as cloze"
                    aria-label="Hide selected phrase as cloze"
                    className="h-6 px-2 border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink text-[10px] font-mono font-bold rounded-[2px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>[…]</span>
                  </button>
                </div>
                <textarea
                  ref={clozeTextareaRef}
                  rows={4}
                  value={draft.front}
                  onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                  placeholder="Cloze..."
                  aria-label="Cloze statement"
                  className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] resize-y focus:outline-none focus:border-metro-accent"
                />
                {clozeHint && (
                  <p className="text-[10px] text-metro-accent">{clozeHint}</p>
                )}
              </div>

              {clozeTokens.length > 0 && (
                <div className="p-2 border border-metro-border bg-metro-surface rounded-[2px] text-xs leading-loose flex flex-wrap gap-y-1">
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
              )}

              <input
                type="text"
                value={draft.back}
                onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                placeholder="Note..."
                aria-label="Extra note"
                className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />

              <CardImageSlot
                imageDataUrl={draft.imageDataUrl}
                onChangeImage={(url) =>
                  onChangeDraft({
                    ...draft,
                    imageDataUrl: url,
                    page: draft.page || currentPage,
                  })
                }
                onRequestSnip={() => onRequestPdfSnip('image')}
                imageSide={draft.imageSide}
                onToggleSide={() =>
                  onChangeDraft({
                    ...draft,
                    imageSide: draft.imageSide === 'front' ? 'back' : 'front',
                  })
                }
                label="Optional image"
                compact
                previewMaxHeightClass="max-h-28"
              />
            </div>
          )}

          {/* MODE D: IMAGE OCCLUSION */}
          {draft.type === 'image-occlusion' && (
            <div className="space-y-2.5">
              {!draft.imageDataUrl ? (
                <CardImageSlot
                  imageDataUrl={undefined}
                  onChangeImage={(url) =>
                    onChangeDraft({
                      ...draft,
                      imageDataUrl: url,
                      page: draft.page || currentPage,
                    })
                  }
                  onRequestSnip={() => onRequestPdfSnip('occlusion')}
                  label="Occlusion diagram"
                  dropzone
                />
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden">
                    {OCCLUSION_MODE_OPTIONS.map((opt) => {
                      const active = draft.occlusionMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeDraft({ ...draft, occlusionMode: opt.id })}
                          title={opt.hint}
                          className={`h-7 text-[10.5px] font-medium border-r border-metro-border last:border-r-0 cursor-pointer ${
                            active
                              ? 'bg-metro-accent text-metro-accent-ink font-semibold'
                              : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface'
                          }`}
                        >
                          {opt.short}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-metro-muted font-mono tabular-nums">
                      #{draft.occlusionRects.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInlineOccPeek((v) => !v)}
                        title={inlineOccPeek ? 'Solid masks' : 'Peek underneath'}
                        aria-label={inlineOccPeek ? 'Solid masks' : 'Peek underneath'}
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        {inlineOccPeek ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        disabled={draft.occlusionRects.length === 0}
                        onClick={() => {
                          const nextLen = draft.occlusionRects.length - 1;
                          setSelectedInlineMaskIdx((sel) =>
                            sel !== null && sel >= nextLen ? null : sel
                          );
                          onChangeDraft({
                            ...draft,
                            occlusionRects: draft.occlusionRects.slice(0, -1),
                            occlusionLabels: (draft.occlusionLabels ?? []).slice(0, nextLen),
                            occlusionGroups: (draft.occlusionGroups ?? []).slice(0, nextLen),
                          });
                        }}
                        title="Undo mask"
                        aria-label="Undo mask"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-ink rounded-[2px] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={draft.occlusionRects.length === 0}
                        onClick={() => {
                          setSelectedInlineMaskIdx(null);
                          onChangeDraft({
                            ...draft,
                            occlusionRects: [],
                            occlusionLabels: [],
                            occlusionGroups: [],
                            occlusionTargetIndices: [],
                            occlusionTargetIndex: undefined,
                          });
                        }}
                        title="Clear masks"
                        aria-label="Clear masks"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-danger rounded-[2px] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <span className="w-px h-4 bg-metro-border mx-0.5" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => onRequestPdfSnip('occlusion')}
                        title="Replace with PDF snip"
                        aria-label="Replace diagram with PDF snip"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-accent hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        <Scissors className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        title="Replace diagram image"
                        aria-label="Replace diagram image"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-ink hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInlineMaskIdx(null);
                          onChangeDraft({
                            ...draft,
                            imageDataUrl: undefined,
                            occlusionRects: [],
                            occlusionLabels: [],
                            occlusionGroups: [],
                            occlusionTargetIndices: [],
                            occlusionTargetIndex: undefined,
                          });
                        }}
                        title="Remove diagram"
                        aria-label="Remove diagram"
                        className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-danger hover:border-metro-danger rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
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
                      {draft.occlusionRects.map((mask, idx) => {
                        const isSelected = selectedInlineMaskIdx === idx;
                        const isTargetMask = Boolean(
                          draft.editingCardId &&
                            draft.occlusionMode === 'hide-all-guess-one' &&
                            (draft.occlusionTargetIndices?.includes(idx) ||
                              draft.occlusionTargetIndex === idx)
                        );
                        return (
                          <div
                            key={idx}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedInlineMaskIdx(idx);
                            }}
                            style={{
                              left: `${mask.x * 100}%`,
                              top: `${mask.y * 100}%`,
                              width: `${mask.w * 100}%`,
                              height: `${mask.h * 100}%`,
                            }}
                            className={`absolute border flex items-center justify-center text-[9px] font-mono font-bold ${
                              inlineOccPeek
                                ? isSelected || isTargetMask
                                  ? 'bg-amber-500/25 border-amber-500 text-amber-700'
                                  : 'bg-metro-accent/25 border-metro-accent text-metro-accent'
                                : isSelected || isTargetMask
                                ? 'bg-amber-500 border-white text-white ring-1 ring-amber-600'
                                : draft.occlusionMode === 'hide-all-guess-one'
                                ? 'bg-slate-700 border-white text-white'
                                : 'bg-metro-accent border-white text-white'
                            }`}
                          >
                            <span>{isTargetMask ? '?' : `#${idx + 1}`}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedInlineMaskIdx((sel) =>
                                  sel === null ? null : sel === idx ? null : sel > idx ? sel - 1 : sel
                                );
                                const nextTargets = (draft.occlusionTargetIndices ?? [])
                                  .filter((i) => i !== idx)
                                  .map((i) => (i > idx ? i - 1 : i));
                                onChangeDraft({
                                  ...draft,
                                  occlusionRects: draft.occlusionRects.filter((_, i) => i !== idx),
                                  occlusionLabels: (draft.occlusionLabels ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                  occlusionGroups: (draft.occlusionGroups ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                  occlusionTargetIndices: nextTargets,
                                  occlusionTargetIndex: nextTargets[0],
                                });
                              }}
                              aria-label={`Remove mask ${idx + 1}`}
                              className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-metro-ink text-metro-bg border border-white rounded-[1px] flex items-center justify-center cursor-pointer hover:bg-metro-danger"
                            >
                              <X className="w-2 h-2" />
                            </button>
                          </div>
                        );
                      })}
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

                  {/* Per-Mask Optional Answer Labels, Grouping & Target Toggles */}
                  {draft.occlusionRects.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        {draft.occlusionRects.map((_, idx) => {
                          const hasLabel = Boolean(draft.occlusionLabels?.[idx]?.trim());
                          const isSelected = selectedInlineMaskIdx === idx;
                          const normGroups = normalizeOcclusionGroups(
                            draft.occlusionRects.length,
                            draft.occlusionGroups
                          );
                          const showGroup =
                            !draft.editingCardId &&
                            draft.occlusionMode !== 'all-at-once' &&
                            draft.occlusionRects.length > 1;
                          const isTarget = Boolean(
                            draft.editingCardId &&
                              draft.occlusionMode === 'hide-all-guess-one' &&
                              (draft.occlusionTargetIndices?.includes(idx) ||
                                draft.occlusionTargetIndex === idx)
                          );
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedInlineMaskIdx(idx)}
                              className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer flex items-center gap-1 ${
                                isSelected
                                  ? 'bg-amber-500 text-white border-amber-600 font-bold'
                                  : isTarget
                                  ? 'bg-amber-500/20 text-amber-700 border-amber-500/60 font-semibold'
                                  : hasLabel
                                  ? 'bg-metro-accent-soft text-metro-accent border-metro-accent/50'
                                  : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                              }`}
                            >
                              <span>{isTarget ? `?${idx + 1}` : `#${idx + 1}`}</span>
                              {showGroup && (
                                <span className="text-[9px] opacity-80">G{normGroups[idx]}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {selectedInlineMaskIdx !== null &&
                        selectedInlineMaskIdx < draft.occlusionRects.length && (
                          <div className="flex items-center gap-1">
                            {!draft.editingCardId &&
                              draft.occlusionMode !== 'all-at-once' &&
                              draft.occlusionRects.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const count = draft.occlusionRects.length;
                                    const nextGroups = normalizeOcclusionGroups(
                                      count,
                                      draft.occlusionGroups
                                    );
                                    const current = nextGroups[selectedInlineMaskIdx];
                                    nextGroups[selectedInlineMaskIdx] =
                                      current >= count ? 1 : current + 1;
                                    onChangeDraft({ ...draft, occlusionGroups: nextGroups });
                                  }}
                                  title="Assign group — masks with the same G# share one card"
                                  aria-label={`Change group for mask ${selectedInlineMaskIdx + 1}`}
                                  className="h-7 px-2 text-[10px] font-mono font-bold border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer shrink-0"
                                >
                                  G
                                  {
                                    normalizeOcclusionGroups(
                                      draft.occlusionRects.length,
                                      draft.occlusionGroups
                                    )[selectedInlineMaskIdx]
                                  }
                                </button>
                              )}
                            {draft.editingCardId &&
                              draft.occlusionMode === 'hide-all-guess-one' &&
                              draft.occlusionRects.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentSet = new Set(
                                      draft.occlusionTargetIndices?.length
                                        ? draft.occlusionTargetIndices
                                        : draft.occlusionTargetIndex !== undefined
                                        ? [draft.occlusionTargetIndex]
                                        : []
                                    );
                                    if (currentSet.has(selectedInlineMaskIdx) && currentSet.size > 1) {
                                      currentSet.delete(selectedInlineMaskIdx);
                                    } else {
                                      currentSet.add(selectedInlineMaskIdx);
                                    }
                                    const nextTargets = Array.from(currentSet).sort((a, b) => a - b);
                                    onChangeDraft({
                                      ...draft,
                                      occlusionTargetIndices: nextTargets,
                                      occlusionTargetIndex: nextTargets[0],
                                    });
                                  }}
                                  title="Toggle target (?) vs sibling cover mask"
                                  aria-label={`Toggle target status for mask ${selectedInlineMaskIdx + 1}`}
                                  className={`h-7 px-2 text-[10px] font-mono font-bold border rounded-[2px] cursor-pointer shrink-0 ${
                                    draft.occlusionTargetIndices?.includes(selectedInlineMaskIdx) ||
                                    draft.occlusionTargetIndex === selectedInlineMaskIdx
                                      ? 'border-amber-500 bg-amber-500 text-white'
                                      : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                                  }`}
                                >
                                  ?
                                </button>
                              )}
                            <input
                              type="text"
                              value={draft.occlusionLabels?.[selectedInlineMaskIdx] ?? ''}
                              onChange={(e) => {
                                const nextLabels = draft.occlusionRects.map(
                                  (_, i) => draft.occlusionLabels?.[i] ?? ''
                                );
                                nextLabels[selectedInlineMaskIdx] = e.target.value;
                                onChangeDraft({ ...draft, occlusionLabels: nextLabels });
                              }}
                              placeholder={`#${selectedInlineMaskIdx + 1}`}
                              aria-label={`Answer label for mask ${selectedInlineMaskIdx + 1}`}
                              className="flex-1 min-w-0 h-7 px-2 text-[11px] bg-metro-surface border border-amber-500/70 text-metro-ink rounded-[2px] focus:outline-none focus:border-amber-500"
                            />
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}

              <input
                type="text"
                value={draft.front}
                onChange={(e) => onChangeDraft({ ...draft, front: e.target.value })}
                placeholder="Front"
                aria-label="Card title"
                className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />

              <input
                type="text"
                value={draft.back}
                onChange={(e) => onChangeDraft({ ...draft, back: e.target.value })}
                placeholder="Note..."
                aria-label="Back notes"
                className="w-full h-8 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />
            </div>
          )}

          {/* Deck / Subdeck Assignment */}
          <div className="pt-1 space-y-2">
            <DeckInput
              value={draft.deck ?? ''}
              cards={allCards && allCards.length > 0 ? allCards : flashcards}
              savedDecks={savedDecks}
              onChange={(deck) => onChangeDraft({ ...draft, deck })}
              onCreateDeck={onCreateDeck}
            />
            <TagEditor
              tags={draft.tags ?? []}
              availableTags={availableTags}
              onToggleTag={(tag) =>
                onChangeDraft({ ...draft, tags: toggleCustomTag(draft.tags, tag) })
              }
              compact
            />
          </div>

          {/* Minimal Save / Clear Footer */}
          <div className="pt-2 border-t border-metro-border flex items-center justify-between gap-2 mt-auto">
            <span className="text-[11px] font-mono tabular-nums text-metro-muted">
              {getStudyPageInfo(doc, draft.page || currentPage).label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onResetDraft(draft.type)}
                title={draft.editingCardId ? 'Cancel edit' : 'Clear draft'}
                aria-label={draft.editingCardId ? 'Cancel edit' : 'Clear draft'}
                className="h-8 w-8 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
              >
                {draft.editingCardId ? (
                  <X className="w-3.5 h-3.5" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={!canSaveDraft}
                onClick={() => onSaveDraft(draft)}
                title={draft.editingCardId ? 'Update card' : 'Save card'}
                aria-label={draft.editingCardId ? 'Update card' : 'Save card'}
                className="h-8 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-mono font-bold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-35 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                {!draft.editingCardId &&
                  draft.type === 'image-occlusion' &&
                  draft.occlusionMode !== 'all-at-once' &&
                  (() => {
                    const cardCount = getOcclusionBuckets(
                      draft.occlusionRects.length,
                      draft.occlusionGroups
                    ).length;
                    return cardCount > 1 ? <span className="tabular-nums">{cardCount}</span> : null;
                  })()}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export const LeftSidebar: React.FC<LeftSidebarProps> = React.memo(LeftSidebarInner);
