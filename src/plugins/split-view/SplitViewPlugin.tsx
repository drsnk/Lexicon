import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Columns2,
  ExternalLink,
  Link2,
  MoveHorizontal,
  Rows2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  clearInkStrokesOnPage,
  deleteFocusPin,
  deleteHighlight,
  deleteInkStroke,
  getFocusPinsByDoc,
  getHighlightsByDoc,
  getInkStrokesByDoc,
  saveFocusPin,
  saveHighlight,
  saveInkStroke,
  toggleCustomTag,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type InkStrokeRecord,
  type NormalizedRect,
  type OcclusionMode,
  type PageCropConfig,
  type StudyTag,
  type ToolbarPosition,
  type WritingConfig,
} from '../../db/schema';
import type { CaptureMode } from '../../utils/flashcardUtils';
import type {
  FlashcardRecord,
  SrsRating,
} from '../../db/schema';
import { SplitCardsPane } from '../../features/split/SplitCardsPane';
import type { SplitOrientation } from '../../features/split/splitOrientation';
import { CenterCanvas, type PageJumpRequest } from '../../components/CenterCanvas';
import type { PluginComponentProps } from '../types';

const SPLIT_PAGES_STORAGE_KEY = 'lexicon-split-pages-v1';

const DEFAULT_CROP: PageCropConfig = {
  enabled: false,
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
  seamless: false,
};

const DEFAULT_WRITING: WritingConfig = {
  palmRejection: true,
  stylusOnly: false,
  stylusDefaultMode: 'select',
  penColor: '#1d4ed8',
  penWidth: 2.2,
  highlighterColor: '#facc15',
  highlighterWidth: 16,
};

function loadSavedSplitPages(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(SPLIT_PAGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveSplitPage(docId: string, page: number): void {
  if (!docId || page < 1) return;
  try {
    const all = loadSavedSplitPages();
    all[docId] = Math.floor(page);
    window.localStorage.setItem(SPLIT_PAGES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export interface SplitViewSharedProps {
  aiEnabled?: boolean;
  toolbarPosition?: ToolbarPosition;
  writingConfig?: WritingConfig;
  availableTags?: string[];
  captureMode?: CaptureMode;
  requestedDragTool?: 'none' | 'snip-card' | 'ocr';
  requestedSnipMode?: 'image' | 'occlusion' | 'excerpt';
  shortcutSignal?: {
    action: 'toggle-annotate' | 'toggle-crop' | 'toggle-dial';
    nonce: number;
  } | null;
  isActivePane?: boolean;
  onPaneFocus?: () => void;
  onSelectCaptureMode?: (mode: CaptureMode, opts?: { activateSnip?: boolean }) => void;
  onClearRequestedDragTool?: () => void;
  onChangePageCrop?: (crop: PageCropConfig) => void;
  onChangeWritingConfig?: (writing: WritingConfig) => void;
  onOpenToolsInfo?: () => void;
  onOpenLibrary?: () => void;
  onOpenSearch?: () => void;
  activeDraftHint?: {
    hasFront: boolean;
    hasBack: boolean;
    hasImage: boolean;
    preview: string;
  } | null;
  savedCardToast?: {
    cardId: string;
    kind?: 'card' | 'excerpt';
    label: string;
    pageLabel: string;
  } | null;
  onOpenDraftEditor?: () => void;
  onDiscardDraft?: () => void;
  onEditSavedCard?: (cardId: string) => void;
  onUndoSavedCard?: (cardId: string) => void;
  onDismissToast?: () => void;
  // Shared active-doc annotations so splitting the same PDF stays live-synced
  activeHighlights?: HighlightRecord[];
  activeFocusPins?: FocusPinRecord[];
  activeInkStrokes?: InkStrokeRecord[];
  onActiveCreateHighlight?: (payload: {
    page: number;
    text: string;
    color: HighlightColor;
    rects: NormalizedRect[];
    tags?: StudyTag[];
    note?: string;
  }) => void;
  onActiveUpdateHighlightNote?: (id: string, note: string) => void;
  onActiveToggleHighlightTag?: (id: string, tag: StudyTag) => void;
  onActiveDeleteHighlight?: (id: string) => void;
  onActiveAddFocusPin?: (payload: {
    id?: string;
    kind: FocusPinRecord['kind'];
    label: string;
    text: string;
    page: number;
    bbox?: NormalizedRect;
    tags?: StudyTag[];
    imageDataUrl?: string;
    occlusionRects?: NormalizedRect[];
    occlusionMode?: OcclusionMode;
    occlusionLabels?: string[];
    occlusionGroups?: number[];
  }) => void;
  onActiveTogglePinTag?: (id: string, tag: StudyTag) => void;
  onActiveRemoveFocusPin?: (id: string) => void;
  onActiveSaveInkStroke?: (stroke: InkStrokeRecord) => void;
  onActiveDeleteInkStroke?: (id: string) => void;
  onActiveClearInkPage?: (page: number) => void;
  // Shared card / excerpt / AI handlers
  onCreateExcerpt?: (payload: {
    docId?: string;
    page: number;
    text: string;
    bbox?: NormalizedRect;
    imageDataUrl?: string;
    label?: string;
  }) => void;
  onCaptureTextToFront?: (text: string, page: number, rects: NormalizedRect[]) => void;
  onCaptureTextToBack?: (text: string, page: number, rects: NormalizedRect[]) => void;
  onQuickCreateCard?: (payload: {
    docId?: string;
    page: number;
    front: string;
    back: string;
    sourceQuote: string;
    bbox?: NormalizedRect;
  }) => void;
  onQuickClozeFromSelection?: (text: string, page: number, rects: NormalizedRect[]) => void;
  onCreateImageCard?: (payload: {
    docId?: string;
    page: number;
    front: string;
    back: string;
    sourceQuote: string;
    bbox: NormalizedRect;
    imageDataUrl: string;
    imageSide: 'front' | 'back';
    tags?: StudyTag[];
  }) => void;
  onAttachSnipToDraft?: (payload: {
    side: 'front' | 'back';
    page: number;
    bbox: NormalizedRect;
    imageDataUrl: string;
    text: string;
  }) => void;
  onCreateOcclusionCard?: (payload: {
    docId?: string;
    page: number;
    label: string;
    text: string;
    bbox: NormalizedRect;
    imageDataUrl: string;
    occlusionRects: NormalizedRect[];
    occlusionMode?: OcclusionMode;
    occlusionLabels?: string[];
    occlusionGroups?: number[];
    sourcePinId?: string;
    tags?: StudyTag[];
  }) => void;
  onSelectionAiQuery?: (payload: {
    text: string;
    page: number;
    mode: 'explain' | 'summarize' | 'ask';
    question?: string;
    bbox?: NormalizedRect;
  }) => Promise<{ content: string; engineLabel: string }>;
  onSelectionAiMakeCard?: (payload: {
    text: string;
    page: number;
    rects: NormalizedRect[];
  }) => Promise<number>;
}

interface SplitViewPluginProps extends PluginComponentProps, SplitViewSharedProps {
  requestedDoc?: { docId: string; nonce: number } | null;
  onDocChange?: (docId: string | null) => void;
  onSwapWithMain?: (splitDocId: string, splitPage: number) => void;
  orientation?: SplitOrientation;
  onToggleOrientation?: () => void;
  cards?: FlashcardRecord[];
  onRateCard?: (cardId: string, rating: SrsRating) => void;
  rotationVersion?: number;
}

const noop = () => {};
const noopAiQuery = async () => ({ content: '', engineLabel: '' });
const noopAiMakeCard = async () => 0;

/**
 * Full-parity docked Split View pane wrapping a real CenterCanvas instance.
 * Selection tools, highlights, focus pins, OCR/snip/occlusion boxes, stylus
 * auto-annotate, ink strokes, eraser, dictionary lookup, and crop all behave
 * identically on both documents in split screen.
 */
const SplitViewPlugin: React.FC<SplitViewPluginProps> = ({
  ctx,
  onClose,
  requestedDoc,
  onDocChange,
  onSwapWithMain,
  orientation = 'horizontal',
  onToggleOrientation,
  cards = [],
  onRateCard,
  rotationVersion = 0,
  aiEnabled = false,
  toolbarPosition = 'fixed',
  writingConfig = DEFAULT_WRITING,
  availableTags = [],
  captureMode = 'qa',
  requestedDragTool,
  requestedSnipMode,
  shortcutSignal,
  isActivePane = false,
  onPaneFocus,
  onSelectCaptureMode = noop,
  onClearRequestedDragTool,
  onChangePageCrop = noop,
  onChangeWritingConfig = noop,
  onOpenToolsInfo = noop,
  onOpenLibrary,
  onOpenSearch,
  activeDraftHint,
  savedCardToast,
  onOpenDraftEditor,
  onDiscardDraft,
  onEditSavedCard,
  onUndoSavedCard,
  onDismissToast,
  activeHighlights,
  activeFocusPins,
  activeInkStrokes,
  onActiveCreateHighlight,
  onActiveUpdateHighlightNote,
  onActiveToggleHighlightTag,
  onActiveDeleteHighlight,
  onActiveAddFocusPin,
  onActiveTogglePinTag,
  onActiveRemoveFocusPin,
  onActiveSaveInkStroke,
  onActiveDeleteInkStroke,
  onActiveClearInkPage,
  onCreateExcerpt = noop,
  onCaptureTextToFront = noop,
  onCaptureTextToBack = noop,
  onQuickCreateCard,
  onQuickClozeFromSelection = noop,
  onCreateImageCard = noop,
  onAttachSnipToDraft = noop,
  onCreateOcclusionCard,
  onSelectionAiQuery = noopAiQuery,
  onSelectionAiMakeCard = noopAiMakeCard,
}) => {
  const initialDocId =
    requestedDoc?.docId ?? ctx.activeDocId ?? ctx.documents[0]?.id ?? '';
  const [refDocId, setRefDocId] = useState<string>(initialDocId);
  const lastHandledReqNonceRef = useRef<number | null>(requestedDoc?.nonce ?? null);

  const resolveInitialPageForDoc = useCallback(
    (docId: string) => {
      const saved = loadSavedSplitPages()[docId];
      if (saved && saved >= 1) return saved;
      const doc = ctx.documents.find((d) => d.id === docId);
      return Math.max(1, doc?.lastPage || 1);
    },
    [ctx.documents]
  );

  const [refPage, setRefPage] = useState<number>(() => resolveInitialPageForDoc(initialDocId));
  const [pageJumpRequest, setPageJumpRequest] = useState<PageJumpRequest | null>(null);
  const [zoom, setZoom] = useState<number>(() => ctx.zoom ?? 1.0);
  const [fitToWidth, setFitToWidth] = useState<boolean>(() => ctx.fitToWidth ?? true);
  const [syncScroll, setSyncScroll] = useState<boolean>(false);
  const [paneMode, setPaneMode] = useState<'pdf' | 'cards'>('pdf');
  const lastSyncedMainPageRef = useRef<number>(ctx.currentPage);

  // Per-document annotation state when viewing a different PDF than the main pane
  const [localHighlights, setLocalHighlights] = useState<HighlightRecord[]>([]);
  const [localPins, setLocalPins] = useState<FocusPinRecord[]>([]);
  const [localStrokes, setLocalStrokes] = useState<InkStrokeRecord[]>([]);

  const isSameAsMain = Boolean(refDocId && ctx.activeDocId && refDocId === ctx.activeDocId);

  const refDoc = useMemo(
    () => ctx.documents.find((d) => d.id === refDocId) ?? null,
    [ctx.documents, refDocId]
  );

  // Persist last page per document in split pane
  useEffect(() => {
    if (refDocId && refPage >= 1) {
      saveSplitPage(refDocId, refPage);
    }
  }, [refDocId, refPage]);

  // Report loaded split document back to App/Library
  useEffect(() => {
    onDocChange?.(refDocId || null);
  }, [refDocId, onDocChange]);

  // Handle "Open in Split View" or swap requests
  useEffect(() => {
    if (!requestedDoc || requestedDoc.nonce === lastHandledReqNonceRef.current) return;
    lastHandledReqNonceRef.current = requestedDoc.nonce;
    const target = ctx.documents.find((d) => d.id === requestedDoc.docId);
    if (target) {
      setRefDocId(target.id);
      const nextPage = resolveInitialPageForDoc(target.id);
      setRefPage(nextPage);
      setPageJumpRequest({ docId: target.id, page: nextPage, flash: false, nonce: Date.now() });
    }
  }, [requestedDoc, ctx.documents, resolveInitialPageForDoc]);

  // Keep doc selection valid if documents list changes
  useEffect(() => {
    if (!refDoc && ctx.documents[0]) {
      const nextId = ctx.documents[0].id;
      setRefDocId(nextId);
      setRefPage(resolveInitialPageForDoc(nextId));
    } else if (!refDoc && ctx.documents.length === 0) {
      setRefDocId('');
    }
  }, [refDoc, ctx.documents, resolveInitialPageForDoc]);

  // Load highlights, focus pins, and ink strokes for the split document from IndexedDB
  useEffect(() => {
    if (!refDocId || isSameAsMain) return;
    let cancelled = false;
    Promise.all([
      getHighlightsByDoc(refDocId),
      getFocusPinsByDoc(refDocId),
      getInkStrokesByDoc(refDocId),
    ])
      .then(([hls, pins, strokes]) => {
        if (cancelled) return;
        setLocalHighlights(hls);
        setLocalPins(pins);
        setLocalStrokes(strokes);
      })
      .catch(() => {
        if (cancelled) return;
        setLocalHighlights([]);
        setLocalPins([]);
        setLocalStrokes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [refDocId, isSameAsMain]);

  // Follow main document's page when Sync Scroll is enabled
  useEffect(() => {
    if (!syncScroll || !refDoc) return;
    if (ctx.currentPage === lastSyncedMainPageRef.current) return;
    lastSyncedMainPageRef.current = ctx.currentPage;
    const mainTotal = Math.max(1, ctx.activeDoc?.pageCount ?? 1);
    const refTotal = Math.max(1, refDoc.pageCount ?? 1);
    const targetPage =
      mainTotal === refTotal
        ? Math.min(refTotal, Math.max(1, ctx.currentPage))
        : Math.max(
            1,
            Math.min(
              refTotal,
              Math.round(1 + ((ctx.currentPage - 1) / Math.max(1, mainTotal - 1)) * (refTotal - 1))
            )
          );
    setRefPage(targetPage);
    setPageJumpRequest({
      docId: refDoc.id,
      page: targetPage,
      flash: false,
      nonce: Date.now() + Math.random(),
    });
  }, [syncScroll, ctx.currentPage, ctx.activeDoc?.pageCount, refDoc]);

  // Scoped Highlight CRUD
  const handleCreateHighlight = useCallback(
    async (payload: {
      page: number;
      text: string;
      color: HighlightColor;
      rects: NormalizedRect[];
      tags?: StudyTag[];
      note?: string;
    }) => {
      if (isSameAsMain && onActiveCreateHighlight) {
        onActiveCreateHighlight(payload);
        return;
      }
      if (!refDocId) return;
      const hl: HighlightRecord = {
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: refDocId,
        page: payload.page,
        text: payload.text,
        color: payload.color,
        rects: payload.rects,
        note: payload.note?.trim() ?? '',
        tags: payload.tags ?? [],
        createdAt: Date.now(),
      };
      setLocalHighlights((prev) => [...prev, hl].sort((a, b) => a.page - b.page));
      await saveHighlight(hl);
    },
    [isSameAsMain, onActiveCreateHighlight, refDocId]
  );

  const handleUpdateHighlightNote = useCallback(
    async (id: string, note: string) => {
      if (isSameAsMain && onActiveUpdateHighlightNote) {
        onActiveUpdateHighlightNote(id, note);
        return;
      }
      setLocalHighlights((prev) => {
        const existing = prev.find((h) => h.id === id);
        if (!existing) return prev;
        const updated = { ...existing, note };
        void saveHighlight(updated);
        return prev.map((h) => (h.id === id ? updated : h));
      });
    },
    [isSameAsMain, onActiveUpdateHighlightNote]
  );

  const handleToggleHighlightTag = useCallback(
    async (id: string, tag: StudyTag) => {
      if (isSameAsMain && onActiveToggleHighlightTag) {
        onActiveToggleHighlightTag(id, tag);
        return;
      }
      setLocalHighlights((prev) => {
        const existing = prev.find((h) => h.id === id);
        if (!existing) return prev;
        const updated = { ...existing, tags: toggleCustomTag(existing.tags, tag) };
        void saveHighlight(updated);
        return prev.map((h) => (h.id === id ? updated : h));
      });
    },
    [isSameAsMain, onActiveToggleHighlightTag]
  );

  const handleDeleteHighlight = useCallback(
    async (id: string) => {
      if (isSameAsMain && onActiveDeleteHighlight) {
        onActiveDeleteHighlight(id);
        return;
      }
      setLocalHighlights((prev) => prev.filter((h) => h.id !== id));
      await deleteHighlight(id);
    },
    [isSameAsMain, onActiveDeleteHighlight]
  );

  // Scoped Focus Pin CRUD
  const handleAddFocusPin = useCallback(
    async (payload: {
      id?: string;
      kind: FocusPinRecord['kind'];
      label: string;
      text: string;
      page: number;
      bbox?: NormalizedRect;
      tags?: StudyTag[];
      imageDataUrl?: string;
      occlusionRects?: NormalizedRect[];
      occlusionMode?: OcclusionMode;
      occlusionLabels?: string[];
      occlusionGroups?: number[];
    }) => {
      if (isSameAsMain && onActiveAddFocusPin) {
        onActiveAddFocusPin(payload);
        return;
      }
      if (!refDocId) return;
      const pin: FocusPinRecord = {
        id: payload.id ?? `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: refDocId,
        kind: payload.kind,
        label: payload.label,
        text: payload.text,
        page: payload.page,
        bbox: payload.bbox,
        tags: payload.tags ?? [],
        imageDataUrl: payload.imageDataUrl,
        occlusionRects: payload.occlusionRects,
        occlusionMode: payload.occlusionMode,
        occlusionLabels: payload.occlusionLabels,
        occlusionGroups: payload.occlusionGroups,
        createdAt: Date.now(),
      };
      setLocalPins((prev) => {
        const exists = prev.some((p) => p.id === pin.id);
        return exists ? prev.map((p) => (p.id === pin.id ? pin : p)) : [...prev, pin];
      });
      await saveFocusPin(pin);
    },
    [isSameAsMain, onActiveAddFocusPin, refDocId]
  );

  const handleTogglePinTag = useCallback(
    async (id: string, tag: StudyTag) => {
      if (isSameAsMain && onActiveTogglePinTag) {
        onActiveTogglePinTag(id, tag);
        return;
      }
      setLocalPins((prev) => {
        const existing = prev.find((p) => p.id === id);
        if (!existing) return prev;
        const updated = { ...existing, tags: toggleCustomTag(existing.tags, tag) };
        void saveFocusPin(updated);
        return prev.map((p) => (p.id === id ? updated : p));
      });
    },
    [isSameAsMain, onActiveTogglePinTag]
  );

  const handleRemoveFocusPin = useCallback(
    async (id: string) => {
      if (isSameAsMain && onActiveRemoveFocusPin) {
        onActiveRemoveFocusPin(id);
        return;
      }
      setLocalPins((prev) => prev.filter((p) => p.id !== id));
      await deleteFocusPin(id);
    },
    [isSameAsMain, onActiveRemoveFocusPin]
  );

  // Scoped Ink / Stylus Stroke CRUD
  const handleSaveInkStroke = useCallback(
    async (stroke: InkStrokeRecord) => {
      if (isSameAsMain && onActiveSaveInkStroke) {
        onActiveSaveInkStroke(stroke);
        return;
      }
      setLocalStrokes((prev) => [...prev, stroke]);
      await saveInkStroke(stroke);
    },
    [isSameAsMain, onActiveSaveInkStroke]
  );

  const handleDeleteInkStroke = useCallback(
    async (id: string) => {
      if (isSameAsMain && onActiveDeleteInkStroke) {
        onActiveDeleteInkStroke(id);
        return;
      }
      setLocalStrokes((prev) => prev.filter((s) => s.id !== id));
      await deleteInkStroke(id);
    },
    [isSameAsMain, onActiveDeleteInkStroke]
  );

  const handleClearInkPage = useCallback(
    async (page: number) => {
      if (isSameAsMain && onActiveClearInkPage) {
        onActiveClearInkPage(page);
        return;
      }
      if (!refDocId) return;
      setLocalStrokes((prev) => prev.filter((s) => s.page !== page));
      await clearInkStrokesOnPage(refDocId, page);
    },
    [isSameAsMain, onActiveClearInkPage, refDocId]
  );

  const paneHighlights = isSameAsMain && activeHighlights ? activeHighlights : localHighlights;
  const panePins = isSameAsMain && activeFocusPins ? activeFocusPins : localPins;
  const paneStrokes = isSameAsMain && activeInkStrokes ? activeInkStrokes : localStrokes;

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col bg-metro-bg ${
        isActivePane ? 'ring-1 ring-inset ring-metro-accent/35' : ''
      }`}
    >
      {/* Slim Split Pane Control Header */}
      <div className="h-8 px-2 border-b border-metro-border bg-metro-surface flex items-center gap-1 shrink-0">
        <Columns2 className="w-3.5 h-3.5 text-metro-accent shrink-0" />
        <select
          value={refDocId}
          onChange={(e) => {
            const nextId = e.target.value;
            const nextPage = resolveInitialPageForDoc(nextId);
            setRefDocId(nextId);
            setRefPage(nextPage);
            setPageJumpRequest({
              docId: nextId,
              page: nextPage,
              flash: false,
              nonce: Date.now(),
            });
          }}
          aria-label="Reference document"
          className="flex-1 min-w-0 h-5 px-1.5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
        >
          {ctx.documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>

        {/* Compact page indicator & nav */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={refPage <= 1}
            onClick={() => {
              const prev = Math.max(1, refPage - 1);
              setRefPage(prev);
              if (refDoc) {
                setPageJumpRequest({ docId: refDoc.id, page: prev, flash: false, nonce: Date.now() + Math.random() });
              }
            }}
            aria-label="Previous reference page"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-bg text-metro-ink disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3" />
          </button>
          <span className="text-[10px] font-mono tabular-nums text-metro-muted px-0.5">
            {refPage}/{refDoc?.pageCount ?? 1}
          </span>
          <button
            type="button"
            disabled={refPage >= (refDoc?.pageCount ?? 1)}
            onClick={() => {
              const next = Math.min(refDoc?.pageCount ?? 1, refPage + 1);
              setRefPage(next);
              if (refDoc) {
                setPageJumpRequest({ docId: refDoc.id, page: next, flash: false, nonce: Date.now() + Math.random() });
              }
            }}
            aria-label="Next reference page"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-bg text-metro-ink disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        {/* Fit / Zoom quick buttons for right pane */}
        <div className="hidden sm:flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setFitToWidth(false);
              setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100));
            }}
            title="Zoom out right pane"
            aria-label="Zoom out right pane"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <ZoomOut className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFitToWidth((v) => {
                const next = !v;
                if (next) setZoom(1.0);
                return next;
              });
            }}
            title={fitToWidth ? 'Fit width active' : 'Fit right pane to width'}
            aria-label="Toggle fit width for right pane"
            aria-pressed={fitToWidth}
            className={`h-5 w-5 flex items-center justify-center rounded-[2px] border cursor-pointer ${
              fitToWidth
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
            }`}
          >
            <MoveHorizontal className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFitToWidth(false);
              setZoom((z) => Math.min(2.4, Math.round((z + 0.15) * 100) / 100));
            }}
            title="Zoom in right pane"
            aria-label="Zoom in right pane"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <ZoomIn className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* PDF | Cards mode switch */}
        <button
          type="button"
          onClick={() => setPaneMode((m) => (m === 'pdf' ? 'cards' : 'pdf'))}
          title={paneMode === 'cards' ? 'Switch split pane back to PDF' : 'Review flashcards side-by-side'}
          aria-label="Toggle flashcards split pane"
          aria-pressed={paneMode === 'cards'}
          className={`h-5 px-1.5 flex items-center gap-1 rounded-[2px] border text-[10px] font-mono cursor-pointer shrink-0 ${
            paneMode === 'cards'
              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
              : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
          }`}
        >
          <BookMarked className="w-2.5 h-2.5" />
          <span className="hidden md:inline">Cards</span>
        </button>

        {/* Left/Right vs Top/Bottom orientation toggle */}
        {onToggleOrientation && (
          <button
            type="button"
            onClick={onToggleOrientation}
            title={orientation === 'horizontal' ? 'Switch to Top / Bottom split' : 'Switch to Left / Right split'}
            aria-label="Toggle split orientation"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
          >
            {orientation === 'horizontal' ? (
              <Rows2 className="w-3 h-3" />
            ) : (
              <Columns2 className="w-3 h-3" />
            )}
          </button>
        )}

        {/* Sync scroll toggle */}
        <button
          type="button"
          onClick={() => {
            lastSyncedMainPageRef.current = ctx.currentPage;
            setSyncScroll((v) => !v);
          }}
          title={syncScroll ? 'Synced with main page (click to unlink)' : 'Sync page with main reader'}
          aria-label="Toggle sync scroll with main reader"
          aria-pressed={syncScroll}
          className={`h-5 w-5 flex items-center justify-center rounded-[2px] border cursor-pointer shrink-0 ${
            syncScroll
              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
              : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
          }`}
        >
          <Link2 className="w-3 h-3" />
        </button>

        {/* Swap panes */}
        {refDoc && onSwapWithMain && ctx.activeDocId && refDoc.id !== ctx.activeDocId && (
          <button
            type="button"
            onClick={() => onSwapWithMain(refDoc.id, refPage)}
            title="Swap left and right documents"
            aria-label="Swap left and right documents"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-accent hover:bg-metro-surface-alt cursor-pointer shrink-0"
          >
            <ArrowLeftRight className="w-3 h-3" />
          </button>
        )}

        {refDoc && (
          <button
            type="button"
            onClick={() => ctx.jumpToTarget({ docId: refDoc.id, page: refPage, flash: false })}
            title="Open in main pane"
            aria-label="Open in main pane"
            className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          title="Close split view"
          aria-label="Close split view"
          className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Real CenterCanvas sharing the single unified toolbar above both split panes, or docked Cards pane */}
      {paneMode === 'cards' ? (
        <SplitCardsPane
          cards={cards}
          onRateCard={onRateCard}
          onJumpToSource={(docId, page) => ctx.jumpToTarget({ docId, page, flash: false })}
        />
      ) : (
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <CenterCanvas
          doc={refDoc}
          hideToolbar
          aiEnabled={aiEnabled}
          currentPage={refPage}
          pageCount={refDoc?.pageCount ?? 0}
          readerMode={ctx.readerMode}
          toolbarPosition={toolbarPosition}
          zoom={zoom}
          fitToWidth={fitToWidth}
          pageCrop={ctx.pageCrop ?? DEFAULT_CROP}
          writingConfig={writingConfig}
          highlights={paneHighlights}
          focusPins={panePins}
          inkStrokes={paneStrokes}
          availableTags={availableTags}
          pageJumpRequest={pageJumpRequest}
          requestedDragTool={requestedDragTool}
          requestedSnipMode={requestedSnipMode}
          captureMode={captureMode}
          shortcutSignal={shortcutSignal}
          isActivePane={isActivePane}
          onPaneFocus={onPaneFocus}
          onSelectCaptureMode={onSelectCaptureMode}
          rotationVersion={rotationVersion}
          onCreateExcerpt={(payload) => onCreateExcerpt({ ...payload, docId: refDocId })}
          onClearRequestedDragTool={onClearRequestedDragTool}
          activeDraftHint={activeDraftHint}
          savedCardToast={savedCardToast}
          onOpenDraftEditor={onOpenDraftEditor}
          onDiscardDraft={onDiscardDraft}
          onEditSavedCard={onEditSavedCard}
          onUndoSavedCard={onUndoSavedCard}
          onDismissToast={onDismissToast}
          onPageChange={setRefPage}
          onJumpPage={(page) => {
            setRefPage(page);
            if (refDoc) {
              setPageJumpRequest({
                docId: refDoc.id,
                page,
                flash: false,
                nonce: Date.now() + Math.random(),
              });
            }
          }}
          onChangeZoom={(nextZoom) => {
            setZoom(nextZoom);
            setFitToWidth(false);
          }}
          onToggleFitToWidth={() => {
            setFitToWidth((prev) => {
              const next = !prev;
              if (next) setZoom(1.0);
              return next;
            });
          }}
          onChangePageCrop={onChangePageCrop}
          onChangeWritingConfig={onChangeWritingConfig}
          onOpenToolsInfo={onOpenToolsInfo}
          onOpenLibrary={onOpenLibrary}
          onOpenSearch={onOpenSearch}
          onCreateHighlight={handleCreateHighlight}
          onUpdateHighlightNote={handleUpdateHighlightNote}
          onToggleHighlightTag={handleToggleHighlightTag}
          onDeleteHighlight={handleDeleteHighlight}
          onAddFocusPin={handleAddFocusPin}
          onTogglePinTag={handleTogglePinTag}
          onRemoveFocusPin={handleRemoveFocusPin}
          onCaptureTextToFront={onCaptureTextToFront}
          onCaptureTextToBack={onCaptureTextToBack}
          onQuickCreateCard={
            onQuickCreateCard
              ? (payload) => onQuickCreateCard({ ...payload, docId: refDocId })
              : undefined
          }
          onQuickClozeFromSelection={onQuickClozeFromSelection}
          onCreateImageCard={(payload) => onCreateImageCard({ ...payload, docId: refDocId })}
          onAttachSnipToDraft={onAttachSnipToDraft}
          onCreateOcclusionCard={
            onCreateOcclusionCard
              ? (payload) => onCreateOcclusionCard({ ...payload, docId: refDocId })
              : undefined
          }
          onSaveInkStroke={handleSaveInkStroke}
          onDeleteInkStroke={handleDeleteInkStroke}
          onClearInkPage={handleClearInkPage}
          onSelectionAiQuery={onSelectionAiQuery}
          onSelectionAiMakeCard={onSelectionAiMakeCard}
        />
      </div>
      )}
    </div>
  );
};

export default SplitViewPlugin;
