import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  X,
  Shuffle,
  FlipHorizontal2,
  TextCursorInput,
  Image as ImageIcon,
  ScanEye,
  Eye,
  EyeOff,
  RotateCcw,
  Minus,
  Check,
  ChevronsUp,
  Layers,
  Pencil,
  FileText,
  Scissors,
  Focus,
  PauseCircle,
  Folder,
} from 'lucide-react';
import {
  buryCardForToday,
  loadCardStatusStore,
  toggleSuspendCard,
} from '../features/study/cardStatus';
import {
  buildActiveFilterSummary,
  buildScopedDeckTree,
  buildScopedTagStats,
  countActiveStudyFilters,
  createInitialStudyFilterState,
  filterStudyCards,
  toggleDeckSelection,
  toggleTagSelection,
  type StudyCardTypeFilter,
  type StudyDocStat,
  type StudyFilterState,
} from '../features/study/studyFilters';
import { StudyFilterBar, type StudyFilterMenu } from '../features/study/StudyFilterPanel';
import { TermLookupText } from '../features/study/TermLookupText';
import { MedicalLookupPopover } from './MedicalLookupPopover';
import type { MedicalLookupResult } from '../utils/medicalLookup';
import {
  DEFAULT_SHORTCUTS,
  formatIntervalLabel,
  getStudyPageInfo,
  type FlashcardRecord,
  type FlashcardType,
  type KeyboardShortcutsConfig,
  type LexiconDocument,
  type SrsRating,
} from '../db/schema';
import { getCardTargetIndices } from '../utils/flashcardUtils';
import { normalizeDeckPath } from '../utils/deckUtils';
import { formatShortcutBinding, matchesShortcut } from '../utils/shortcuts';
import { ClozeText, OcclusionImage } from './OcclusionImage';
import { TagEditor } from './TagEditor';

interface StudyModeModalProps {
  open: boolean;
  documents: LexiconDocument[];
  cards: FlashcardRecord[];
  activeDocId: string | null;
  onClose: () => void;
  onRateCard: (cardId: string, rating: SrsRating) => void;
  onIsolateCard: (cardId: string) => void;
  onSplitCard: (cardId: string) => void;
  onEditCard: (card: FlashcardRecord) => void;
  onJumpToSource: (docId: string, page: number) => void;
  onToggleCardTag?: (cardId: string, tag: string) => void;
  workspaceTags?: string[];
  savedDecks?: string[];
  shortcuts?: KeyboardShortcutsConfig;
}

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const CardTypeIcon: React.FC<{ type: FlashcardType; className?: string }> = ({
  type,
  className = 'w-3.5 h-3.5',
}) => {
  if (type === 'cloze') return <TextCursorInput className={className} />;
  if (type === 'image') return <ImageIcon className={className} />;
  if (type === 'image-occlusion') return <ScanEye className={className} />;
  return <FlipHorizontal2 className={className} />;
};

export const StudyModeModal: React.FC<StudyModeModalProps> = ({
  open,
  documents,
  cards,
  activeDocId,
  onClose,
  onRateCard,
  onIsolateCard,
  onSplitCard,
  onEditCard,
  onJumpToSource,
  onToggleCardTag,
  workspaceTags = [],
  savedDecks = [],
  shortcuts,
}) => {
  const sc = shortcuts ?? DEFAULT_SHORTCUTS;
  const [filters, setFilters] = useState<StudyFilterState>(() =>
    createInitialStudyFilterState()
  );
  const [shuffled, setShuffled] = useState(true);
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [openFilterMenu, setOpenFilterMenu] = useState<StudyFilterMenu | null>(null);

  // Session progress state
  const [sessionQueueIds, setSessionQueueIds] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [counts, setCounts] = useState<Record<SrsRating, number>>({
    0: 0,
    1: 0,
    2: 0,
    3: 0,
  });

  // Active card reveal state
  const [cardRevealed, setCardRevealed] = useState(false);
  const [revealedMasks, setRevealedMasks] = useState<Set<number>>(new Set());
  const [revealedClozes, setRevealedClozes] = useState<Set<number>>(new Set());
  const [peekOtherMasks, setPeekOtherMasks] = useState(false);
  const [cardStatusStore, setCardStatusStore] = useState(() => loadCardStatusStore());
  const [studyLookup, setStudyLookup] = useState<{ res: MedicalLookupResult; word: string } | null>(
    null
  );

  const docMap = useMemo(() => {
    const m = new Map<string, LexiconDocument>();
    for (const d of documents) m.set(d.id, d);
    return m;
  }, [documents]);

  // Only show PDF sources that have at least one card
  const docStats = useMemo<StudyDocStat[]>(() => {
    const now = Date.now();
    const map = new Map<string, StudyDocStat>();
    for (const doc of documents) {
      map.set(doc.id, { id: doc.id, title: doc.title, total: 0, due: 0, fresh: 0 });
    }
    for (const c of cards) {
      let entry = map.get(c.docId);
      if (!entry) {
        entry = { id: c.docId, title: 'Source', total: 0, due: 0, fresh: 0 };
        map.set(c.docId, entry);
      }
      entry.total += 1;
      if (c.dueDate <= now) entry.due += 1;
      if (c.repetitions === 0) entry.fresh += 1;
    }
    return Array.from(map.values())
      .filter((d) => d.total > 0)
      .sort((a, b) => b.due - a.due || b.total - a.total);
  }, [documents, cards]);

  // Refresh buried/suspended store & ensure selected sources remain valid on open
  useEffect(() => {
    if (!open) return;
    setCardStatusStore(loadCardStatusStore());
    setFilters((prev) => {
      const validIds = Array.from(prev.selectedDocIds).filter((id) =>
        docStats.some((d) => d.id === id)
      );
      if (validIds.length > 0 && validIds.length === prev.selectedDocIds.size) {
        return prev;
      }
      return {
        ...prev,
        selectedDocIds:
          validIds.length > 0 ? new Set(validIds) : new Set(docStats.map((d) => d.id)),
      };
    });
  }, [open, docStats]);

  const cardMap = useMemo(() => {
    const m = new Map<string, FlashcardRecord>();
    for (const c of cards) m.set(c.id, c);
    return m;
  }, [cards]);

  const availableTags = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    for (const c of cards) {
      for (const t of c.tags ?? []) add(t);
    }
    for (const t of workspaceTags) add(t);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [cards, workspaceTags]);

  const deckTreeData = useMemo(
    () =>
      buildScopedDeckTree(
        cards,
        savedDecks,
        filters.selectedDocIds,
        cardStatusStore,
        filters.includeHidden
      ),
    [cards, savedDecks, filters.selectedDocIds, cardStatusStore, filters.includeHidden]
  );

  const tagStatsData = useMemo(
    () =>
      buildScopedTagStats(
        cards,
        workspaceTags,
        filters.selectedDocIds,
        filters.selectedDecks,
        cardStatusStore,
        filters.includeHidden
      ),
    [
      cards,
      workspaceTags,
      filters.selectedDocIds,
      filters.selectedDecks,
      cardStatusStore,
      filters.includeHidden,
    ]
  );

  const { matched: matchingCards, hiddenCount } = useMemo(
    () => filterStudyCards(cards, filters, cardStatusStore),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cards, filters, cardStatusStore, shuffleNonce]
  );

  const activeFilterCount = useMemo(
    () => countActiveStudyFilters(filters, docStats.length),
    [filters, docStats.length]
  );

  const activeFilterSummary = useMemo(
    () => buildActiveFilterSummary(filters, docStats.length),
    [filters, docStats.length]
  );

  // Rebuild session queue whenever filters or shuffleNonce change
  const filterSignature = useMemo(() => {
    const docsKey = Array.from(filters.selectedDocIds).sort().join(',');
    const decksKey = Array.from(filters.selectedDecks)
      .map((d) => d.toLowerCase())
      .sort()
      .join(',');
    const tagsKey = Array.from(filters.selectedTags)
      .map((t) => t.toLowerCase())
      .sort()
      .join(',');
    const typesKey = Array.from(filters.selectedTypes).sort().join(',');
    return `${docsKey}|${decksKey}|${tagsKey}|${filters.tagMatchMode}|${typesKey}|${filters.scope}|${filters.pageFrom}|${filters.pageTo}|${filters.includeHidden ? 1 : 0}|${shuffled ? 1 : 0}|${shuffleNonce}`;
  }, [filters, shuffled, shuffleNonce]);

  useEffect(() => {
    if (!open) return;
    const baseIds = matchingCards.map((c) => c.id);
    const ordered = shuffled ? shuffleArray(baseIds) : baseIds;
    setSessionQueueIds(ordered);
    setCursor(0);
    setCounts({ 0: 0, 1: 0, 2: 0, 3: 0 });
    setCardRevealed(false);
    setRevealedMasks(new Set());
    setRevealedClozes(new Set());
    setPeekOtherMasks(false);
    // Intentionally keyed on filterSignature (not cards directly) so rating a card doesn't reshuffle mid-session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, filterSignature]);

  // Keep queue in sync if cards were added/split/deleted while studying
  const activeQueueIds = useMemo(
    () => sessionQueueIds.filter((id) => cardMap.has(id)),
    [sessionQueueIds, cardMap]
  );

  const currentCardId = activeQueueIds[cursor] ?? null;
  const activeCard = currentCardId ? cardMap.get(currentCardId) ?? null : null;
  const activeDoc = activeCard ? docMap.get(activeCard.docId) ?? null : null;
  const sessionDone = activeQueueIds.length > 0 && cursor >= activeQueueIds.length;
  const progressPct =
    activeQueueIds.length > 0
      ? Math.min(100, Math.round((cursor / activeQueueIds.length) * 100))
      : 0;

  const resetReveal = useCallback(() => {
    setCardRevealed(false);
    setRevealedMasks(new Set());
    setRevealedClozes(new Set());
    setPeekOtherMasks(false);
    setStudyLookup(null);
  }, []);

  const handleRate = useCallback(
    (rating: SrsRating) => {
      if (!activeCard) return;
      onRateCard(activeCard.id, rating);
      setCounts((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));
      // Re-queue "Again" cards once at the end for instant reinforcement
      if (rating === 0) {
        setSessionQueueIds((prev) => [...prev, activeCard.id]);
      }
      setCursor((c) => c + 1);
      resetReveal();
    },
    [activeCard, onRateCard, resetReveal]
  );

  // Keyboard shortcuts inside Study Mode
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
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
      if (e.key === 'Escape') {
        e.preventDefault();
        if (openFilterMenu) setOpenFilterMenu(null);
        else onClose();
        return;
      }
      if (!activeCard) return;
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
          handleRate(rating);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, openFilterMenu, activeCard, cardRevealed, handleRate, onClose, sc]);

  const toggleDoc = (docId: string) => {
    setFilters((prev) => {
      const next = new Set(prev.selectedDocIds);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return { ...prev, selectedDocIds: next };
    });
  };

  const toggleAllDocs = () => {
    setFilters((prev) => ({
      ...prev,
      selectedDocIds:
        prev.selectedDocIds.size === docStats.length
          ? new Set()
          : new Set(docStats.map((d) => d.id)),
    }));
  };

  const toggleType = (type: StudyCardTypeFilter) => {
    setFilters((prev) => {
      if (type === 'all') return { ...prev, selectedTypes: new Set(['all']) };
      const next = new Set(prev.selectedTypes);
      next.delete('all');
      if (next.has(type)) next.delete(type);
      else next.add(type);
      if (next.size === 0) return { ...prev, selectedTypes: new Set(['all']) };
      return { ...prev, selectedTypes: next };
    });
  };

  const resetAllFilters = () => {
    setFilters({
      ...createInitialStudyFilterState(),
      selectedDocIds: new Set(docStats.map((d) => d.id)),
    });
  };

  if (!open) return null;

  const targetIndices = activeCard ? getCardTargetIndices(activeCard) : [];
  const maskCount = activeCard?.occlusionRects?.length ?? 0;
  const canIsolate =
    activeCard?.type === 'image-occlusion' &&
    maskCount > 1 &&
    targetIndices.length > 0 &&
    targetIndices.length < maskCount;
  const canSplit =
    activeCard?.type === 'image-occlusion' &&
    maskCount > 1 &&
    (activeCard.occlusionMode === 'all-at-once' || targetIndices.length === 0);

  return (
    <div
      data-ui-id="modal-study-mode"
      className="fixed inset-0 z-50 bg-metro-bg flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Study Mode"
    >
      {/* Compact Top Instrument Bar with floating filter popovers */}
      <div className="min-h-11 px-3 py-1.5 bg-metro-surface border-b border-metro-border flex flex-wrap md:flex-nowrap items-center justify-between gap-2 shrink-0 select-none relative z-30">
        <div className="flex items-center gap-2 shrink-0">
          <GraduationCap className="w-4 h-4 text-metro-accent shrink-0" />
          <span className="text-xs font-mono font-semibold tabular-nums text-metro-ink">
            {Math.min(cursor, activeQueueIds.length)} / {activeQueueIds.length}
          </span>
        </div>

        {/* Single-line filter triggers (popovers float above the card, zero layout push) */}
        <div className="order-3 md:order-2 w-full md:w-auto flex items-center md:justify-center overflow-x-auto md:overflow-visible">
          <StudyFilterBar
            filters={filters}
            activeDocId={activeDocId}
            docStats={docStats}
            deckTree={deckTreeData.tree}
            generalDeckStats={deckTreeData.general}
            allDeckStats={deckTreeData.all}
            tagStats={tagStatsData.tags}
            untaggedStats={tagStatsData.untagged}
            matchedCount={matchingCards.length}
            hiddenCount={hiddenCount}
            activeFilterCount={activeFilterCount}
            openMenu={openFilterMenu}
            onChangeOpenMenu={setOpenFilterMenu}
            onToggleDoc={toggleDoc}
            onToggleAllDocs={toggleAllDocs}
            onToggleDeck={(path) =>
              setFilters((prev) => ({
                ...prev,
                selectedDecks: toggleDeckSelection(prev.selectedDecks, path),
              }))
            }
            onClearDecks={() =>
              setFilters((prev) => ({ ...prev, selectedDecks: new Set() }))
            }
            onToggleTag={(tag) =>
              setFilters((prev) => ({
                ...prev,
                selectedTags: toggleTagSelection(prev.selectedTags, tag),
              }))
            }
            onClearTags={() =>
              setFilters((prev) => ({ ...prev, selectedTags: new Set() }))
            }
            onChangeTagMatchMode={(mode) =>
              setFilters((prev) => ({ ...prev, tagMatchMode: mode }))
            }
            onToggleType={toggleType}
            onChangeScope={(scope) => setFilters((prev) => ({ ...prev, scope }))}
            onChangePageFrom={(pageFrom) => setFilters((prev) => ({ ...prev, pageFrom }))}
            onChangePageTo={(pageTo) => setFilters((prev) => ({ ...prev, pageTo }))}
            onToggleIncludeHidden={() =>
              setFilters((prev) => ({ ...prev, includeHidden: !prev.includeHidden }))
            }
            onResetAll={resetAllFilters}
          />
        </div>

        <div className="order-2 md:order-3 flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShuffled((v) => !v);
            }}
            title={shuffled ? 'Shuffle ON' : 'Shuffle OFF'}
            aria-label={shuffled ? 'Turn shuffle off' : 'Turn shuffle on'}
            aria-pressed={shuffled}
            className={`h-7 px-2 border rounded-[2px] flex items-center gap-1 text-[11px] font-mono cursor-pointer ${
              shuffled
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShuffleNonce((n) => n + 1)}
            title="Remix & restart session"
            aria-label="Remix and restart session"
            className="h-7 w-7 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <span className="h-4 w-px bg-metro-border mx-0.5" aria-hidden="true" />
          <button
            type="button"
            onClick={onClose}
            title="Close Study Mode (Esc)"
            aria-label="Close Study Mode"
            className="h-7 w-7 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hairline Progress Bar */}
      <div className="h-0.5 w-full bg-metro-border/60 shrink-0">
        <div
          className="h-full bg-metro-accent transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Recall Stage */}
      <div className="flex-1 overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        {activeQueueIds.length === 0 ? (
          <div className="w-full max-w-md border border-dashed border-metro-border bg-metro-surface rounded-[2px] py-10 px-6 flex flex-col items-center gap-3 text-metro-muted text-center">
            <GraduationCap className="w-7 h-7 opacity-40" />
            <div className="space-y-1">
              <div className="text-xs font-mono font-semibold text-metro-ink">
                0 matching cards
              </div>
              {activeFilterSummary.length > 0 && (
                <div className="text-[11px] text-metro-muted">
                  Active: {activeFilterSummary.join(' · ')}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap justify-center">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-8 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset filters</span>
                </button>
              )}
              {hiddenCount > 0 && !filters.includeHidden && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, includeHidden: true }))
                  }
                  className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Include {hiddenCount} hidden</span>
                </button>
              )}
            </div>
          </div>
        ) : sessionDone ? (
          <div className="w-full max-w-md border border-metro-border bg-metro-surface rounded-[2px] p-6 flex flex-col items-center gap-4">
            <div className="w-10 h-10 rounded-full border border-metro-success bg-metro-success/10 text-metro-success flex items-center justify-center">
              <Check className="w-5 h-5" />
            </div>

            <div className="grid grid-cols-4 gap-2 w-full">
              {(
                [
                  { rating: 0 as SrsRating, icon: RotateCcw, tone: 'text-metro-danger', label: 'Again' },
                  { rating: 1 as SrsRating, icon: Minus, tone: 'text-metro-warn', label: 'Hard' },
                  { rating: 2 as SrsRating, icon: Check, tone: 'text-metro-accent', label: 'Good' },
                  { rating: 3 as SrsRating, icon: ChevronsUp, tone: 'text-metro-success', label: 'Easy' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.rating}
                    title={item.label}
                    className="border border-metro-border bg-metro-bg rounded-[2px] py-2 flex flex-col items-center gap-0.5"
                  >
                    <Icon className={`w-3.5 h-3.5 ${item.tone}`} />
                    <span className="text-xs font-mono font-semibold tabular-nums text-metro-ink">
                      {counts[item.rating]}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  setShuffled(true);
                  setShuffleNonce((n) => n + 1);
                }}
                title="Shuffle & study again"
                className="flex-1 h-9 bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Close Study Mode"
                className="h-9 px-4 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : activeCard ? (
          <div className="w-full max-w-2xl space-y-3">
            {/* Main Card Container */}
            <div className="border border-metro-border bg-metro-surface rounded-[2px] overflow-hidden">
              {/* Source Deck & Actions Header */}
              <div className="px-3 py-2 bg-metro-bg border-b border-metro-border flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <CardTypeIcon
                    type={activeCard.type}
                    className="w-3.5 h-3.5 text-metro-accent shrink-0"
                  />
                  <span className="flex items-center gap-1 min-w-0 text-metro-muted">
                    <FileText className="w-3 h-3 shrink-0" />
                    <span className="truncate font-medium text-metro-ink">
                      {activeDoc?.title ?? 'Source'}
                    </span>
                  </span>
                  {normalizeDeckPath(activeCard.deck) && (
                    <span
                      className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border border-metro-border bg-metro-surface text-[10px] font-mono text-metro-muted max-w-[180px] shrink-0"
                      title={`Deck: ${normalizeDeckPath(activeCard.deck)}`}
                    >
                      <Folder className="w-2.5 h-2.5 text-metro-accent shrink-0" />
                      <span className="truncate">
                        {normalizeDeckPath(activeCard.deck).split('::').join(' ▸ ')}
                      </span>
                    </span>
                  )}
                  {activeCard.type === 'image-occlusion' && maskCount > 0 && (
                    <span className="font-mono tabular-nums text-metro-muted shrink-0">
                      {targetIndices.length > 0
                        ? `${targetIndices.map((i) => i + 1).join(',')}/${maskCount}`
                        : `×${maskCount}`}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canIsolate && (
                    <button
                      type="button"
                      onClick={() => {
                        onIsolateCard(activeCard.id);
                        resetReveal();
                      }}
                      title="Keep only target mask on this card"
                      aria-label="Isolate target mask"
                      className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-accent hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                    >
                      <Focus className="w-3 h-3" />
                    </button>
                  )}
                  {canSplit && (
                    <button
                      type="button"
                      onClick={() => {
                        onSplitCard(activeCard.id);
                        resetReveal();
                      }}
                      title="Split into 1 card per mask"
                      aria-label="Split into separate cards"
                      className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-accent hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                    >
                      <Scissors className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToSource(activeCard.docId, activeCard.page);
                      onClose();
                    }}
                    title={`Jump to page ${getStudyPageInfo(activeDoc, activeCard.page).label}`}
                    className="w-6 h-6 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center text-[10px] font-mono font-semibold cursor-pointer"
                  >
                    {getStudyPageInfo(activeDoc, activeCard.page).label}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardStatusStore(buryCardForToday(activeCard.id));
                      setSessionQueueIds((prev) => prev.filter((id) => id !== activeCard.id));
                      resetReveal();
                    }}
                    title="Bury card for today"
                    aria-label="Bury card for today"
                    className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-accent cursor-pointer"
                  >
                    <EyeOff className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardStatusStore(toggleSuspendCard(activeCard.id));
                      setSessionQueueIds((prev) => prev.filter((id) => id !== activeCard.id));
                      resetReveal();
                    }}
                    title="Suspend card"
                    aria-label="Suspend card"
                    className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-danger cursor-pointer"
                  >
                    <PauseCircle className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onEditCard(activeCard);
                      onClose();
                    }}
                    title="Edit card"
                    aria-label="Edit card"
                    className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 sm:p-6 space-y-4 bg-metro-bg">
                {activeCard.imageDataUrl && activeCard.imageSide !== 'back' && (
                  <OcclusionImage
                    card={activeCard}
                    url={activeCard.imageDataUrl}
                    isOcclusion={activeCard.type === 'image-occlusion'}
                    cardRevealed={cardRevealed}
                    revealedMasks={revealedMasks}
                    peekOtherMasks={peekOtherMasks}
                    maxHeightClass="max-h-[46dvh]"
                    onToggleMask={(idx) =>
                      setRevealedMasks((prev) => {
                        const next = new Set(prev);
                        if (next.has(idx)) next.delete(idx);
                        else next.add(idx);
                        return next;
                      })
                    }
                  />
                )}

                {activeCard.front.trim() && (
                  <div className="text-sm sm:text-base font-serif text-metro-ink leading-relaxed select-text whitespace-pre-wrap text-center">
                    {activeCard.type === 'cloze' ? (
                      <ClozeText
                        front={activeCard.front}
                        revealedAll={cardRevealed}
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
                    ) : (
                      <TermLookupText
                        text={activeCard.front}
                        onLookupTerm={(res, word) => setStudyLookup({ res, word })}
                      />
                    )}
                  </div>
                )}

                {!cardRevealed ? (
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCardRevealed(true)}
                      title={`Show answer (${formatShortcutBinding(sc.revealCard)})`}
                      aria-label="Show answer"
                      className="flex-1 h-10 border border-metro-ink bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <kbd className="text-[10px] font-mono text-metro-muted border border-metro-border px-1.5 py-0.5 rounded-[2px]">
                        {formatShortcutBinding(sc.revealCard)}
                      </kbd>
                    </button>
                    {activeCard.type === 'image-occlusion' &&
                      targetIndices.length > 0 &&
                      activeCard.occlusionMode === 'hide-all-guess-one' &&
                      maskCount > targetIndices.length && (
                        <button
                          type="button"
                          onClick={() => setPeekOtherMasks((v) => !v)}
                          title={peekOtherMasks ? 'Hide other masks' : 'Peek other masks'}
                          aria-label={peekOtherMasks ? 'Hide other masks' : 'Peek other masks'}
                          className={`h-10 w-10 border rounded-[2px] flex items-center justify-center cursor-pointer shrink-0 ${
                            peekOtherMasks
                              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                              : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                          }`}
                        >
                          {peekOtherMasks ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Layers className="w-4 h-4" />
                          )}
                        </button>
                      )}
                  </div>
                ) : (
                  <div className="pt-4 border-t border-metro-border space-y-3">
                    {activeCard.imageDataUrl && activeCard.imageSide === 'back' && (
                      <OcclusionImage
                        card={activeCard}
                        url={activeCard.imageDataUrl}
                        isOcclusion={false}
                        cardRevealed={cardRevealed}
                        revealedMasks={revealedMasks}
                        peekOtherMasks={peekOtherMasks}
                        maxHeightClass="max-h-[42dvh]"
                        onToggleMask={() => {}}
                      />
                    )}
                    {activeCard.backImageDataUrl && (
                      <OcclusionImage
                        card={activeCard}
                        url={activeCard.backImageDataUrl}
                        isOcclusion={false}
                        cardRevealed={cardRevealed}
                        revealedMasks={revealedMasks}
                        peekOtherMasks={peekOtherMasks}
                        maxHeightClass="max-h-[42dvh]"
                        onToggleMask={() => {}}
                      />
                    )}
                    {activeCard.back.trim() && (
                      <div className="text-sm font-semibold text-metro-accent leading-relaxed whitespace-pre-wrap select-text text-center">
                        <TermLookupText
                          text={activeCard.back}
                          onLookupTerm={(res, word) => setStudyLookup({ res, word })}
                        />
                      </div>
                    )}
                    {activeCard.sourceQuote &&
                      activeCard.sourceQuote.trim() !== activeCard.front.trim() &&
                      activeCard.sourceQuote.trim() !== activeCard.back.trim() && (
                        <p className="text-xs text-metro-muted font-serif leading-snug text-center">
                          “{activeCard.sourceQuote}”
                        </p>
                      )}
                    {studyLookup && (
                      <div className="max-w-md mx-auto border border-metro-border rounded-[2px] overflow-hidden">
                        <MedicalLookupPopover
                          initialResult={studyLookup.res}
                          selectedQuery={studyLookup.word}
                          onClose={() => setStudyLookup(null)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {onToggleCardTag && (
                  <div className="pt-2 border-t border-metro-border flex justify-center">
                    <TagEditor
                      tags={activeCard.tags ?? []}
                      availableTags={availableTags}
                      onToggleTag={(tag) => onToggleCardTag(activeCard.id, tag)}
                      compact
                      className="justify-center"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* SM-2 Rating Bar */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { rating: 0 as SrsRating, label: `Again (${formatShortcutBinding(sc.rateAgain)})`, keycap: formatShortcutBinding(sc.rateAgain), icon: RotateCcw, tone: 'text-metro-danger' },
                  { rating: 1 as SrsRating, label: `Hard (${formatShortcutBinding(sc.rateHard)})`, keycap: formatShortcutBinding(sc.rateHard), icon: Minus, tone: 'text-metro-warn' },
                  { rating: 2 as SrsRating, label: `Good (${formatShortcutBinding(sc.rateGood)})`, keycap: formatShortcutBinding(sc.rateGood), icon: Check, tone: 'text-metro-accent' },
                  { rating: 3 as SrsRating, label: `Easy (${formatShortcutBinding(sc.rateEasy)})`, keycap: formatShortcutBinding(sc.rateEasy), icon: ChevronsUp, tone: 'text-metro-success' },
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
                    onClick={() => handleRate(btn.rating)}
                    className="py-2.5 px-2 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt rounded-[2px] flex flex-col items-center gap-1 cursor-pointer disabled:opacity-35"
                  >
                    <Icon className={`w-4 h-4 ${btn.tone}`} />
                    <span className="text-[11px] font-mono tabular-nums text-metro-muted">
                      {formatIntervalLabel(activeCard, btn.rating)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
