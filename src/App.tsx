import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateSM2,
  clearInkStrokesOnPage,
  DEFAULT_SETTINGS,
  deleteDocument,
  deleteDeckGlobally,
  deleteFlashcard,
  deleteFocusPin,
  deleteHighlight,
  deleteInkStroke,
  getAllDocuments,
  getAllFlashcards,
  getAllFocusPins,
  getAllHighlights,
  getFlashcardsByDoc,
  getFocusPinsByDoc,
  getHighlightsByDoc,
  getInkStrokesByDoc,
  getPageText,
  getPdfBlob,
  getStudyPageInfo,
  loadSettings,
  renameDeckGlobally,
  saveDocument,
  saveFlashcard,
  saveFocusPin,
  saveHighlight,
  saveInkStroke,
  savePdfBlob,
  saveSettings,
  stripLegacyDefaultTags,
  toggleCustomTag,
  updateDocumentMeta,
  type AppSettings,
  type AppTheme,
  type PageTheme,
  type CitationRef,
  type CloudByokConfig,
  type CustomMlcModelRecord,
  type FlashcardRecord,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type InkStrokeRecord,
  type KeyboardShortcutsConfig,
  type LexiconDocument,
  type NormalizedRect,
  type OcclusionMode,
  type PageCropConfig,
  type ReaderMode,
  type SrsRating,
  type StudyTag,
  type StylusDefaultMode,
  type TocItem,
  type ToolbarPosition,
  type WritingConfig,
} from './db/schema';
import {
  alignOutlineAndStudyPages,
  buildConceptGraphFromDocs,
  extractPageTextFromProxy,
  indexDocumentFullBackground,
  openPdfLoadingTask,
  parsePdfDocument,
  parseTocOrIndexFromPage,
} from './utils/pdfProcessor';
import {
  buildOcclusionCards,
  createEmptyDraft,
  extractClozeAnswers,
  getCardTargetIndices,
  isolateOcclusionCard,
  normalizeOcclusionGroups,
  splitOcclusionCard,
  type CaptureMode,
  type ComposerCardType,
  type FlashcardDraft,
} from './utils/flashcardUtils';
import { isEditableTarget, matchesShortcut } from './utils/shortcuts';
import {
  addSavedDeck,
  DEFAULT_DECK_FILTER,
  loadLastUsedDeck,
  loadSavedDecks,
  normalizeDeckPath,
  removeSavedDeck,
  renameSavedDeck,
  saveLastUsedDeck,
} from './utils/deckUtils';
import { invalidateDocumentSearchCache } from './utils/documentSearch';
import { getAIProvider, getAllAvailableLocalModels, type WebLLMProgress } from './ai/AIProvider';
import type { RagSearchHit } from './workers/rag.worker';
import { TopUtilityBar } from './components/TopUtilityBar';
import { LeftSidebar, type FlashcardPanelTab } from './components/LeftSidebar';
import { CenterCanvas, type PageJumpRequest } from './components/CenterCanvas';
import { SharedReaderToolsProvider } from './components/reader/SharedReaderToolsContext';
import { RightCompanion, type CompanionTab } from './components/RightCompanion';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PluginHost } from './plugins/PluginHost';
import { PinnedPluginStrip } from './plugins/PinnedPluginStrip';
import { recordPageVisit } from './plugins/reading-heatmap/tracker';
import {
  emitPluginEvent,
  loadEnabledPlugins,
  loadPluginPlacements,
  setPluginEnabled,
  togglePluginPlacement,
} from './plugins/registry';
import {
  deleteCustomPlugin,
  loadCustomPlugins,
  toggleCustomPluginEnabled,
  type CustomPluginDefinition,
} from './plugins/custom/storage';
import type {
  AnyPluginId,
  PluginHostContext,
  PluginId,
  PluginPlacement,
  PluginPlacementMap,
} from './plugins/types';
import { recordMaxPageVisited } from './plugins/bookmarks/storage';
import { recordCardReview } from './plugins/study-timer/storage';
import { recordReviewRating } from './plugins/review-analytics/storage';
import { recordCardLapse } from './plugins/leech-manager/storage';
import { applyCustomAppearance, loadCustomAppearance } from './plugins/custom-theme/storage';
import { FocusRulerOverlay } from './plugins/focus-ruler/FocusRulerOverlay';
import {
  createJumpHistory,
  pushJumpEntry,
  stepJumpHistory,
  type JumpHistoryState,
} from './features/navigation/jumpHistory';
import {
  loadSplitOrientation,
  saveSplitOrientation,
  type SplitOrientation,
} from './features/split/splitOrientation';
import { rotatePageClockwise } from './features/reader/pageRotation';
import { PdfToolsPopover } from './features/pdf/PdfToolsPopover';

const LibraryView = React.lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const StudyBuddyWidget = React.lazy(() =>
  import('./plugins/study-buddy/StudyBuddyWidget').then((m) => ({ default: m.StudyBuddyWidget }))
);
const AIConfigModal = React.lazy(() =>
  import('./components/AIConfigModal').then((m) => ({ default: m.AIConfigModal }))
);
const SettingsModal = React.lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const ToolsInfoModal = React.lazy(() =>
  import('./components/ToolsInfoModal').then((m) => ({ default: m.ToolsInfoModal }))
);
const StudyModeModal = React.lazy(() =>
  import('./components/StudyModeModal').then((m) => ({ default: m.StudyModeModal }))
);
const SearchModal = React.lazy(() =>
  import('./components/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const TagManagerModal = React.lazy(() =>
  import('./components/TagManagerModal').then((m) => ({ default: m.TagManagerModal }))
);
const CustomPluginModal = React.lazy(() =>
  import('./plugins/custom/CustomPluginModal').then((m) => ({ default: m.CustomPluginModal }))
);
const SplitViewPlugin = React.lazy(() => import('./plugins/split-view/SplitViewPlugin'));

export default function App() {
  const aiProvider = useMemo(() => getAIProvider(), []);

  // Core workspace state
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [documents, setDocuments] = useState<LexiconDocument[]>([]);
  const [openDocIds, setOpenDocIds] = useState<string[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Panes & Resizable Splitters (Left = Flashcards Review & Create, Right = Optional Outline/Marks Drawer)
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(336);
  const [rightWidth, setRightWidth] = useState(340);
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('lexicon-split-ratio-v1'));
      if (Number.isFinite(saved) && saved >= 0.25 && saved <= 0.75) return saved;
    } catch {
      // ignore storage errors
    }
    return 0.5;
  });
  const docSpaceRef = useRef<HTMLDivElement>(null);
  const [splitDocId, setSplitDocId] = useState<string | null>(null);
  const [splitDocRequest, setSplitDocRequest] = useState<{ docId: string; nonce: number } | null>(
    null
  );
  const [focusedSplitPane, setFocusedSplitPane] = useState<'main' | 'split'>('main');
  const [sharedToolbarEl, setSharedToolbarEl] = useState<HTMLDivElement | null>(null);
  const [splitOrientation, setSplitOrientation] = useState<SplitOrientation>(() =>
    loadSplitOrientation()
  );
  const [zenMode, setZenMode] = useState(false);
  const [pdfToolsOpen, setPdfToolsOpen] = useState(false);
  const [rotationVersion, setRotationVersion] = useState(0);
  const [marginNoteVersion, setMarginNoteVersion] = useState(0);
  const [jumpHistory, setJumpHistory] = useState<JumpHistoryState>(() => createJumpHistory());
  const [inkRedoStack, setInkRedoStack] = useState<InkStrokeRecord[]>([]);
  const [companionTab, setCompanionTab] = useState<CompanionTab>('toc');
  const [flashcardTab, setFlashcardTab] = useState<FlashcardPanelTab>('review');

  // Modals & Drawers
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalTab, setAiModalTab] = useState<'local' | 'guide' | 'cloud'>('local');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toolsInfoOpen, setToolsInfoOpen] = useState(false);
  const [studyModeOpen, setStudyModeOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [enabledPlugins, setEnabledPlugins] = useState<Record<PluginId, boolean>>(() =>
    loadEnabledPlugins()
  );
  const [placements, setPlacements] = useState<PluginPlacementMap>(() => loadPluginPlacements());
  const [customPlugins, setCustomPlugins] = useState<CustomPluginDefinition[]>(() =>
    loadCustomPlugins()
  );
  const [customPluginModalOpen, setCustomPluginModalOpen] = useState(false);
  const [editingCustomPlugin, setEditingCustomPlugin] = useState<CustomPluginDefinition | null>(
    null
  );
  const [activePluginId, setActivePluginId] = useState<AnyPluginId | null>(null);
  const [allDeckCards, setAllDeckCards] = useState<FlashcardRecord[]>([]);

  useEffect(() => {
    applyCustomAppearance(loadCustomAppearance());
  }, []);

  // Per-document persisted study data
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [focusPins, setFocusPins] = useState<FocusPinRecord[]>([]);
  const [inkStrokes, setInkStrokes] = useState<InkStrokeRecord[]>([]);
  const [deckNotice, setDeckNotice] = useState<string | null>(null);
  const [requestedDragTool, setRequestedDragTool] = useState<'none' | 'snip-card' | 'ocr'>('none');
  const [requestedSnipMode, setRequestedSnipMode] = useState<'image' | 'occlusion' | 'excerpt'>('image');
  const [shortcutSignal, setShortcutSignal] = useState<{
    action: 'toggle-annotate' | 'toggle-crop' | 'toggle-dial';
    nonce: number;
  } | null>(null);
  const recordingShortcutRef = useRef(false);
  const [captureMode, setCaptureMode] = useState<CaptureMode>(() => {
    try {
      const saved = window.localStorage.getItem('lexicon-capture-mode');
      if (
        saved === 'excerpt' ||
        saved === 'annotate' ||
        saved === 'qa' ||
        saved === 'cloze' ||
        saved === 'image' ||
        saved === 'image-occlusion'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'qa';
  });

  const [flashcards, setFlashcards] = useState<FlashcardRecord[]>([]);
  const [savedDecks, setSavedDecks] = useState<string[]>(() => loadSavedDecks());
  const [lastUsedDeck, setLastUsedDeck] = useState<string>(() => loadLastUsedDeck());
  const [selectedDeck, setSelectedDeck] = useState<string>('all');
  const [cardDraft, setCardDraft] = useState<FlashcardDraft>(() => ({
    ...createEmptyDraft(1, 'qa'),
    deck: loadLastUsedDeck(),
  }));
  const [savedCardToast, setSavedCardToast] = useState<{
    cardId: string;
    batchIds?: string[];
    kind?: 'card' | 'excerpt';
    label: string;
    pageLabel: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [generatingDeck, setGeneratingDeck] = useState(false);

  // Guaranteed page jump + optional 2px bounding-box citation flash
  const [pageJumpRequest, setPageJumpRequest] = useState<PageJumpRequest | null>(null);

  // Local WebLLM / RAG state
  const [hasWebGPU, setHasWebGPU] = useState(false);
  const [loadedWebLLMModel, setLoadedWebLLMModel] = useState<string | null>(null);
  const [loadingWebLLM, setLoadingWebLLM] = useState(false);
  const [webllmProgress, setWebllmProgress] = useState<WebLLMProgress | null>(null);
  const [webllmError, setWebllmError] = useState<string | null>(null);
  const [indexedChunkCount, setIndexedChunkCount] = useState(0);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? null,
    [documents, activeDocId]
  );

  const openDocs = useMemo(
    () =>
      openDocIds
        .map((id) => documents.find((d) => d.id === id))
        .filter((d): d is LexiconDocument => Boolean(d)),
    [openDocIds, documents]
  );

  // Apply app chrome theme and PDF page theme independently to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-page-theme', settings.pageTheme);
  }, [settings.pageTheme]);

  const pendingSettingsRef = useRef<AppSettings | null>(null);
  const settingsSaveTimerRef = useRef<number | null>(null);
  const activeDocIdRef = useRef<string | null>(null);
  activeDocIdRef.current = activeDocId;

  const flushPendingSettings = useCallback(() => {
    if (settingsSaveTimerRef.current !== null) {
      window.clearTimeout(settingsSaveTimerRef.current);
      settingsSaveTimerRef.current = null;
    }
    const next = pendingSettingsRef.current;
    if (!next) return;
    pendingSettingsRef.current = null;
    saveSettings(next).catch(console.error);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    pendingSettingsRef.current = next;
    if (settingsSaveTimerRef.current !== null) {
      window.clearTimeout(settingsSaveTimerRef.current);
    }
    settingsSaveTimerRef.current = window.setTimeout(() => {
      flushPendingSettings();
    }, 220);
  }, [flushPendingSettings]);

  const syncRagIndex = useCallback(
    async (docs: LexiconDocument[]) => {
      try {
        const res = await aiProvider.indexAllDocuments(docs);
        setIndexedChunkCount(res.indexedCount);
      } catch (err) {
        console.error('RAG indexing error:', err);
      }
    },
    [aiProvider]
  );

  const seedDemoCorpus = useCallback(async (): Promise<LexiconDocument[]> => {
    const { generateSamplePdfs } = await import('./utils/samplePdfs');
    const samples = await generateSamplePdfs();
    const parsedDocs: LexiconDocument[] = [];
    for (const s of samples) {
      const blob = new Blob([s.buffer], { type: 'application/pdf' });
      const parsed = await parsePdfDocument(blob, {
        fileName: s.fileName,
        title: s.title,
        folder: s.folder,
      });
      await savePdfBlob(parsed.id, blob);
      await saveDocument(parsed);
      parsedDocs.push(parsed);
    }

    const primary = parsedDocs[0];
    if (primary) {
      const studyPage1 = primary.pages.find((p) => p.studyPageNumber === 1);
      const studyPage4 = primary.pages.find((p) => p.studyPageNumber === 4);
      const p1Para = studyPage1?.paragraphs.find((p) => !p.isHeading);
      const p4Para = studyPage4?.paragraphs.find((p) => !p.isHeading);

      // Seed 2 starter highlights so users can test selections right away (no default tags)
      if (studyPage1 && p1Para) {
        await saveHighlight({
          id: `seed-hl-1-${primary.id.slice(0, 6)}`,
          docId: primary.id,
          page: studyPage1.page,
          text: p1Para.text,
          color: 'yellow',
          rects: [p1Para.bbox],
          note: 'Core definition of Testing Effect',
          tags: [],
          createdAt: Date.now(),
        });
      }
      if (studyPage4 && p4Para) {
        await saveHighlight({
          id: `seed-hl-2-${primary.id.slice(0, 6)}`,
          docId: primary.id,
          page: studyPage4.page,
          text: p4Para.text,
          color: 'cyan',
          rects: [p4Para.bbox],
          note: 'SM-2 scheduling variables',
          tags: [],
          createdAt: Date.now() + 1,
        });
      }

      await saveFlashcard({
        id: `seed-fc-1-${primary.id.slice(0, 6)}`,
        docId: primary.id,
        page: studyPage1?.page ?? 4,
        type: 'cloze',
        front:
          'Active recall, operationally defined as the {{c1::Testing Effect}}, produces substantially stronger retention than passive re-reading.',
        back: 'Testing Effect',
        sourceQuote: p1Para?.text ?? '',
        bbox: p1Para?.bbox,
        tags: [],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: Date.now() - 1000,
        lastReviewedAt: null,
        createdAt: Date.now(),
      });
    }

    return parsedDocs;
  }, []);

  // Boot application locally & seamlessly upgrade pre-v3 outlines/front-matter offsets
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [savedSettings, gpuStatus] = await Promise.all([
          loadSettings(),
          aiProvider.checkWebGPU(),
        ]);
        if (!active) return;
        setSettings(savedSettings);
        setHasWebGPU(gpuStatus.hasWebGPU);
        setLoadedWebLLMModel(gpuStatus.loadedModelId);

        let docs = await getAllDocuments();

        // Upgrade legacy sample docs lacking Front Matter (Title + Acknowledgements + TOC)
        const hasLegacySamplesOnly =
          docs.length > 0 &&
          docs.every(
            (d) =>
              (d.fileName === 'Active_Recall_and_Synaptic_Consolidation.pdf' && d.pageCount < 9) ||
              (d.fileName === 'Neural_Attention_and_Working_Memory.pdf' && d.pageCount < 8)
          );

        if (docs.length === 0 || hasLegacySamplesOnly) {
          for (const legacy of docs) {
            await deleteDocument(legacy.id);
          }
          docs = await seedDemoCorpus();
        } else {
          let migrated = false;
          const upgraded: LexiconDocument[] = [];
          for (const d of docs) {
            const needsAlignment =
              d.pageOffset === undefined ||
              d.studyPageCount === undefined ||
              d.toc.some((t) => t.printedPage === undefined);
            const hasBodyText = d.pages.some(
              (p) => !p.isFrontMatter && p.paragraphs.length > 0
            );
            const needsConceptUpgrade =
              d.concepts.nodes.length > 24 ||
              (hasBodyText &&
                d.concepts.nodes.length > 0 &&
                d.concepts.nodes.every((n) => !n.excerpt));

            if (needsAlignment) {
              const aligned = alignOutlineAndStudyPages(d.pages, []);
              const fullConcepts = buildConceptGraphFromDocs([
                { id: d.id, title: d.title, pages: aligned.pages },
              ]);
              const nextDoc: LexiconDocument = {
                ...d,
                pages: aligned.pages,
                toc: aligned.toc,
                pageOffset: aligned.pageOffset,
                studyPageCount: aligned.studyPageCount,
                concepts: fullConcepts,
              };
              await saveDocument(nextDoc);
              upgraded.push(nextDoc);
              migrated = true;
            } else if (needsConceptUpgrade) {
              const fullConcepts = buildConceptGraphFromDocs([
                { id: d.id, title: d.title, pages: d.pages },
              ]);
              const nextDoc: LexiconDocument = {
                ...d,
                concepts: fullConcepts,
              };
              await saveDocument(nextDoc);
              upgraded.push(nextDoc);
              migrated = true;
            } else {
              upgraded.push(d);
            }
          }
          if (migrated) docs = upgraded;
        }

        if (!active) return;

        // One-time migration: strip legacy default system tags from existing IndexedDB records
        try {
          if (!window.localStorage.getItem('lexicon-tags-migrated-v1')) {
            const [allHl, allPins, allFc] = await Promise.all([
              getAllHighlights(),
              getAllFocusPins(),
              getAllFlashcards(),
            ]);
            for (const h of allHl) {
              const prev = h.tags ?? [];
              const next = stripLegacyDefaultTags(prev);
              if (next.length !== prev.length) {
                await saveHighlight({ ...h, tags: next });
              }
            }
            for (const p of allPins) {
              const prev = p.tags ?? [];
              const next = stripLegacyDefaultTags(prev);
              if (next.length !== prev.length) {
                await saveFocusPin({ ...p, tags: next });
              }
            }
            for (const c of allFc) {
              const prev = c.tags ?? [];
              const next = stripLegacyDefaultTags(prev);
              if (next.length !== prev.length) {
                await saveFlashcard({ ...c, tags: next });
              }
            }
            window.localStorage.setItem('lexicon-tags-migrated-v1', '1');
          }
        } catch {
          // ignore storage migration errors
        }

        if (!active) return;

        setDocuments(docs);
        getAllFlashcards()
          .then((all) => {
            if (active) setAllDeckCards(all);
          })
          .catch(() => {});
        for (const d of docs) {
          docLastPagesRef.current.set(d.id, d.lastPage || 1);
        }
        setOpenDocIds(docs.map((d) => d.id));
        if (docs[0]) {
          const firstStudySheet =
            docs[0].pages.find((p) => !p.isFrontMatter)?.page ?? docs[0].lastPage ?? 1;
          const initialPage = docs[0].lastPage || firstStudySheet;
          docLastPagesRef.current.set(docs[0].id, initialPage);
          setActiveDocId(docs[0].id);
          setCurrentPage(initialPage);
          if (initialPage > 1) {
            setPageJumpRequest({
              docId: docs[0].id,
              page: initialPage,
              flash: false,
              nonce: Date.now() + Math.random(),
            });
          }
        }
        if (savedSettings.aiEnabled) {
          syncRagIndex(docs).catch(() => {});
        }
      } catch (err) {
        console.error('Lexicon boot error:', err);
      } finally {
        if (active) setBooting(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [aiProvider, seedDemoCorpus, syncRagIndex]);

  useEffect(() => {
    if (window.innerWidth < 1024) setLeftPaneOpen(false);
    if (window.innerWidth < 768) setRightPaneOpen(false);
  }, []);

  // Load per-document highlights, focusPins, inkStrokes, and flashcards
  useEffect(() => {
    if (!activeDocId) {
      setHighlights([]);
      setFocusPins([]);
      setInkStrokes([]);
      setFlashcards([]);
      setDeckNotice(null);
      setCardDraft(createEmptyDraft(1, 'qa'));
      return;
    }
    let active = true;
    (async () => {
      const [hls, pins, strokes, fcs] = await Promise.all([
        getHighlightsByDoc(activeDocId),
        getFocusPinsByDoc(activeDocId),
        getInkStrokesByDoc(activeDocId),
        getFlashcardsByDoc(activeDocId),
      ]);
      if (!active) return;
      setHighlights(hls);
      setFocusPins(pins);
      setInkStrokes(strokes);
      setFlashcards(fcs);
      setDeckNotice(null);
      setCardDraft(createEmptyDraft(1, 'qa'));
    })();
    return () => {
      active = false;
    };
  }, [activeDocId]);

  // Automatic resumable whole-document background indexer for large PDFs (> 60 pages):
  // Streams every remaining page during idle slices so Concepts, dimensions, and per-page
  // text cover 100% of a 1,000+ page textbook with zero UI lag or memory spikes.
  const activeDocNeedsIndexing = Boolean(
    activeDoc && activeDoc.pageCount > 60 && activeDoc.indexingComplete === false
  );
  useEffect(() => {
    if (!activeDoc || !activeDocNeedsIndexing) return;
    const controller = new AbortController();
    const docSnapshot = activeDoc;

    const startTimer = window.setTimeout(() => {
      (async () => {
        try {
          const blob = await getPdfBlob(docSnapshot.id);
          if (!blob || controller.signal.aborted) return;
          await indexDocumentFullBackground({
            doc: docSnapshot,
            blob,
            signal: controller.signal,
            onProgress: (update) => {
              if (controller.signal.aborted) return;
              setDocuments((prev) =>
                prev.map((d) => {
                  if (d.id !== docSnapshot.id) return d;
                  return {
                    ...d,
                    indexedPageCount: update.indexedPageCount,
                    indexingComplete: update.indexingComplete,
                    concepts: update.concepts ?? d.concepts,
                    pages: update.updatedPages ?? d.pages,
                  };
                })
              );
            },
          });
        } catch (err) {
          if (!controller.signal.aborted) {
            console.error('Background whole-document indexing error:', err);
          }
        }
      })();
    }, 2000);

    return () => {
      window.clearTimeout(startTimer);
      controller.abort();
    };
  }, [activeDoc?.id, activeDocNeedsIndexing]);

  const docLastPagesRef = useRef<Map<string, number>>(new Map());
  const pendingLastPageRef = useRef<{ docId: string; page: number } | null>(null);
  const lastPageSaveTimerRef = useRef<number | null>(null);

  const flushPendingLastPage = useCallback(() => {
    if (lastPageSaveTimerRef.current !== null) {
      window.clearTimeout(lastPageSaveTimerRef.current);
      lastPageSaveTimerRef.current = null;
    }
    const pending = pendingLastPageRef.current;
    if (!pending) return;
    pendingLastPageRef.current = null;
    const { docId, page } = pending;
    docLastPagesRef.current.set(docId, page);
    setDocuments((prev) => {
      let changed = false;
      const next = prev.map((d) => {
        if (d.id === docId && d.lastPage !== page) {
          changed = true;
          return { ...d, lastPage: page };
        }
        return d;
      });
      return changed ? next : prev;
    });
    updateDocumentMeta(docId, { lastPage: page, lastOpenedAt: Date.now() }).catch(() => {});
  }, []);

  const lastRecordedPageRef = useRef<string>('');
  useEffect(() => {
    if (!activeDocId || !currentPage || currentPage < 1) return;
    const key = `${activeDocId}:${currentPage}`;
    if (lastRecordedPageRef.current === key) return;
    lastRecordedPageRef.current = key;
    recordPageVisit(activeDocId, currentPage);
    emitPluginEvent('page-changed', {
      docId: activeDocId,
      page: currentPage,
      pageCount: activeDoc?.pageCount ?? 0,
    });
  }, [activeDocId, currentPage, activeDoc?.pageCount]);

  useEffect(() => {
    return () => {
      flushPendingLastPage();
      flushPendingSettings();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [flushPendingLastPage, flushPendingSettings]);

  const showSavedToast = useCallback(
    (
      cardId: string,
      label: string,
      pageLabel: string,
      kind: 'card' | 'excerpt' = 'card',
      batchIds?: string[]
    ) => {
      setSavedCardToast({ cardId, batchIds, kind, label, pageLabel });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setSavedCardToast(null);
        toastTimerRef.current = null;
      }, 4500);
    },
    []
  );

  const handlePassivePageChange = useCallback(
    (page: number) => {
      setCurrentPage((prev) => (prev === page ? prev : page));
      const docId = activeDocIdRef.current;
      if (!docId) return;
      docLastPagesRef.current.set(docId, page);
      recordMaxPageVisited(docId, page);
      pendingLastPageRef.current = { docId, page };
      if (lastPageSaveTimerRef.current !== null) {
        window.clearTimeout(lastPageSaveTimerRef.current);
      }
      lastPageSaveTimerRef.current = window.setTimeout(() => {
        flushPendingLastPage();
      }, 900);
    },
    [flushPendingLastPage]
  );

  const handleJumpToTarget = useCallback(
    (
      target: { docId: string; page: number; bbox?: NormalizedRect; flash?: boolean },
      skipHistory = false
    ) => {
      if (!skipHistory && activeDocId) {
        setJumpHistory((prev) =>
          pushJumpEntry(prev, { docId: activeDocId, page: currentPage })
        );
      }
      if (activeDocId && activeDocId !== target.docId) {
        flushPendingLastPage();
      }
      docLastPagesRef.current.set(target.docId, target.page);
      if (!openDocIds.includes(target.docId)) {
        setOpenDocIds((prev) => [...prev, target.docId]);
      }
      if (activeDocId !== target.docId) {
        setActiveDocId(target.docId);
      }
      setLibraryOpen(false);
      setCurrentPage(target.page);
      setPageJumpRequest({
        docId: target.docId,
        page: target.page,
        bbox: target.bbox,
        flash: target.flash ?? Boolean(target.bbox),
        nonce: Date.now() + Math.random(),
      });
    },
    [activeDocId, currentPage, openDocIds, flushPendingLastPage]
  );

  const handleGoBackJump = useCallback(() => {
    const stepped = stepJumpHistory(jumpHistory, -1);
    if (!stepped.entry) return;
    setJumpHistory(stepped.nextState);
    handleJumpToTarget({ docId: stepped.entry.docId, page: stepped.entry.page, flash: false }, true);
  }, [jumpHistory, handleJumpToTarget]);

  const handleGoForwardJump = useCallback(() => {
    const stepped = stepJumpHistory(jumpHistory, 1);
    if (!stepped.entry) return;
    setJumpHistory(stepped.nextState);
    handleJumpToTarget({ docId: stepped.entry.docId, page: stepped.entry.page, flash: false }, true);
  }, [jumpHistory, handleJumpToTarget]);

  const handleExplicitPageJump = useCallback(
    (page: number) => {
      if (!activeDoc) return;
      const clamped = Math.max(1, Math.min(activeDoc.pageCount, page));
      handleJumpToTarget({ docId: activeDoc.id, page: clamped, flash: false });
    },
    [activeDoc, handleJumpToTarget]
  );

  const handleJumpToOutline = useCallback(
    (item: TocItem) => {
      if (!activeDoc) return;
      handleJumpToTarget({
        docId: activeDoc.id,
        page: item.page,
        bbox: item.bbox,
        flash: Boolean(item.bbox),
      });
    },
    [activeDoc, handleJumpToTarget]
  );

  const handleJumpToCitation = useCallback(
    (citation: CitationRef) => {
      handleJumpToTarget({
        docId: citation.docId,
        page: citation.page,
        bbox: citation.bbox,
        flash: true,
      });
    },
    [handleJumpToTarget]
  );

  const handleScanCurrentPageAsToc = async (kind: 'toc-page' | 'index-page') => {
    if (!activeDoc) return;
    let pageData =
      activeDoc.pages[currentPage - 1]?.page === currentPage
        ? activeDoc.pages[currentPage - 1]
        : activeDoc.pages.find((p) => p.page === currentPage);

    // Check persisted whole-document `pageTexts` first, then extract on-demand if not indexed yet
    if (!pageData || pageData.paragraphs.length === 0) {
      const stored = await getPageText(activeDoc.id, currentPage);
      if (stored && stored.paragraphs.length > 0) {
        pageData = {
          page: stored.page,
          width: stored.width,
          height: stored.height,
          fullText: stored.fullText,
          paragraphs: stored.paragraphs,
        };
      } else {
        const blob = await getPdfBlob(activeDoc.id);
        if (blob) {
          const task = await openPdfLoadingTask(blob);
          try {
            const pdf = await task.promise;
            pageData = await extractPageTextFromProxy(pdf, currentPage);
          } finally {
            await task.destroy().catch(() => {});
          }
        }
      }
    }
    if (!pageData) return;

    const parsed = parseTocOrIndexFromPage(pageData, activeDoc.pages, activeDoc.pageCount, kind);
    if (parsed.length === 0) return;

    const existingKeys = new Set(activeDoc.toc.map((t) => `${t.title.toLowerCase()}:${t.page}`));
    const merged = [
      ...activeDoc.toc,
      ...parsed.filter((p) => !existingKeys.has(`${p.title.toLowerCase()}:${p.page}`)),
    ];
    const updated = { ...activeDoc, toc: merged };
    await updateDocumentMeta(updated.id, { toc: merged });
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  // Tagged Selection / Region / Occlusion CRUD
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
      if (!activeDoc) return;
      const pinId = payload.id ?? `fp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const existing = focusPins.find((p) => p.id === pinId);
      const pin: FocusPinRecord = {
        id: pinId,
        docId: activeDoc.id,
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
        createdAt: existing?.createdAt ?? Date.now(),
      };
      setFocusPins((prev) => {
        const idx = prev.findIndex((p) => p.id === pin.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = pin;
          return next;
        }
        return [...prev, pin];
      });
      setDeckNotice(null);
      await saveFocusPin(pin);
    },
    [activeDoc, focusPins]
  );

  const handleRemoveFocusPin = useCallback(async (pinId: string) => {
    setFocusPins((prev) => prev.filter((p) => p.id !== pinId));
    setSavedCardToast((prev) => (prev && prev.cardId === pinId ? null : prev));
    await deleteFocusPin(pinId);
  }, []);

  const handleCreateExcerpt = useCallback(
    async (payload: {
      docId?: string;
      page: number;
      text: string;
      bbox?: NormalizedRect;
      imageDataUrl?: string;
      label?: string;
    }) => {
      const targetDoc =
        (payload.docId ? documents.find((d) => d.id === payload.docId) : activeDoc) ?? activeDoc;
      if (!targetDoc) return;
      const cleanText = payload.text.trim();
      const pageLabel = getStudyPageInfo(targetDoc, payload.page).label;
      const defaultLabel = cleanText
        ? cleanText.replace(/\s+/g, ' ').split(' ').slice(0, 7).join(' ')
        : `Excerpt (p. ${pageLabel})`;
      const pin: FocusPinRecord = {
        id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: targetDoc.id,
        kind: 'excerpt',
        label: payload.label?.trim() || defaultLabel,
        text: cleanText,
        page: payload.page,
        bbox: payload.bbox,
        tags: [],
        imageDataUrl: payload.imageDataUrl,
        createdAt: Date.now(),
      };
      await saveFocusPin(pin);
      if (targetDoc.id === activeDoc?.id) {
        setFocusPins((prev) => [...prev, pin]);
      }
      setDeckNotice(null);
      showSavedToast(pin.id, 'Excerpt saved', pageLabel, 'excerpt');
    },
    [activeDoc, documents, showSavedToast]
  );

  const handleTogglePinTag = async (pinId: string, tag: StudyTag) => {
    const existing = focusPins.find((p) => p.id === pinId);
    if (!existing) return;
    const nextTags = toggleCustomTag(existing.tags, tag);
    const updated: FocusPinRecord = { ...existing, tags: nextTags };
    setFocusPins((prev) => prev.map((p) => (p.id === pinId ? updated : p)));
    await saveFocusPin(updated);
  };

  // Stylus / Ink stroke persistence handlers with Redo history
  const handleSaveInkStroke = useCallback(async (stroke: InkStrokeRecord) => {
    setInkRedoStack([]);
    setInkStrokes((prev) => [...prev, stroke]);
    await saveInkStroke(stroke);
  }, []);

  const handleDeleteInkStroke = useCallback(
    async (id: string) => {
      const target = inkStrokes.find((s) => s.id === id);
      if (target) {
        setInkRedoStack((prev) => [...prev.slice(-39), target]);
      }
      setInkStrokes((prev) => prev.filter((s) => s.id !== id));
      await deleteInkStroke(id);
    },
    [inkStrokes]
  );

  const handleRedoInkStroke = useCallback(async () => {
    const last = inkRedoStack[inkRedoStack.length - 1];
    if (!last) return;
    setInkRedoStack((prev) => prev.slice(0, -1));
    setInkStrokes((prev) => [...prev, last]);
    await saveInkStroke(last);
  }, [inkRedoStack]);

  const handleClearInkPage = useCallback(
    async (page: number) => {
      if (!activeDoc) return;
      setInkStrokes((prev) => prev.filter((s) => s.page !== page));
      await clearInkStrokesOnPage(activeDoc.id, page);
    },
    [activeDoc]
  );

  /**
   * STRICT Highlights & Selections Resolver (used only when AI is turned on):
   */
  const resolveSelectionHits = useCallback((): { hits: RagSearchHit[]; label: string } => {
    if (!activeDoc) return { hits: [], label: 'No document' };

    const collected: RagSearchHit[] = [];
    const seenText = new Set<string>();
    const labelParts: string[] = [];

    const pushHit = (hit: RagSearchHit) => {
      const key = `${hit.page}:${hit.text.slice(0, 60).toLowerCase()}`;
      if (seenText.has(key)) return;
      seenText.add(key);
      collected.push(hit);
    };

    if (highlights.length > 0) {
      labelParts.push(`${highlights.length} highlight${highlights.length > 1 ? 's' : ''}`);
      for (const hl of highlights) {
        pushHit({
          id: `hl-hit-${hl.id}`,
          docId: activeDoc.id,
          docTitle: activeDoc.title,
          folder: activeDoc.folder,
          page: hl.page,
          paragraphId: hl.id,
          text: hl.text,
          bbox: hl.rects[0] ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
          score: 2,
        });
      }
    }

    if (focusPins.length > 0) {
      labelParts.push(`${focusPins.length} selection${focusPins.length > 1 ? 's' : ''}`);
      for (const pin of focusPins) {
        const chunks = pin.text.split(/\n{2,}/).filter((c) => c.trim().length > 18);
        if (chunks.length > 0) {
          chunks.forEach((chunk, idx) => {
            pushHit({
              id: `pin-${pin.id}-${idx}`,
              docId: activeDoc.id,
              docTitle: activeDoc.title,
              folder: activeDoc.folder,
              page: pin.page,
              paragraphId: `${pin.id}-${idx}`,
              text: chunk.trim(),
              bbox: pin.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
              score: 2,
            });
          });
        } else if (pin.text.trim().length > 0) {
          pushHit({
            id: `pin-${pin.id}`,
            docId: activeDoc.id,
            docTitle: activeDoc.title,
            folder: activeDoc.folder,
            page: pin.page,
            paragraphId: pin.id,
            text: pin.text,
            bbox: pin.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
            score: 2,
          });
        }
      }
    }

    return {
      hits: collected,
      label: labelParts.join(' + ') || 'No selections',
    };
  }, [activeDoc, highlights, focusPins]);

  // Stream-import local PDF files directly as disk-backed Blobs (supports 100 MB+ & 1,000+ page PDFs)
  const handleImportFiles = async (files: FileList | File[], targetFolder?: string) => {
    setImportingPdf(true);
    setImportError(null);
    setImportStatus('Preparing PDF import...');
    try {
      const folderName = targetFolder?.trim() || 'Library';
      const newlyAdded: LexiconDocument[] = [];
      for (const file of Array.from(files)) {
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') continue;
        const parsed = await parsePdfDocument(
          file,
          { fileName: file.name, folder: folderName },
          (msg) => setImportStatus(`${file.name}: ${msg}`)
        );
        setImportStatus(`Saving ${file.name} to local storage...`);
        await savePdfBlob(parsed.id, file);
        await saveDocument(parsed);
        newlyAdded.push(parsed);
      }
      if (newlyAdded.length > 0) {
        const refreshed = await getAllDocuments();
        setDocuments(refreshed);
        const firstNew = newlyAdded[0];
        setOpenDocIds((prev) => (prev.includes(firstNew.id) ? prev : [...prev, firstNew.id]));
        setActiveDocId(firstNew.id);
        setLibraryOpen(false);
        setCurrentPage(firstNew.lastPage || 1);
        setPageJumpRequest({
          docId: firstNew.id,
          page: firstNew.lastPage || 1,
          flash: false,
          nonce: Date.now() + Math.random(),
        });
        if (settings.aiEnabled) {
          syncRagIndex(refreshed).catch(() => {});
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota =
        /quota|storage|disk|space/i.test(msg) ||
        (err instanceof DOMException && err.name === 'QuotaExceededError');
      setImportError(
        isQuota
          ? 'Browser storage quota exceeded. Remove an older PDF from the Library and try importing again.'
          : `Failed to import PDF: ${msg}`
      );
      console.error('PDF import error:', err);
    } finally {
      setImportingPdf(false);
      setImportStatus(null);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    docLastPagesRef.current.delete(docId);
    if (pendingLastPageRef.current?.docId === docId) {
      pendingLastPageRef.current = null;
      if (lastPageSaveTimerRef.current !== null) {
        window.clearTimeout(lastPageSaveTimerRef.current);
        lastPageSaveTimerRef.current = null;
      }
    }
    await deleteDocument(docId);
    invalidateDocumentSearchCache();
    const refreshed = await getAllDocuments();
    setDocuments(refreshed);
    setOpenDocIds((prev) => prev.filter((id) => id !== docId));
    if (activeDocId === docId) {
      setActiveDocId(refreshed[0]?.id ?? null);
      setCurrentPage(refreshed[0]?.lastPage ?? 1);
    }
    if (refreshed.length === 0 && activePluginId === 'split-view') {
      setActivePluginId(null);
      setSplitDocId(null);
    } else if (splitDocId === docId) {
      setSplitDocId(refreshed[0]?.id ?? null);
    }
    if (settings.aiEnabled) {
      await syncRagIndex(refreshed);
    }
  };

  // Highlight CRUD with Study Tags
  const handleCreateHighlight = async (payload: {
    page: number;
    text: string;
    color: HighlightColor;
    rects: NormalizedRect[];
    tags?: StudyTag[];
    note?: string;
  }) => {
    if (!activeDoc) return;
    const hl: HighlightRecord = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docId: activeDoc.id,
      page: payload.page,
      text: payload.text,
      color: payload.color,
      rects: payload.rects,
      note: payload.note?.trim() ?? '',
      tags: payload.tags ?? [],
      createdAt: Date.now(),
    };
    await saveHighlight(hl);
    setHighlights((prev) => [...prev, hl].sort((a, b) => a.page - b.page));
    setDeckNotice(null);
  };

  const handleDeleteHighlight = useCallback(async (id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
    await deleteHighlight(id);
  }, []);

  const handleUpdateHighlightNote = async (id: string, note: string) => {
    const existing = highlights.find((h) => h.id === id);
    if (!existing) return;
    const updated = { ...existing, note };
    setHighlights((prev) => prev.map((h) => (h.id === id ? updated : h)));
    await saveHighlight(updated);
  };

  const handleToggleHighlightTag = async (id: string, tag: StudyTag) => {
    const existing = highlights.find((h) => h.id === id);
    if (!existing) return;
    const nextTags = toggleCustomTag(existing.tags, tag);
    const updated: HighlightRecord = { ...existing, tags: nextTags };
    setHighlights((prev) => prev.map((h) => (h.id === id ? updated : h)));
    await saveHighlight(updated);
  };

  // Integrated Selection Tool AI Query (Explain, Summarize, or Custom Question grounded strictly in the selection)
  const handleSelectionAiQuery = useCallback(
    async (payload: {
      text: string;
      page: number;
      mode: 'explain' | 'summarize' | 'ask';
      question?: string;
      bbox?: NormalizedRect;
    }): Promise<{ content: string; engineLabel: string }> => {
      if (!activeDoc) return { content: 'No active document.', engineLabel: 'System' };
      const pLabel = getStudyPageInfo(activeDoc, payload.page).label;
      const selectionHit: RagSearchHit = {
        id: `sel-${Date.now()}`,
        docId: activeDoc.id,
        docTitle: activeDoc.title,
        folder: activeDoc.folder,
        page: payload.page,
        paragraphId: `sel-p-${payload.page}`,
        text: payload.text,
        bbox: payload.bbox ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
        score: 3,
      };

      const prompt =
        payload.mode === 'explain'
          ? `Explain this selected passage from page ${pLabel} clearly and concisely for active study:\n"${payload.text}"`
          : payload.mode === 'summarize'
          ? `Give a high-yield bulleted summary of this selected passage from page ${pLabel}:\n"${payload.text}"`
          : `${payload.question || 'Explain this selection'}\n\nSelected excerpt [p. ${pLabel}]: "${payload.text}"`;

      const reply = await aiProvider.answerQuery({
        prompt,
        scope: 'page',
        doc: activeDoc,
        page: payload.page,
        depth: settings.explanationDepth,
        socratic: settings.socraticMode,
        cloudByok: settings.cloudByok,
        focusHits: [selectionHit],
      });
      return { content: reply.content, engineLabel: reply.engineLabel };
    },
    [activeDoc, aiProvider, settings.explanationDepth, settings.socraticMode, settings.cloudByok]
  );

  // Integrated Selection Tool AI -> Generate Flashcard directly into Left Recall Panel
  const handleSelectionAiMakeCard = useCallback(
    async (payload: {
      text: string;
      page: number;
      rects: NormalizedRect[];
    }): Promise<number> => {
      if (!activeDoc) return 0;
      const hit: RagSearchHit = {
        id: `sel-card-${Date.now()}`,
        docId: activeDoc.id,
        docTitle: activeDoc.title,
        folder: activeDoc.folder,
        page: payload.page,
        paragraphId: `sel-card-p-${payload.page}`,
        text: payload.text,
        bbox: payload.rects[0] ?? { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
        score: 3,
      };
      const items = await aiProvider.generateClozeFlashcards({
        doc: activeDoc,
        page: payload.page,
        scope: 'page',
        count: 1,
        focusHits: [hit],
        strictSelectionsOnly: true,
      });

      const now = Date.now();
      const created: FlashcardRecord[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const card: FlashcardRecord = {
          id: `fc-sel-${now}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page: it.page,
          type: 'cloze',
          front: it.front,
          back: it.back,
          sourceQuote: it.sourceQuote || payload.text,
          bbox: payload.rects[0] ?? it.bbox,
          tags: [],
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000 + i,
          lastReviewedAt: null,
          createdAt: now + i,
        };
        await saveFlashcard(card);
        created.push(card);
      }

      if (created.length > 0) {
        setFlashcards((prev) => [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate));
        const pLabel = getStudyPageInfo(activeDoc, created[0].page).label;
        showSavedToast(created[0].id, 'AI Cloze card', pLabel);
      }
      return created.length;
    },
    [activeDoc, aiProvider, showSavedToast]
  );

  const activeDeckPath = useMemo(() => {
    if (selectedDeck === 'all' || selectedDeck === DEFAULT_DECK_FILTER) return undefined;
    return normalizeDeckPath(selectedDeck) || undefined;
  }, [selectedDeck]);

  const appendCardToState = useCallback((card: FlashcardRecord) => {
    setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
    setAllDeckCards((prev) =>
      prev.length > 0 ? [card, ...prev].sort((a, b) => a.dueDate - b.dueDate) : prev
    );
  }, []);

  // Streamlined, zero-interruption Front / Back text capture:
  // Tap Front on one passage, keep reading, tap Back on the answer -> auto-saves unified Card!
  const handleCaptureTextToFront = useCallback(
    async (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.trim();
      if (!clean) return;

      const hasStagedBack =
        !cardDraft.editingCardId &&
        (cardDraft.back.trim().length > 0 ||
          Boolean(cardDraft.backImageDataUrl) ||
          (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back'));

      if (hasStagedBack) {
        const isLegacyBackImage =
          Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back';
        const deck = normalizeDeckPath(cardDraft.deck) || activeDeckPath;
        const now = Date.now();
        const card: FlashcardRecord = {
          id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page,
          type: 'qa',
          front: clean,
          back: cardDraft.back.trim(),
          sourceQuote: clean,
          bbox: rects[0] ?? cardDraft.bbox,
          imageDataUrl: isLegacyBackImage ? undefined : cardDraft.imageDataUrl,
          imageSide: !isLegacyBackImage && cardDraft.imageDataUrl ? 'front' : undefined,
          backImageDataUrl:
            cardDraft.backImageDataUrl || (isLegacyBackImage ? cardDraft.imageDataUrl : undefined),
          tags: cardDraft.tags ?? [],
          deck,
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000,
          lastReviewedAt: null,
          createdAt: now,
        };
        await saveFlashcard(card);
        if (deck) {
          setSavedDecks(addSavedDeck(deck));
          setLastUsedDeck(saveLastUsedDeck(deck));
        }
        appendCardToState(card);
        setCardDraft({ ...createEmptyDraft(page, 'qa'), deck: deck ?? lastUsedDeck });
        showSavedToast(card.id, 'Card', getStudyPageInfo(activeDoc, page).label);
        return;
      }

      setCardDraft((prev) => ({
        ...prev,
        type: 'qa',
        front: clean,
        sourceQuote: prev.sourceQuote || clean,
        page,
        bbox: rects[0] ?? prev.bbox,
      }));
    },
    [activeDeckPath, activeDoc, appendCardToState, cardDraft, showSavedToast]
  );

  const handleCaptureTextToBack = useCallback(
    async (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.trim();
      if (!clean) return;

      const hasStagedFront =
        !cardDraft.editingCardId &&
        (cardDraft.front.trim().length > 0 ||
          (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide !== 'back'));

      if (hasStagedFront) {
        const hasFrontImage = Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide !== 'back';
        const deck = normalizeDeckPath(cardDraft.deck) || activeDeckPath;
        const now = Date.now();
        const targetPage = cardDraft.page || page;
        const card: FlashcardRecord = {
          id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page: targetPage,
          type: 'qa',
          front: cardDraft.front.trim(),
          back: clean,
          sourceQuote: cardDraft.sourceQuote || clean,
          bbox: cardDraft.bbox ?? rects[0],
          imageDataUrl: hasFrontImage ? cardDraft.imageDataUrl : undefined,
          imageSide: hasFrontImage ? 'front' : undefined,
          backImageDataUrl: cardDraft.backImageDataUrl,
          tags: cardDraft.tags ?? [],
          deck,
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000,
          lastReviewedAt: null,
          createdAt: now,
        };
        await saveFlashcard(card);
        if (deck) {
          setSavedDecks(addSavedDeck(deck));
          setLastUsedDeck(saveLastUsedDeck(deck));
        }
        appendCardToState(card);
        setCardDraft({ ...createEmptyDraft(page, 'qa'), deck: deck ?? lastUsedDeck });
        showSavedToast(card.id, 'Card', getStudyPageInfo(activeDoc, targetPage).label);
        return;
      }

      setCardDraft((prev) => ({
        ...prev,
        type: 'qa',
        back: clean,
        sourceQuote: prev.sourceQuote || clean,
        page,
        bbox: prev.bbox ?? rects[0],
      }));
    },
    [activeDeckPath, activeDoc, appendCardToState, cardDraft, showSavedToast]
  );

  // Open the editable Cloze composer pre-filled with the exact selected text (no blind auto-blank)
  const handleQuickClozeFromSelection = useCallback(
    (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.replace(/\s+/g, ' ').trim();
      if (!clean) return;

      setCardDraft({
        ...createEmptyDraft(page, 'cloze'),
        front: clean,
        back: '',
        sourceQuote: clean,
        page,
        bbox: rects[0],
        deck: activeDeckPath ?? lastUsedDeck,
      });
      setFlashcardTab('create');
      setLeftPaneOpen(true);
    },
    [activeDeckPath, activeDoc, lastUsedDeck]
  );

  // Save snipped image directly as a unified Card (front or back image) without interrupting reading
  const handleCreateImageCard = useCallback(
    async (payload: {
      docId?: string;
      page: number;
      front: string;
      back: string;
      sourceQuote: string;
      bbox: NormalizedRect;
      imageDataUrl: string;
      imageSide: 'front' | 'back';
      tags?: StudyTag[];
    }) => {
      const targetDoc =
        (payload.docId ? documents.find((d) => d.id === payload.docId) : activeDoc) ?? activeDoc;
      if (!targetDoc) return;
      const now = Date.now();
      const isBack = payload.imageSide === 'back';
      const card: FlashcardRecord = {
        id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: targetDoc.id,
        page: payload.page,
        type: 'qa',
        front: payload.front.trim(),
        back: payload.back.trim(),
        sourceQuote: payload.sourceQuote || payload.front || payload.back,
        bbox: payload.bbox,
        imageDataUrl: isBack ? undefined : payload.imageDataUrl,
        imageSide: isBack ? undefined : 'front',
        backImageDataUrl: isBack ? payload.imageDataUrl : undefined,
        tags: payload.tags ?? [],
        deck: activeDeckPath,
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      };
      await saveFlashcard(card);
      appendCardToState(card);
      showSavedToast(card.id, 'Card', getStudyPageInfo(targetDoc, payload.page).label);
    },
    [activeDeckPath, activeDoc, documents, appendCardToState, showSavedToast]
  );

  // Save a local medical lookup definition directly as a unified front/back card
  const handleQuickCreateLookupCard = useCallback(
    async (payload: {
      docId?: string;
      page: number;
      front: string;
      back: string;
      sourceQuote: string;
      bbox?: NormalizedRect;
    }) => {
      const targetDoc =
        (payload.docId ? documents.find((d) => d.id === payload.docId) : activeDoc) ?? activeDoc;
      if (!targetDoc) return;
      const now = Date.now();
      const card: FlashcardRecord = {
        id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: targetDoc.id,
        page: payload.page,
        type: 'qa',
        front: payload.front.trim(),
        back: payload.back.trim(),
        sourceQuote: payload.sourceQuote || payload.front,
        bbox: payload.bbox,
        tags: [],
        deck: activeDeckPath,
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      };
      await saveFlashcard(card);
      appendCardToState(card);
      showSavedToast(card.id, 'Card', getStudyPageInfo(targetDoc, payload.page).label);
    },
    [activeDeckPath, activeDoc, documents, appendCardToState, showSavedToast]
  );

  // Attach snipped PDF image into active Create draft (Front or Back)
  const handleAttachSnipToDraft = useCallback(
    (payload: {
      side: 'front' | 'back';
      page: number;
      bbox: NormalizedRect;
      imageDataUrl: string;
      text: string;
    }) => {
      setCardDraft((prev) => {
        if (prev.type === 'qa' || prev.type === 'image') {
          return {
            ...prev,
            type: 'qa',
            ...(payload.side === 'back'
              ? { backImageDataUrl: payload.imageDataUrl }
              : { imageDataUrl: payload.imageDataUrl, imageSide: 'front' as const }),
            page: payload.page,
            bbox: payload.bbox,
            sourceQuote: prev.sourceQuote || payload.text,
          };
        }
        if (prev.type === 'cloze') {
          return {
            ...prev,
            imageDataUrl: payload.imageDataUrl,
            imageSide: payload.side,
            page: payload.page,
            bbox: payload.bbox,
            sourceQuote: prev.sourceQuote || payload.text,
          };
        }
        return {
          ...prev,
          type: 'image-occlusion',
          imageDataUrl: payload.imageDataUrl,
          imageSide: payload.side,
          page: payload.page,
          bbox: payload.bbox,
          sourceQuote: prev.sourceQuote || payload.text,
        };
      });
    },
    []
  );

  // Direct Image Occlusion Flashcard Creator (true isolated cards in Hide 1, grouped buckets supported)
  const handleCreateOcclusionCard = useCallback(
    async (payload: {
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
    }) => {
      const targetDoc =
        (payload.docId ? documents.find((d) => d.id === payload.docId) : activeDoc) ?? activeDoc;
      if (!targetDoc || payload.occlusionRects.length === 0) return;
      const mode: OcclusionMode = payload.occlusionMode ?? 'hide-one-guess-one';
      const studyLabel = getStudyPageInfo(targetDoc, payload.page).label;
      const title = payload.label.trim() || `Occluded diagram (p. ${studyLabel})`;
      const generalNote = payload.text.trim();

      const created = buildOcclusionCards({
        docId: targetDoc.id,
        page: payload.page,
        title,
        generalNote,
        sourceQuote: generalNote || title,
        bbox: payload.bbox,
        imageDataUrl: payload.imageDataUrl,
        rects: payload.occlusionRects,
        labels: payload.occlusionLabels,
        groups: payload.occlusionGroups,
        mode,
        sourcePinId: payload.sourcePinId,
        tags: payload.tags,
        deck: activeDeckPath,
      });

      for (const c of created) {
        await saveFlashcard(c);
      }
      if (targetDoc.id === activeDoc?.id) {
        setFlashcards((prev) => [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate));
      }
      setAllDeckCards((prev) =>
        prev.length > 0 ? [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate) : prev
      );
      showSavedToast(
        created[0].id,
        created.length > 1
          ? `${created.length} occlusion cards`
          : `Occlusion card (${created[0].occlusionRects?.length ?? 0} mask${(created[0].occlusionRects?.length ?? 0) === 1 ? '' : 's'})`,
        studyLabel,
        'card',
        created.map((c) => c.id)
      );
    },
    [activeDeckPath, activeDoc, documents, showSavedToast]
  );

  // Save or update card from LeftSidebar Create/Edit composer
  const handleSaveDraft = useCallback(
    async (draft: FlashcardDraft) => {
      if (!activeDoc) return;
      const now = Date.now();
      const existing = draft.editingCardId
        ? flashcards.find((c) => c.id === draft.editingCardId) ??
          allDeckCards.find((c) => c.id === draft.editingCardId)
        : undefined;
      const targetDocId = existing?.docId ?? activeDoc.id;

      const resolvedType = draft.type === 'image' ? 'qa' : draft.type;
      const cleanDeck = normalizeDeckPath(draft.deck);
      if (cleanDeck) {
        setSavedDecks(addSavedDeck(cleanDeck));
        setLastUsedDeck(saveLastUsedDeck(cleanDeck));
      } else if (!existing) {
        setLastUsedDeck(saveLastUsedDeck(''));
      }

      let front = draft.front.trim();
      let back = draft.back.trim();

      if (resolvedType === 'cloze') {
        const answers = extractClozeAnswers(front);
        if (!back && answers.length > 0) back = answers.join(' · ');
      } else if (resolvedType === 'image-occlusion') {
        if (!front) front = `Occluded diagram (p. ${getStudyPageInfo(activeDoc, draft.page || currentPage).label})`;
      }

      // New occlusion creation uses buildOcclusionCards (isolated Hide 1 + optional grouping)
      if (!existing && resolvedType === 'image-occlusion' && draft.occlusionRects.length > 0) {
        const created = buildOcclusionCards({
          docId: activeDoc.id,
          page: draft.page || currentPage,
          title: front,
          generalNote: back,
          sourceQuote: draft.sourceQuote || front || back,
          bbox: draft.bbox,
          imageDataUrl: draft.imageDataUrl,
          rects: draft.occlusionRects,
          labels: draft.occlusionLabels,
          groups: draft.occlusionGroups,
          mode: draft.occlusionMode,
          tags: draft.tags,
          deck: cleanDeck || undefined,
          now,
        });
        for (const c of created) {
          await saveFlashcard(c);
        }
        setFlashcards((prev) => [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate));
        setAllDeckCards((prev) =>
          prev.length > 0 ? [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate) : prev
        );
        setCardDraft({ ...createEmptyDraft(currentPage, resolvedType), deck: cleanDeck });
        showSavedToast(
          created[0].id,
          created.length > 1 ? `${created.length} occlusion cards` : 'Occlusion card',
          getStudyPageInfo(activeDoc, created[0].page).label,
          'card',
          created.map((c) => c.id)
        );
        return;
      }

      const safeTargets =
        resolvedType === 'image-occlusion' && draft.occlusionMode !== 'all-at-once'
          ? (draft.occlusionTargetIndices?.length
              ? draft.occlusionTargetIndices
              : draft.occlusionTargetIndex !== undefined
              ? [draft.occlusionTargetIndex]
              : draft.occlusionRects.length > 0
              ? [0]
              : []
            ).filter((i) => i >= 0 && i < draft.occlusionRects.length)
          : [];

      const safeTargetIdx = safeTargets[0];

      const card: FlashcardRecord = {
        id: existing?.id ?? `fc-${resolvedType}-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: targetDocId,
        page: draft.page || currentPage,
        type: resolvedType,
        front,
        back,
        sourceQuote: draft.sourceQuote || front || back,
        bbox: draft.bbox,
        imageDataUrl: draft.imageDataUrl,
        imageSide: draft.imageDataUrl
          ? resolvedType === 'qa'
            ? 'front'
            : draft.imageSide
          : undefined,
        backImageDataUrl: resolvedType === 'qa' ? draft.backImageDataUrl : undefined,
        occlusionRects: resolvedType === 'image-occlusion' ? draft.occlusionRects : undefined,
        occlusionMode: resolvedType === 'image-occlusion' ? draft.occlusionMode : undefined,
        occlusionTargetIndex: safeTargetIdx,
        occlusionTargetIndices:
          resolvedType === 'image-occlusion' && safeTargets.length > 0
            ? safeTargets
            : undefined,
        occlusionLabels:
          resolvedType === 'image-occlusion' ? draft.occlusionLabels : undefined,
        occlusionGroups:
          resolvedType === 'image-occlusion'
            ? normalizeOcclusionGroups(draft.occlusionRects.length, draft.occlusionGroups)
            : undefined,
        occlusionGroupId: existing?.occlusionGroupId,
        sourcePinId: existing?.sourcePinId,
        tags: draft.tags ?? [],
        deck: cleanDeck || undefined,
        interval: existing?.interval ?? 1,
        repetitions: existing?.repetitions ?? 0,
        easeFactor: existing?.easeFactor ?? 2.5,
        dueDate: existing?.dueDate ?? now - 1000,
        lastReviewedAt: existing?.lastReviewedAt ?? null,
        createdAt: existing?.createdAt ?? now,
      };

      await saveFlashcard(card);
      if (targetDocId === activeDoc.id) {
        setFlashcards((prev) => {
          const filtered = prev.filter((c) => c.id !== card.id);
          return [card, ...filtered].sort((a, b) => a.dueDate - b.dueDate);
        });
      }
      setAllDeckCards((prev) => {
        if (prev.length === 0) return prev;
        const filtered = prev.filter((c) => c.id !== card.id);
        return [card, ...filtered].sort((a, b) => a.dueDate - b.dueDate);
      });
      setCardDraft({
        ...createEmptyDraft(currentPage, resolvedType),
        deck: existing ? lastUsedDeck : cleanDeck,
      });
      if (existing) {
        setFlashcardTab('review');
      }
      const typeLabel =
        resolvedType === 'cloze'
          ? 'Cloze card'
          : resolvedType === 'image-occlusion'
          ? 'Occlusion card'
          : 'Card';
      showSavedToast(
        card.id,
        existing ? `Updated ${typeLabel}` : typeLabel,
        getStudyPageInfo(activeDoc, card.page).label
      );
    },
    [activeDoc, allDeckCards, currentPage, flashcards, showSavedToast]
  );

  const handleStartEditCard = useCallback((card: FlashcardRecord) => {
    // Open legacy 'image' cards in the unified Front/Back 'qa' Card composer
    const composerType: ComposerCardType =
      card.type === 'cloze'
        ? 'cloze'
        : card.type === 'image-occlusion'
        ? 'image-occlusion'
        : 'qa';
    const isLegacyBackImage = card.type === 'image' && card.imageSide === 'back';
    const targets = getCardTargetIndices(card);
    setCardDraft({
      editingCardId: card.id,
      type: composerType,
      front: card.front,
      back: card.back,
      sourceQuote: card.sourceQuote,
      page: card.page,
      bbox: card.bbox,
      imageDataUrl: isLegacyBackImage ? undefined : card.imageDataUrl,
      imageSide: isLegacyBackImage ? 'front' : card.imageSide ?? 'front',
      backImageDataUrl: isLegacyBackImage ? card.imageDataUrl : card.backImageDataUrl,
      occlusionRects: card.occlusionRects ?? [],
      occlusionLabels: card.occlusionLabels ?? [],
      occlusionGroups: normalizeOcclusionGroups(
        card.occlusionRects?.length ?? 0,
        card.occlusionGroups
      ),
      occlusionMode:
        card.occlusionMode ?? (targets.length > 0 ? 'hide-one-guess-one' : 'all-at-once'),
      occlusionTargetIndex: targets[0],
      occlusionTargetIndices: targets,
      tags: card.tags ? [...card.tags] : [],
      deck: card.deck ?? '',
    });
    setLeftPaneOpen(true);
    setFlashcardTab('create');
  }, []);

  const handleEditSavedCard = useCallback(
    (cardId: string) => {
      if (savedCardToast?.kind === 'excerpt' && savedCardToast.cardId === cardId) {
        setSavedCardToast(null);
        setRightPaneOpen(true);
        setCompanionTab('highlights');
        return;
      }
      const target = flashcards.find((c) => c.id === cardId);
      if (target) {
        setSavedCardToast(null);
        handleStartEditCard(target);
      }
    },
    [flashcards, handleStartEditCard, savedCardToast]
  );

  const handleRequestPdfSnip = useCallback((mode: 'image' | 'occlusion' | 'excerpt') => {
    setRequestedSnipMode(mode);
    setRequestedDragTool('snip-card');
  }, []);

  const handleSelectCaptureMode = useCallback(
    (nextMode: CaptureMode, opts?: { activateSnip?: boolean }) => {
      const shouldActivateSnip = opts?.activateSnip !== false;
      setCaptureMode(nextMode);
      try {
        window.localStorage.setItem('lexicon-capture-mode', nextMode);
      } catch {
        // ignore storage errors
      }
      if (nextMode === 'image') {
        setRequestedSnipMode('image');
        setRequestedDragTool(shouldActivateSnip ? 'snip-card' : 'none');
        setCardDraft((prev) => (prev.editingCardId ? prev : { ...prev, type: 'image' }));
      } else if (nextMode === 'image-occlusion') {
        setRequestedSnipMode('occlusion');
        setRequestedDragTool(shouldActivateSnip ? 'snip-card' : 'none');
        setCardDraft((prev) => (prev.editingCardId ? prev : { ...prev, type: 'image-occlusion' }));
      } else if (nextMode === 'excerpt') {
        setRequestedSnipMode('excerpt');
        setRequestedDragTool('none');
      } else if (nextMode === 'annotate') {
        setRequestedDragTool('none');
      } else {
        setRequestedDragTool('none');
        setCardDraft((prev) => (prev.editingCardId ? prev : { ...prev, type: nextMode }));
      }
    },
    []
  );

  // Optional AI Cloze generator from marked highlights (visible ONLY when aiEnabled is ON)
  const handleGenerateAiCloze = async () => {
    if (!activeDoc) return;
    setDeckNotice(null);

    const { hits } = resolveSelectionHits();
    if (hits.length === 0) {
      setDeckNotice('Highlight text or save a region on the PDF first so AI can build cards from your marks.');
      return;
    }

    setGeneratingDeck(true);
    try {
      const items = await aiProvider.generateClozeFlashcards({
        doc: activeDoc,
        page: currentPage,
        scope: 'page',
        count: Math.min(5, Math.max(1, hits.length)),
        focusHits: hits,
        strictSelectionsOnly: true,
      });
      const now = Date.now();
      const created: FlashcardRecord[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const card: FlashcardRecord = {
          id: `fc-${now}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page: it.page,
          type: 'cloze',
          front: it.front,
          back: it.back,
          sourceQuote: it.sourceQuote,
          bbox: it.bbox,
          tags: [],
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000 + i,
          lastReviewedAt: null,
          createdAt: now + i,
        };
        await saveFlashcard(card);
        created.push(card);
      }
      setFlashcards((prev) => [...created, ...prev].sort((a, b) => a.dueDate - b.dueDate));
      setDeckNotice(
        `Generated ${created.length} flashcard${created.length === 1 ? '' : 's'} from ${hits.length} marked selection${hits.length === 1 ? '' : 's'}.`
      );
    } finally {
      setGeneratingDeck(false);
    }
  };

  const loadAllStudyCards = useCallback(async () => {
    const all = await getAllFlashcards();
    setAllDeckCards(all);
  }, []);

  const handleOpenStudyMode = useCallback(() => {
    loadAllStudyCards().catch(() => {});
    setStudyModeOpen(true);
  }, [loadAllStudyCards]);

  const handleRateFlashcard = useCallback(
    async (cardId: string, rating: SrsRating) => {
      const card =
        flashcards.find((c) => c.id === cardId) ??
        allDeckCards.find((c) => c.id === cardId);
      if (!card) return;
      const nextStats = calculateSM2(card, rating);
      const updated: FlashcardRecord = {
        ...card,
        ...nextStats,
        lastReviewedAt: Date.now(),
      };
      await saveFlashcard(updated);
      recordCardReview();
      recordReviewRating(rating);
      recordCardLapse(cardId, rating);
      emitPluginEvent('card-reviewed', { cardId, rating, ts: Date.now() });
      setFlashcards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? updated : c)).sort((a, b) => a.dueDate - b.dueDate)
          : prev
      );
      setAllDeckCards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? updated : c)).sort((a, b) => a.dueDate - b.dueDate)
          : prev
      );
    },
    [allDeckCards, flashcards]
  );

  const handleToggleCardTag = useCallback(
    async (cardId: string, tag: StudyTag) => {
      const card =
        flashcards.find((c) => c.id === cardId) ??
        allDeckCards.find((c) => c.id === cardId);
      if (!card) return;
      const nextTags = toggleCustomTag(card.tags, tag);
      const updated: FlashcardRecord = { ...card, tags: nextTags };
      setFlashcards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? updated : c))
          : prev
      );
      setAllDeckCards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? updated : c))
          : prev
      );
      await saveFlashcard(updated);
    },
    [allDeckCards, flashcards]
  );

  const workspaceTags = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    for (const h of highlights) for (const t of h.tags ?? []) add(t);
    for (const p of focusPins) for (const t of p.tags ?? []) add(t);
    for (const c of flashcards) for (const t of c.tags ?? []) add(t);
    for (const c of allDeckCards) for (const t of c.tags ?? []) add(t);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [highlights, focusPins, flashcards, allDeckCards]);

  const handleIsolateOcclusionCard = useCallback(
    async (cardId: string) => {
      const card =
        flashcards.find((c) => c.id === cardId) ??
        allDeckCards.find((c) => c.id === cardId);
      if (!card) return;
      const isolated = isolateOcclusionCard(card);
      if (!isolated) return;
      await saveFlashcard(isolated);
      setFlashcards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? isolated : c))
          : prev
      );
      setAllDeckCards((prev) =>
        prev.some((c) => c.id === cardId)
          ? prev.map((c) => (c.id === cardId ? isolated : c))
          : prev
      );
      const sourceDoc = documents.find((d) => d.id === isolated.docId);
      showSavedToast(
        isolated.id,
        'Isolated target mask',
        getStudyPageInfo(sourceDoc ?? null, isolated.page).label
      );
    },
    [allDeckCards, documents, flashcards, showSavedToast]
  );

  const handleSplitOcclusionCard = useCallback(
    async (cardId: string) => {
      const card =
        flashcards.find((c) => c.id === cardId) ??
        allDeckCards.find((c) => c.id === cardId);
      if (!card) return;
      const splits = splitOcclusionCard(card);
      if (splits.length <= 1) return;
      await deleteFlashcard(cardId);
      for (const s of splits) {
        await saveFlashcard(s);
      }
      if (card.docId === activeDocId) {
        setFlashcards((prev) =>
          [...splits, ...prev.filter((c) => c.id !== cardId)].sort((a, b) => a.dueDate - b.dueDate)
        );
      }
      setAllDeckCards((prev) =>
        prev.length > 0
          ? [...splits, ...prev.filter((c) => c.id !== cardId)].sort((a, b) => a.dueDate - b.dueDate)
          : prev
      );
      const sourceDoc = documents.find((d) => d.id === card.docId);
      showSavedToast(
        splits[0].id,
        `Split into ${splits.length} cards`,
        getStudyPageInfo(sourceDoc ?? null, card.page).label,
        'card',
        splits.map((s) => s.id)
      );
    },
    [activeDocId, allDeckCards, documents, flashcards, showSavedToast]
  );

  const cleanupOrphanOcclusionPins = useCallback(
    async (removedCards: FlashcardRecord[], remainingDocCards: FlashcardRecord[]) => {
      const removedOcc = removedCards.filter((c) => c.type === 'image-occlusion');
      if (removedOcc.length === 0) return;

      const sameBox = (a?: NormalizedRect, b?: NormalizedRect) => {
        if (!a || !b) return false;
        const eps = 0.005;
        return (
          Math.abs(a.x - b.x) < eps &&
          Math.abs(a.y - b.y) < eps &&
          Math.abs(a.w - b.w) < eps &&
          Math.abs(a.h - b.h) < eps
        );
      };

      const pinIdsToDelete = new Set<string>();
      for (const card of removedOcc) {
        if (card.docId !== activeDocId) continue;
        if (card.sourcePinId) {
          const stillUsed = remainingDocCards.some(
            (r) => r.docId === card.docId && r.sourcePinId === card.sourcePinId
          );
          if (!stillUsed) {
            pinIdsToDelete.add(card.sourcePinId);
          }
          continue;
        }
        // Fallback for legacy occlusion cards created before sourcePinId existed
        if (card.bbox) {
          const matchedPin = focusPins.find(
            (p) =>
              p.kind === 'image-occlusion' &&
              p.docId === card.docId &&
              p.page === card.page &&
              sameBox(p.bbox, card.bbox)
          );
          if (matchedPin) {
            const stillUsed = remainingDocCards.some(
              (r) =>
                r.docId === card.docId &&
                r.type === 'image-occlusion' &&
                r.page === card.page &&
                (r.sourcePinId === matchedPin.id || sameBox(r.bbox, matchedPin.bbox))
            );
            if (!stillUsed) {
              pinIdsToDelete.add(matchedPin.id);
            }
          }
        }
      }

      if (pinIdsToDelete.size > 0) {
        setFocusPins((prev) => prev.filter((p) => !pinIdsToDelete.has(p.id)));
        for (const pinId of pinIdsToDelete) {
          await deleteFocusPin(pinId);
        }
      }
    },
    [activeDocId, focusPins]
  );

  const handleDeleteFlashcard = useCallback(
    async (cardId: string) => {
      const target =
        flashcards.find((c) => c.id === cardId) ??
        allDeckCards.find((c) => c.id === cardId);
      const remainingActive = flashcards.filter((c) => c.id !== cardId);
      setFlashcards(remainingActive);
      setAllDeckCards((prev) => prev.filter((c) => c.id !== cardId));
      setSavedCardToast((prev) =>
        prev && (prev.cardId === cardId || prev.batchIds?.includes(cardId)) ? null : prev
      );
      await deleteFlashcard(cardId);
      if (target) {
        await cleanupOrphanOcclusionPins([target], remainingActive);
      }
    },
    [allDeckCards, cleanupOrphanOcclusionPins, flashcards]
  );

  const handleUndoSavedCard = useCallback(
    async (cardId: string) => {
      const isExcerpt = savedCardToast?.kind === 'excerpt' && savedCardToast.cardId === cardId;
      const batchIds =
        savedCardToast?.cardId === cardId && savedCardToast.batchIds?.length
          ? savedCardToast.batchIds
          : [cardId];
      setSavedCardToast(null);
      if (isExcerpt) {
        await handleRemoveFocusPin(cardId);
      } else {
        const idSet = new Set(batchIds);
        const removedCards = flashcards.filter((c) => idSet.has(c.id));
        const remainingActive = flashcards.filter((c) => !idSet.has(c.id));
        setFlashcards(remainingActive);
        setAllDeckCards((prev) => prev.filter((c) => !idSet.has(c.id)));
        for (const id of batchIds) {
          await deleteFlashcard(id);
        }
        await cleanupOrphanOcclusionPins(removedCards, remainingActive);
      }
    },
    [cleanupOrphanOcclusionPins, flashcards, handleRemoveFocusPin, savedCardToast]
  );

  // WebLLM load/unload & custom MLC registry handlers
  const handleLoadWebLLM = async (
    modelId: string,
    overrideCustomModels?: CustomMlcModelRecord[]
  ) => {
    setLoadingWebLLM(true);
    setWebllmError(null);
    setWebllmProgress({ text: 'Initializing WebLLM runtime...', ratio: 0.02 });
    const activeCustom = overrideCustomModels ?? settings.customMlcModels;
    try {
      const loaded = await aiProvider.loadWebLLMModel(
        modelId,
        (p) => setWebllmProgress(p),
        activeCustom
      );
      setLoadedWebLLMModel(loaded);
      persistSettings({
        ...settings,
        customMlcModels: activeCustom,
        webllmModel: modelId,
        useWebLLM: true,
      });
    } catch (err) {
      setWebllmError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingWebLLM(false);
    }
  };

  const handleAddCustomMlcModel = (
    model: CustomMlcModelRecord,
    loadImmediately = false
  ) => {
    const nextCustom = [
      ...settings.customMlcModels.filter((m) => m.id !== model.id),
      model,
    ];
    persistSettings({
      ...settings,
      customMlcModels: nextCustom,
      webllmModel: model.id,
    });
    if (loadImmediately) {
      handleLoadWebLLM(model.id, nextCustom);
    }
  };

  const handleRemoveCustomMlcModel = async (modelId: string) => {
    if (loadedWebLLMModel === modelId) {
      await handleUnloadWebLLM();
    }
    const nextCustom = settings.customMlcModels.filter((m) => m.id !== modelId);
    persistSettings({
      ...settings,
      customMlcModels: nextCustom,
      webllmModel:
        settings.webllmModel === modelId
          ? DEFAULT_SETTINGS.webllmModel
          : settings.webllmModel,
    });
  };

  const handleUnloadWebLLM = async () => {
    await aiProvider.unloadWebLLM();
    setLoadedWebLLMModel(null);
    setWebllmProgress(null);
    persistSettings({ ...settings, useWebLLM: false });
  };

  const handleToggleNeuralEmbeddings = async (enable: boolean) => {
    persistSettings({ ...settings, useTransformersEmbeddings: enable });
    try {
      await aiProvider.setNeuralEmbeddings(enable);
    } catch (err) {
      console.error('Failed to toggle Transformers.js embeddings:', err);
    }
  };

  const handleSaveCloudByok = (cloudByok: CloudByokConfig) => {
    persistSettings({ ...settings, cloudByok });
  };

  // Draggable 4px Splitters
  const splitterDragRef = useRef<{
    side: 'left' | 'right';
    startX: number;
    startWidth: number;
  } | null>(null);

  const startSplitterDrag = (side: 'left' | 'right') => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    splitterDragRef.current = {
      side,
      startX: e.clientX,
      startWidth: side === 'left' ? leftWidth : rightWidth,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveSplitterDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = splitterDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const maxPane = Math.max(260, Math.floor(window.innerWidth * 0.42));
    if (drag.side === 'left') {
      const next = Math.max(210, Math.min(maxPane, drag.startWidth + dx));
      setLeftWidth(next);
    } else {
      const next = Math.max(300, Math.min(maxPane, drag.startWidth - dx));
      setRightWidth(next);
    }
  };

  const endSplitterDrag = () => {
    splitterDragRef.current = null;
  };

  // Resizable vertical divider splitting the main document space between primary PDF and Split View
  const splitDragRef = useRef<{
    startX: number;
    startRatio: number;
    containerWidth: number;
  } | null>(null);

  const handleMoveDocumentsToFolder = useCallback(async (docIds: string[], folder: string) => {
    const clean = folder.trim() || 'Library';
    for (const id of docIds) {
      await updateDocumentMeta(id, { folder: clean });
    }
    setDocuments((prev) =>
      prev.map((d) => (docIds.includes(d.id) ? { ...d, folder: clean } : d))
    );
  }, []);

  const handleToggleSplitOrientation = useCallback(() => {
    setSplitOrientation((prev) => {
      const next: SplitOrientation = prev === 'horizontal' ? 'vertical' : 'horizontal';
      saveSplitOrientation(next);
      return next;
    });
  }, []);

  const startSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = docSpaceRef.current?.getBoundingClientRect();
    const size = splitOrientation === 'vertical' ? rect?.height ?? 0 : rect?.width ?? 0;
    if (size <= 0) return;
    splitDragRef.current = {
      startX: splitOrientation === 'vertical' ? e.clientY : e.clientX,
      startRatio: splitRatio,
      containerWidth: size,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = splitDragRef.current;
    if (!drag || drag.containerWidth <= 0) return;
    const pos = splitOrientation === 'vertical' ? e.clientY : e.clientX;
    const delta = pos - drag.startX;
    const next = Math.max(0.25, Math.min(0.75, drag.startRatio + delta / drag.containerWidth));
    setSplitRatio(next);
  };

  const endSplitDrag = () => {
    if (!splitDragRef.current) return;
    splitDragRef.current = null;
    try {
      window.localStorage.setItem('lexicon-split-ratio-v1', String(Math.round(splitRatio * 1000) / 1000));
    } catch {
      // ignore storage errors
    }
  };

  const aiEnabled = Boolean(settings.aiEnabled);
  const aiIsCloud = Boolean(settings.cloudByok.enabled && settings.cloudByok.apiKey.trim());
  const aiIsWebLLM = Boolean(loadedWebLLMModel && !aiIsCloud);

  const activeDraftHint = useMemo(() => {
    if (cardDraft.editingCardId) return null;
    if (leftPaneOpen && flashcardTab === 'create') return null;
    const hasFront =
      cardDraft.front.trim().length > 0 ||
      (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide !== 'back');
    const hasBack =
      cardDraft.back.trim().length > 0 ||
      Boolean(cardDraft.backImageDataUrl) ||
      (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back');
    const hasImage = Boolean(cardDraft.imageDataUrl || cardDraft.backImageDataUrl);
    if (!hasFront && !hasBack && !hasImage) return null;
    const preview =
      cardDraft.front.trim() ||
      cardDraft.back.trim() ||
      (hasImage ? 'Snipped image' : '');
    return { hasFront, hasBack, hasImage, preview };
  }, [cardDraft, leftPaneOpen, flashcardTab]);

  const aiEngineLabel = useMemo(() => {
    if (aiIsCloud) {
      return `Custom API · ${settings.cloudByok.model || 'Connected'}`;
    }
    if (loadedWebLLMModel) {
      const spec = getAllAvailableLocalModels(settings.customMlcModels).find(
        (m) => m.id === loadedWebLLMModel
      );
      return spec ? spec.label : loadedWebLLMModel.split('-')[0];
    }
    return 'No AI Imported (Offline)';
  }, [aiIsCloud, settings.cloudByok.model, settings.customMlcModels, loadedWebLLMModel]);

  // Global customizable PC keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (recordingShortcutRef.current) return;
      // Escape returns from Library view back to active PDF when one is open
      if (e.key === 'Escape' && libraryOpen && activeDocId) {
        e.preventDefault();
        setLibraryOpen(false);
        return;
      }
      // Do not hijack shortcuts while any modal dialog is open (except Escape handled by modals)
      if (aiModalOpen || settingsOpen || toolsInfoOpen || studyModeOpen || tagManagerOpen) return;

      const sc = settings.shortcuts;

      // Global search & command palette shortcuts (work even inside inputs when modifier is held)
      if (matchesShortcut(e, sc.openSearch)) {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (enabledPlugins['command-palette'] && matchesShortcut(e, sc.openCommandPalette)) {
        e.preventDefault();
        setActivePluginId((cur) => (cur === 'command-palette' ? null : 'command-palette'));
        return;
      }

      if (isEditableTarget(e.target)) return;

      if (matchesShortcut(e, sc.toggleLeftPane)) {
        e.preventDefault();
        setLeftPaneOpen((v) => !v);
      } else if (matchesShortcut(e, sc.toggleRightPane)) {
        e.preventDefault();
        setRightPaneOpen((v) => !v);
      } else if (matchesShortcut(e, sc.toggleAnnotate)) {
        e.preventDefault();
        setShortcutSignal({ action: 'toggle-annotate', nonce: Date.now() + Math.random() });
      } else if (matchesShortcut(e, sc.toggleDial)) {
        e.preventDefault();
        setShortcutSignal({ action: 'toggle-dial', nonce: Date.now() + Math.random() });
      } else if (matchesShortcut(e, sc.toggleReaderMode)) {
        e.preventDefault();
        persistSettings({
          ...settings,
          readerMode: settings.readerMode === 'continuous' ? 'single' : 'continuous',
        });
      } else if (matchesShortcut(e, sc.toggleFitWidth)) {
        e.preventDefault();
        persistSettings({
          ...settings,
          fitToWidth: !settings.fitToWidth,
          zoom: !settings.fitToWidth ? 1.0 : settings.zoom,
        });
      } else if (matchesShortcut(e, sc.toggleCrop)) {
        e.preventDefault();
        setShortcutSignal({ action: 'toggle-crop', nonce: Date.now() + Math.random() });
      } else if (matchesShortcut(e, sc.zoomIn)) {
        e.preventDefault();
        persistSettings({
          ...settings,
          fitToWidth: false,
          zoom: Math.min(2.5, Math.round((settings.zoom + 0.15) * 100) / 100),
        });
      } else if (matchesShortcut(e, sc.zoomOut)) {
        e.preventDefault();
        persistSettings({
          ...settings,
          fitToWidth: false,
          zoom: Math.max(0.5, Math.round((settings.zoom - 0.15) * 100) / 100),
        });
      } else if (matchesShortcut(e, sc.prevPage) && activeDoc) {
        e.preventDefault();
        handleExplicitPageJump(Math.max(1, currentPage - 1));
      } else if (matchesShortcut(e, sc.nextPage) && activeDoc) {
        e.preventDefault();
        handleExplicitPageJump(Math.min(activeDoc.pageCount, currentPage + 1));
      } else if (matchesShortcut(e, sc.openLibrary)) {
        e.preventDefault();
        if (activeDocId) setLibraryOpen((v) => !v);
      } else if (matchesShortcut(e, sc.openSettings)) {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (matchesShortcut(e, sc.openStudyMode)) {
        e.preventDefault();
        handleOpenStudyMode();
      } else if (matchesShortcut(e, sc.newCard)) {
        e.preventDefault();
        setLeftPaneOpen(true);
        setFlashcardTab('create');
        setCardDraft(createEmptyDraft(currentPage, 'qa'));
      } else if (matchesShortcut(e, sc.openTagManager)) {
        e.preventDefault();
        setTagManagerOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    settings,
    aiModalOpen,
    settingsOpen,
    toolsInfoOpen,
    libraryOpen,
    studyModeOpen,
    tagManagerOpen,
    enabledPlugins,
    activeDoc,
    activeDocId,
    currentPage,
    persistSettings,
    handleExplicitPageJump,
    handleOpenStudyMode,
  ]);

  const refreshActiveWorkspace = useCallback(async () => {
    setSavedDecks(loadSavedDecks());
    if (!activeDocId) {
      const all = await getAllFlashcards();
      setAllDeckCards(all);
      return;
    }
    const [hls, pins, strokes, fcs, all] = await Promise.all([
      getHighlightsByDoc(activeDocId),
      getFocusPinsByDoc(activeDocId),
      getInkStrokesByDoc(activeDocId),
      getFlashcardsByDoc(activeDocId),
      getAllFlashcards(),
    ]);
    setHighlights(hls);
    setFocusPins(pins);
    setInkStrokes(strokes);
    setFlashcards(fcs);
    setAllDeckCards(all);
  }, [activeDocId]);

  const handleCreateDeck = useCallback((deckPath: string) => {
    setSavedDecks(addSavedDeck(deckPath));
  }, []);

  const handleRenameDeck = useCallback(
    async (oldPath: string, newPath: string) => {
      await renameDeckGlobally(oldPath, newPath);
      setSavedDecks(renameSavedDeck(oldPath, newPath));
      await refreshActiveWorkspace();
    },
    [refreshActiveWorkspace]
  );

  const handleDeleteDeck = useCallback(
    async (deckPath: string) => {
      await deleteDeckGlobally(deckPath);
      setSavedDecks(removeSavedDeck(deckPath));
      await refreshActiveWorkspace();
    },
    [refreshActiveWorkspace]
  );

  const pluginContext = useMemo<PluginHostContext>(
    () => ({
      documents,
      activeDoc,
      activeDocId,
      currentPage,
      highlights,
      focusPins,
      flashcards,
      theme: settings.theme,
      pageTheme: settings.pageTheme,
      readerMode: settings.readerMode,
      pageCrop: settings.pageCrop,
      zoom: settings.zoom,
      fitToWidth: settings.fitToWidth,
      leftPaneOpen,
      rightPaneOpen,
      openDocument: (docId, page) => {
        if (activeDocId && activeDocId !== docId) {
          flushPendingLastPage();
        }
        if (!openDocIds.includes(docId)) {
          setOpenDocIds((prev) => [...prev, docId]);
        }
        const target = documents.find((d) => d.id === docId);
        const restored = page ?? docLastPagesRef.current.get(docId) ?? target?.lastPage ?? 1;
        setPageJumpRequest(null);
        setActiveDocId(docId);
        setLibraryOpen(false);
        setCurrentPage(restored);
      },
      jumpToTarget: handleJumpToTarget,
      toggleLeftPane: () => setLeftPaneOpen((v) => !v),
      toggleRightPane: () => setRightPaneOpen((v) => !v),
      setReaderMode: (mode) => persistSettings({ ...settings, readerMode: mode }),
      setTheme: (theme) => persistSettings({ ...settings, theme }),
      setPageTheme: (pageTheme) => persistSettings({ ...settings, pageTheme }),
      openLibrary: () => setLibraryOpen(true),
      openSearch: () => setSearchOpen(true),
      openStudyMode: handleOpenStudyMode,
      openSettings: () => setSettingsOpen(true),
      openTagManager: () => setTagManagerOpen(true),
      openPlugin: (id) => {
        if (id.startsWith('custom:')) {
          const rawId = id.slice('custom:'.length);
          if (customPlugins.some((p) => p.id === rawId && p.enabled)) {
            setActivePluginId((cur) => (cur === id ? null : id));
          }
          return;
        }
        if (enabledPlugins[id as PluginId]) {
          if (id === 'split-view') {
            if (!activeDocId) {
              if (documents.length === 0) return;
              const fallback = documents[0];
              if (!openDocIds.includes(fallback.id)) {
                setOpenDocIds((prev) => [...prev, fallback.id]);
              }
              setActiveDocId(fallback.id);
              setCurrentPage(fallback.lastPage || 1);
            }
            setLibraryOpen(false);
          }
          setActivePluginId((cur) => (cur === id ? null : id));
        }
      },
      closePlugin: () => setActivePluginId(null),
      shortcuts: settings.shortcuts,
      setShortcuts: (next) => persistSettings({ ...settings, shortcuts: next }),
      setRecordingShortcut: (recording) => {
        recordingShortcutRef.current = recording;
      },
      updateDocumentToc: async (docId, toc) => {
        await updateDocumentMeta(docId, { toc });
        setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, toc } : d)));
      },
      refreshWorkspace: refreshActiveWorkspace,
    }),
    [
      documents,
      activeDoc,
      activeDocId,
      currentPage,
      highlights,
      focusPins,
      flashcards,
      settings,
      leftPaneOpen,
      rightPaneOpen,
      openDocIds,
      flushPendingLastPage,
      handleJumpToTarget,
      persistSettings,
      handleOpenStudyMode,
      enabledPlugins,
      customPlugins,
      refreshActiveWorkspace,
    ]
  );

  return (
    <div
      data-ui-id="lexicon-root"
      className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-metro-bg text-metro-ink"
    >
      <TopUtilityBar
        openDocs={openDocs}
        activeDocId={activeDocId}
        readerMode={settings.readerMode}
        leftPaneOpen={leftPaneOpen}
        rightPaneOpen={rightPaneOpen}
        libraryOpen={libraryOpen || !activeDocId}
        aiEnabled={aiEnabled}
        aiEngineLabel={aiEngineLabel}
        aiIsCloud={aiIsCloud}
        aiIsWebLLM={aiIsWebLLM}
        totalDueCount={flashcards.filter((c) => c.dueDate <= Date.now()).length}
        onOpenLibrary={() => {
          if (activeDocId) setLibraryOpen((v) => !v);
        }}
        onToggleLeftPane={() => setLeftPaneOpen((v) => !v)}
        onToggleRightPane={() => setRightPaneOpen((v) => !v)}
        searchOpen={searchOpen}
        onToggleSearch={() => setSearchOpen((v) => !v)}
        onSelectDocTab={(docId) => {
          setLibraryOpen(false);
          if (docId === activeDocId) return;
          flushPendingLastPage();
          const target = documents.find((d) => d.id === docId);
          const restoredPage = docLastPagesRef.current.get(docId) ?? target?.lastPage ?? 1;
          setPageJumpRequest(null);
          setActiveDocId(docId);
          setCurrentPage(restoredPage);
        }}
        onCloseDocTab={(docId) => {
          flushPendingLastPage();
          setOpenDocIds((prev) => {
            const next = prev.filter((id) => id !== docId);
            if (activeDocId === docId) {
              const nextDocId = next[0] ?? null;
              setPageJumpRequest(null);
              setActiveDocId(nextDocId);
              if (nextDocId) {
                const target = documents.find((d) => d.id === nextDocId);
                setCurrentPage(docLastPagesRef.current.get(nextDocId) ?? target?.lastPage ?? 1);
              } else {
                setCurrentPage(1);
              }
            }
            return next;
          });
        }}
        onCloseAllTabs={() => {
          flushPendingLastPage();
          setOpenDocIds([]);
          setPageJumpRequest(null);
          setActiveDocId(null);
          setCurrentPage(1);
        }}
        onChangeReaderMode={(mode: ReaderMode) =>
          persistSettings({ ...settings, readerMode: mode })
        }
        onOpenAiConfig={() => {
          setAiModalTab('local');
          setAiModalOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        pinnedPluginsSlot={
          <PinnedPluginStrip
            placement="tabbar"
            placements={placements}
            enabledPlugins={enabledPlugins}
            customPlugins={customPlugins}
            activePluginId={activePluginId}
            onOpenPlugin={pluginContext.openPlugin}
          />
        }
      />

      {booting ? (
        <div className="flex-1 flex items-center justify-center bg-metro-bg">
          <div className="border border-metro-border bg-metro-surface px-5 py-4 text-xs font-mono text-metro-ink space-y-1">
            <div className="font-semibold">Initializing Lexicon Local Workspace</div>
            <div className="text-metro-muted">
              Loading IndexedDB corpus and text-matched study outlines...
            </div>
          </div>
        </div>
      ) : (
        <div
          data-ui-id="three-pane-grid"
          className="flex-1 min-h-0 flex overflow-hidden relative"
        >
          {/* PANE 1: LEFT FLASHCARDS PANEL (REVIEW & CREATE) */}
          {leftPaneOpen && (
            <>
              <LeftSidebar
                width={leftWidth}
                doc={activeDoc}
                currentPage={currentPage}
                aiEnabled={aiEnabled}
                highlights={highlights}
                focusPins={focusPins}
                flashcards={flashcards}
                generatingDeck={generatingDeck}
                deckNotice={deckNotice}
                activeTab={flashcardTab}
                draft={cardDraft}
                onChangeTab={setFlashcardTab}
                onChangeDraft={setCardDraft}
                onResetDraft={(type) =>
                  setCardDraft({
                    ...createEmptyDraft(currentPage, type ?? 'qa'),
                    deck: activeDeckPath ?? lastUsedDeck,
                  })
                }
                onSaveDraft={handleSaveDraft}
                onStartEditCard={handleStartEditCard}
                onRequestPdfSnip={handleRequestPdfSnip}
                onGenerateAiCloze={handleGenerateAiCloze}
                onRateFlashcard={handleRateFlashcard}
                onDeleteFlashcard={handleDeleteFlashcard}
                onJumpToCitation={handleJumpToCitation}
                onOpenStudyMode={handleOpenStudyMode}
                onIsolateOcclusionCard={handleIsolateOcclusionCard}
                onSplitOcclusionCard={handleSplitOcclusionCard}
                onToggleCardTag={handleToggleCardTag}
                workspaceTags={workspaceTags}
                shortcuts={settings.shortcuts}
                savedDecks={savedDecks}
                allCards={allDeckCards}
                selectedDeck={selectedDeck}
                onSelectDeck={setSelectedDeck}
                onCreateDeck={handleCreateDeck}
                onRenameDeck={handleRenameDeck}
                onDeleteDeck={handleDeleteDeck}
                shortcutsPaused={
                  searchOpen ||
                  tagManagerOpen ||
                  customPluginModalOpen ||
                  Boolean(activePluginId && activePluginId !== 'split-view') ||
                  studyModeOpen ||
                  settingsOpen ||
                  aiModalOpen ||
                  libraryOpen ||
                  toolsInfoOpen
                }
              />
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize flashcards panel"
                onPointerDown={startSplitterDrag('left')}
                onPointerMove={moveSplitterDrag}
                onPointerUp={endSplitterDrag}
                onPointerCancel={endSplitterDrag}
                className="w-1 shrink-0 bg-metro-border hover:bg-metro-accent active:bg-metro-accent cursor-col-resize touch-none select-none"
              />
            </>
          )}

          {/* PANE 2: VIRTUALIZED PDF READER (+ OPTIONAL SPLIT VIEW) + FULL-SCREEN LIBRARY OVERLAY */}
          {(() => {
            const isSplitViewActive = Boolean(
              activePluginId === 'split-view' && enabledPlugins['split-view'] && activeDocId
            );
            const showLibrary = libraryOpen || !activeDocId;

            return (
              <>
                {showLibrary && (
                  <Suspense fallback={null}>
                    <LibraryView
                      documents={documents}
                      openDocIds={openDocIds}
                      activeDocId={activeDocId}
                      activeDocTitle={activeDoc?.title}
                      splitDocId={isSplitViewActive ? splitDocId : null}
                      canOpenInSplit={Boolean(enabledPlugins['split-view'] && documents.length > 0)}
                      importing={importingPdf}
                      importStatus={importStatus}
                      importError={importError}
                      canReturnToReader={Boolean(activeDocId)}
                      onReturnToReader={() => setLibraryOpen(false)}
                      onImportFiles={handleImportFiles}
                      onOpenDocument={(docId) => {
                        setLibraryOpen(false);
                        if (docId === activeDocId) return;
                        flushPendingLastPage();
                        if (!openDocIds.includes(docId)) {
                          setOpenDocIds((prev) => [...prev, docId]);
                        }
                        const target = documents.find((d) => d.id === docId);
                        const restoredPage =
                          docLastPagesRef.current.get(docId) ?? target?.lastPage ?? 1;
                        setPageJumpRequest(null);
                        setActiveDocId(docId);
                        setCurrentPage(restoredPage);
                      }}
                      onOpenInSplit={(docId) => {
                        if (!enabledPlugins['split-view']) return;
                        if (!activeDocId) {
                          if (!openDocIds.includes(docId)) {
                            setOpenDocIds((prev) => [...prev, docId]);
                          }
                          const target = documents.find((d) => d.id === docId);
                          setActiveDocId(docId);
                          setCurrentPage(target?.lastPage || 1);
                        }
                        setSplitDocRequest({ docId, nonce: Date.now() + Math.random() });
                        setActivePluginId('split-view');
                        setLibraryOpen(false);
                      }}
                      onDeleteDocument={handleDeleteDocument}
                      onMoveDocumentsToFolder={handleMoveDocumentsToFolder}
                    />
                  </Suspense>
                )}

                {activeDocId && (
                  <SharedReaderToolsProvider toolbarPortalEl={isSplitViewActive ? sharedToolbarEl : null}>
                    <div className="flex-1 min-w-0 h-full flex flex-col relative overflow-hidden">
                      {isSplitViewActive && (
                        <div
                          ref={setSharedToolbarEl}
                          data-ui-id="shared-split-toolbar-host"
                          className="shrink-0 w-full z-30"
                        />
                      )}
                      {pdfToolsOpen && activeDoc && (
                        <PdfToolsPopover
                          doc={activeDoc}
                          allDocs={documents}
                          currentPage={currentPage}
                          highlights={highlights}
                          inkStrokes={inkStrokes}
                          focusPins={focusPins}
                          zenMode={zenMode}
                          onToggleZenMode={() => {
                            setZenMode((z) => {
                              const next = !z;
                              if (next) {
                                setLeftPaneOpen(false);
                                setRightPaneOpen(false);
                              }
                              return next;
                            });
                          }}
                          onRotateCurrentPage={() => {
                            rotatePageClockwise(activeDoc.id, currentPage);
                            setRotationVersion((v) => v + 1);
                          }}
                          onImportGeneratedFiles={async (files) => {
                            await handleImportFiles(files);
                            setMarginNoteVersion((v) => v + 1);
                          }}
                          onClose={() => {
                            setPdfToolsOpen(false);
                            setMarginNoteVersion((v) => v + 1);
                          }}
                        />
                      )}
                      <div
                        ref={docSpaceRef}
                        data-ui-id="document-split-space"
                        className={`flex-1 min-w-0 min-h-0 flex overflow-hidden ${
                          isSplitViewActive && splitOrientation === 'vertical'
                            ? 'flex-col'
                            : 'flex-row'
                        }`}
                      >
                    <div
                      style={isSplitViewActive ? { flex: `${splitRatio} 1 0%` } : undefined}
                      className={
                        isSplitViewActive
                          ? 'min-w-0 min-h-0 flex overflow-hidden'
                          : 'flex-1 min-w-0 h-full flex overflow-hidden'
                      }
                    >
                      <div className="flex-1 min-w-0 h-full flex overflow-hidden">
                        <CenterCanvas
                doc={activeDoc}
            aiEnabled={aiEnabled}
            currentPage={currentPage}
            pageCount={activeDoc?.pageCount ?? 0}
            readerMode={settings.readerMode}
            toolbarPosition={settings.toolbarPosition ?? 'fixed'}
            zoom={settings.zoom}
            fitToWidth={settings.fitToWidth}
            pageCrop={settings.pageCrop}
            writingConfig={settings.writing}
            highlights={highlights}
            focusPins={focusPins}
            inkStrokes={inkStrokes}
            availableTags={workspaceTags}
            pageJumpRequest={pageJumpRequest}
            requestedDragTool={requestedDragTool}
            requestedSnipMode={requestedSnipMode}
            captureMode={captureMode}
            shortcutSignal={shortcutSignal}
            isActivePane={!isSplitViewActive || focusedSplitPane === 'main'}
            onPaneFocus={() => setFocusedSplitPane('main')}
            onSelectCaptureMode={handleSelectCaptureMode}
            onCreateExcerpt={handleCreateExcerpt}
            onClearRequestedDragTool={() => setRequestedDragTool('none')}
            activeDraftHint={activeDraftHint}
            savedCardToast={savedCardToast}
            onOpenDraftEditor={() => {
              setLeftPaneOpen(true);
              setFlashcardTab('create');
            }}
            onDiscardDraft={() => setCardDraft(createEmptyDraft(currentPage, 'qa'))}
            onEditSavedCard={handleEditSavedCard}
            onUndoSavedCard={handleUndoSavedCard}
            onDismissToast={() => setSavedCardToast(null)}
            onPageChange={handlePassivePageChange}
            onJumpPage={handleExplicitPageJump}
            onChangeZoom={(zoom) =>
              persistSettings({ ...settings, zoom, fitToWidth: false })
            }
            onToggleFitToWidth={() =>
              persistSettings({
                ...settings,
                fitToWidth: !settings.fitToWidth,
                zoom: !settings.fitToWidth ? 1.0 : settings.zoom,
              })
            }
            onChangePageCrop={(pageCrop: PageCropConfig) =>
              persistSettings({ ...settings, pageCrop })
            }
            onChangeWritingConfig={(writing: WritingConfig) =>
              persistSettings({ ...settings, writing })
            }
            onOpenToolsInfo={() => setToolsInfoOpen(true)}
            onOpenLibrary={() => setLibraryOpen(true)}
            onOpenSearch={() => setSearchOpen(true)}
            onCreateHighlight={handleCreateHighlight}
            onUpdateHighlightNote={handleUpdateHighlightNote}
            onToggleHighlightTag={handleToggleHighlightTag}
            onDeleteHighlight={handleDeleteHighlight}
            onAddFocusPin={handleAddFocusPin}
            onTogglePinTag={handleTogglePinTag}
            onRemoveFocusPin={handleRemoveFocusPin}
            onCaptureTextToFront={handleCaptureTextToFront}
            onCaptureTextToBack={handleCaptureTextToBack}
            onQuickCreateCard={handleQuickCreateLookupCard}
            onQuickClozeFromSelection={handleQuickClozeFromSelection}
            onCreateImageCard={handleCreateImageCard}
            onAttachSnipToDraft={handleAttachSnipToDraft}
            onCreateOcclusionCard={handleCreateOcclusionCard}
            onSaveInkStroke={handleSaveInkStroke}
            onDeleteInkStroke={handleDeleteInkStroke}
            onClearInkPage={handleClearInkPage}
            onSelectionAiQuery={handleSelectionAiQuery}
            onSelectionAiMakeCard={handleSelectionAiMakeCard}
            onSwipeEdgeLeft={() => setLeftPaneOpen(true)}
            onSwipeEdgeRight={() => setRightPaneOpen(true)}
            canGoBack={jumpHistory.index > 0}
            canGoForward={jumpHistory.index < jumpHistory.entries.length - 1}
            onGoBack={handleGoBackJump}
            onGoForward={handleGoForwardJump}
            canRedoInk={inkRedoStack.length > 0}
            onRedoInk={handleRedoInkStroke}
            pdfToolsOpen={pdfToolsOpen}
            onTogglePdfTools={() => setPdfToolsOpen((v) => !v)}
            rotationVersion={rotationVersion}
            marginNoteVersion={marginNoteVersion}
            activeFocusLabel={
              isSplitViewActive
                ? focusedSplitPane === 'split'
                  ? 'Right'
                  : 'Left'
                : null
            }
            toolbarPluginsSlot={
              <PinnedPluginStrip
                placement="toolbar"
                placements={placements}
                enabledPlugins={enabledPlugins}
                customPlugins={customPlugins}
                activePluginId={activePluginId}
                onOpenPlugin={pluginContext.openPlugin}
                compact
              />
            }
              />
                  </div>
                </div>

                {isSplitViewActive && (
                  <>
                    <div
                      role="separator"
                      aria-orientation={splitOrientation === 'vertical' ? 'horizontal' : 'vertical'}
                      aria-label="Resize split document view"
                      title="Drag to resize · Double-click to reset 50/50"
                      onPointerDown={startSplitDrag}
                      onPointerMove={moveSplitDrag}
                      onPointerUp={endSplitDrag}
                      onPointerCancel={endSplitDrag}
                      onDoubleClick={() => {
                        setSplitRatio(0.5);
                        try {
                          window.localStorage.setItem('lexicon-split-ratio-v1', '0.5');
                        } catch {
                          // ignore storage errors
                        }
                      }}
                      className={
                        splitOrientation === 'vertical'
                          ? 'h-1 w-full shrink-0 bg-metro-border hover:bg-metro-accent active:bg-metro-accent cursor-row-resize touch-none select-none'
                          : 'w-1 shrink-0 bg-metro-border hover:bg-metro-accent active:bg-metro-accent cursor-col-resize touch-none select-none'
                      }
                    />
                    <div
                      data-ui-id="plugin-host-split-view"
                      style={{ flex: `${1 - splitRatio} 1 0%` }}
                      className="min-w-0 min-h-0 flex flex-col overflow-hidden bg-metro-bg"
                    >
                      <Suspense
                        fallback={
                          <div className="flex-1 flex items-center justify-center text-metro-muted">
                            <span className="text-xs font-mono">Loading split view…</span>
                          </div>
                        }
                      >
                        <SplitViewPlugin
                          ctx={pluginContext}
                          requestedDoc={splitDocRequest}
                          onDocChange={setSplitDocId}
                          orientation={splitOrientation}
                          onToggleOrientation={handleToggleSplitOrientation}
                          cards={allDeckCards}
                          onRateCard={handleRateFlashcard}
                          rotationVersion={rotationVersion}
                          aiEnabled={aiEnabled}
                          toolbarPosition={settings.toolbarPosition ?? 'fixed'}
                          writingConfig={settings.writing}
                          availableTags={workspaceTags}
                          captureMode={captureMode}
                          requestedDragTool={requestedDragTool}
                          requestedSnipMode={requestedSnipMode}
                          shortcutSignal={shortcutSignal}
                          isActivePane={focusedSplitPane === 'split'}
                          onPaneFocus={() => setFocusedSplitPane('split')}
                          onSelectCaptureMode={handleSelectCaptureMode}
                          onClearRequestedDragTool={() => setRequestedDragTool('none')}
                          onChangePageCrop={(pageCrop: PageCropConfig) =>
                            persistSettings({ ...settings, pageCrop })
                          }
                          onChangeWritingConfig={(writing: WritingConfig) =>
                            persistSettings({ ...settings, writing })
                          }
                          onOpenToolsInfo={() => setToolsInfoOpen(true)}
                          onOpenLibrary={() => setLibraryOpen(true)}
                          onOpenSearch={() => setSearchOpen(true)}
                          activeDraftHint={activeDraftHint}
                          savedCardToast={savedCardToast}
                          onOpenDraftEditor={() => {
                            setLeftPaneOpen(true);
                            setFlashcardTab('create');
                          }}
                          onDiscardDraft={() => setCardDraft(createEmptyDraft(currentPage, 'qa'))}
                          onEditSavedCard={handleEditSavedCard}
                          onUndoSavedCard={handleUndoSavedCard}
                          onDismissToast={() => setSavedCardToast(null)}
                          activeHighlights={highlights}
                          activeFocusPins={focusPins}
                          activeInkStrokes={inkStrokes}
                          onActiveCreateHighlight={handleCreateHighlight}
                          onActiveUpdateHighlightNote={handleUpdateHighlightNote}
                          onActiveToggleHighlightTag={handleToggleHighlightTag}
                          onActiveDeleteHighlight={handleDeleteHighlight}
                          onActiveAddFocusPin={handleAddFocusPin}
                          onActiveTogglePinTag={handleTogglePinTag}
                          onActiveRemoveFocusPin={handleRemoveFocusPin}
                          onActiveSaveInkStroke={handleSaveInkStroke}
                          onActiveDeleteInkStroke={handleDeleteInkStroke}
                          onActiveClearInkPage={handleClearInkPage}
                          onCreateExcerpt={handleCreateExcerpt}
                          onCaptureTextToFront={handleCaptureTextToFront}
                          onCaptureTextToBack={handleCaptureTextToBack}
                          onQuickCreateCard={handleQuickCreateLookupCard}
                          onQuickClozeFromSelection={handleQuickClozeFromSelection}
                          onCreateImageCard={handleCreateImageCard}
                          onAttachSnipToDraft={handleAttachSnipToDraft}
                          onCreateOcclusionCard={handleCreateOcclusionCard}
                          onSelectionAiQuery={handleSelectionAiQuery}
                          onSelectionAiMakeCard={handleSelectionAiMakeCard}
                          onSwapWithMain={(nextMainId, nextMainPage) => {
                            const prevMainId = activeDocId;
                            if (!prevMainId || nextMainId === prevMainId) return;
                            flushPendingLastPage();
                            if (!openDocIds.includes(nextMainId)) {
                              setOpenDocIds((prev) => [...prev, nextMainId]);
                            }
                            setPageJumpRequest(null);
                            setActiveDocId(nextMainId);
                            setCurrentPage(nextMainPage);
                            setSplitDocRequest({ docId: prevMainId, nonce: Date.now() + Math.random() });
                          }}
                          onClose={() => {
                            setFocusedSplitPane('main');
                            setActivePluginId(null);
                          }}
                        />
                      </Suspense>
                    </div>
                  </>
                )}
                      </div>
                    </div>
                  </SharedReaderToolsProvider>
                )}
              </>
            );
          })()}

          {/* PANE 3: OPTIONAL RIGHT STUDY DRAWER (OUTLINE & MARKS) */}
          {rightPaneOpen && (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize right study drawer"
                onPointerDown={startSplitterDrag('right')}
                onPointerMove={moveSplitterDrag}
                onPointerUp={endSplitterDrag}
                onPointerCancel={endSplitterDrag}
                className="w-1 shrink-0 bg-metro-border hover:bg-metro-accent active:bg-metro-accent cursor-col-resize touch-none select-none"
              />
              <RightCompanion
                width={rightWidth}
                doc={activeDoc}
                currentPage={currentPage}
                highlights={highlights}
                focusPins={focusPins}
                workspaceTags={workspaceTags}
                activeTab={companionTab}
                onChangeTab={setCompanionTab}
                onJumpToOutline={handleJumpToOutline}
                onScanCurrentPageAsToc={handleScanCurrentPageAsToc}
                onJumpToTarget={handleJumpToTarget}
                onDeleteHighlight={handleDeleteHighlight}
                onUpdateHighlightNote={handleUpdateHighlightNote}
                onToggleHighlightTag={handleToggleHighlightTag}
                onTogglePinTag={handleTogglePinTag}
                onRemoveFocusPin={handleRemoveFocusPin}
              />
            </>
          )}
        </div>
      )}

      {/* Drawers & Modals (code-split & loaded on demand) */}
      <Suspense fallback={null}>

        {aiEnabled && aiModalOpen && (
          <AIConfigModal
            open={aiModalOpen}
            initialTab={aiModalTab}
            settings={settings}
            hasWebGPU={hasWebGPU}
            loadedWebLLMModel={loadedWebLLMModel}
            loadingWebLLM={loadingWebLLM}
            webllmProgress={webllmProgress}
            webllmError={webllmError}
            indexedChunkCount={indexedChunkCount}
            onClose={() => setAiModalOpen(false)}
            onLoadWebLLM={(modelId) => handleLoadWebLLM(modelId)}
            onUnloadWebLLM={handleUnloadWebLLM}
            onAddCustomMlcModel={handleAddCustomMlcModel}
            onRemoveCustomMlcModel={handleRemoveCustomMlcModel}
            onToggleNeuralEmbeddings={handleToggleNeuralEmbeddings}
            onSaveCloudByok={handleSaveCloudByok}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            theme={settings.theme}
            pageTheme={settings.pageTheme}
            stylusDefaultMode={settings.writing.stylusDefaultMode ?? 'annotate'}
            toolbarPosition={settings.toolbarPosition ?? 'fixed'}
            shortcuts={settings.shortcuts}
            aiEnabled={aiEnabled}
            aiEngineLabel={aiEngineLabel}
            importedModelCount={settings.customMlcModels.length}
            onClose={() => setSettingsOpen(false)}
            onChangeTheme={(theme: AppTheme) => persistSettings({ ...settings, theme })}
            onChangePageTheme={(pageTheme: PageTheme) => persistSettings({ ...settings, pageTheme })}
            onChangeStylusDefaultMode={(stylusDefaultMode: StylusDefaultMode) =>
              persistSettings({
                ...settings,
                writing: { ...settings.writing, stylusDefaultMode },
              })
            }
            onChangeToolbarPosition={(toolbarPosition: ToolbarPosition) =>
              persistSettings({ ...settings, toolbarPosition })
            }
            onChangeShortcuts={(shortcuts: KeyboardShortcutsConfig) =>
              persistSettings({ ...settings, shortcuts })
            }
            onRecordingShortcutChange={(recording) => {
              recordingShortcutRef.current = recording;
            }}
            onToggleAiEnabled={(enabled: boolean) => {
              persistSettings({ ...settings, aiEnabled: enabled });
              if (!enabled) {
                setAiModalOpen(false);
                aiProvider.terminateIdleWorkers().catch(() => {});
                setLoadedWebLLMModel(null);
                setIndexedChunkCount(0);
              }
            }}
            onOpenAiImport={(targetTab) => {
              setAiModalTab(targetTab);
              setAiModalOpen(true);
            }}
            enabledPlugins={enabledPlugins}
            onTogglePlugin={(id, enabled) => {
              const next = setPluginEnabled(id, enabled);
              setEnabledPlugins(next);
              if (!enabled && activePluginId === id) {
                setActivePluginId(null);
              }
            }}
            placements={placements}
            onTogglePluginPlacement={(id: string, target: PluginPlacement) => {
              setPlacements(togglePluginPlacement(id, target));
            }}
            customPlugins={customPlugins}
            onOpenAddCustomPlugin={() => {
              setEditingCustomPlugin(null);
              setCustomPluginModalOpen(true);
            }}
            onEditCustomPlugin={(plugin) => {
              setEditingCustomPlugin(plugin);
              setCustomPluginModalOpen(true);
            }}
            onToggleCustomPlugin={(id, enabled) => {
              setCustomPlugins(toggleCustomPluginEnabled(id, enabled));
              if (!enabled && activePluginId === `custom:${id}`) {
                setActivePluginId(null);
              }
            }}
            onDeleteCustomPlugin={(id) => {
              setCustomPlugins(deleteCustomPlugin(id));
              if (activePluginId === `custom:${id}`) {
                setActivePluginId(null);
              }
            }}
            pluginContext={pluginContext}
            tagCount={workspaceTags.length}
            onOpenTagManager={() => setTagManagerOpen(true)}
            onResetDemoCorpus={async () => {
              const seeded = await seedDemoCorpus();
              const refreshed = await getAllDocuments();
              setDocuments(refreshed);
              setOpenDocIds(refreshed.map((d) => d.id));
              if (seeded[0]) {
                const firstStudy = seeded[0].lastPage || 1;
                setActiveDocId(seeded[0].id);
                setCurrentPage(firstStudy);
              }
              if (settings.aiEnabled) {
                await syncRagIndex(refreshed);
              }
            }}
          />
        )}

        {toolsInfoOpen && (
          <ToolsInfoModal
            open={toolsInfoOpen}
            aiEnabled={aiEnabled}
            aiEngineLabel={aiEngineLabel}
            aiIsCloud={aiIsCloud}
            onClose={() => setToolsInfoOpen(false)}
          />
        )}

        {studyModeOpen && (
          <StudyModeModal
            open={studyModeOpen}
            documents={documents}
            cards={allDeckCards}
            activeDocId={activeDocId}
            onClose={() => setStudyModeOpen(false)}
            onRateCard={handleRateFlashcard}
            onIsolateCard={handleIsolateOcclusionCard}
            onSplitCard={handleSplitOcclusionCard}
            onToggleCardTag={handleToggleCardTag}
            workspaceTags={workspaceTags}
            savedDecks={savedDecks}
            shortcuts={settings.shortcuts}
            onEditCard={(card) => {
              setStudyModeOpen(false);
              if (card.docId !== activeDocId) {
                flushPendingLastPage();
                if (!openDocIds.includes(card.docId)) {
                  setOpenDocIds((prev) => [...prev, card.docId]);
                }
                setPageJumpRequest(null);
                setActiveDocId(card.docId);
                setCurrentPage(card.page);
              }
              handleStartEditCard(card);
            }}
            onJumpToSource={(docId, page) => {
              setStudyModeOpen(false);
              if (docId !== activeDocId) {
                flushPendingLastPage();
                if (!openDocIds.includes(docId)) {
                  setOpenDocIds((prev) => [...prev, docId]);
                }
                setActiveDocId(docId);
              }
              handleJumpToTarget({ docId, page, flash: false });
            }}
          />
        )}

        {searchOpen && (
          <SearchModal
            open={searchOpen}
            documents={documents}
            activeDocId={activeDocId}
            openDocIds={
              splitDocId && activePluginId === 'split-view'
                ? Array.from(new Set([...openDocIds, splitDocId]))
                : openDocIds
            }
            onClose={() => setSearchOpen(false)}
            onJumpToResult={handleJumpToTarget}
          />
        )}

        {tagManagerOpen && (
          <TagManagerModal
            open={tagManagerOpen}
            onClose={() => setTagManagerOpen(false)}
            onTagsChanged={refreshActiveWorkspace}
          />
        )}

        {customPluginModalOpen && (
          <CustomPluginModal
            open={customPluginModalOpen}
            editingPlugin={editingCustomPlugin}
            onClose={() => {
              setCustomPluginModalOpen(false);
              setEditingCustomPlugin(null);
            }}
            onSaved={(list) => setCustomPlugins(list)}
          />
        )}
      </Suspense>

      <PluginHost
        activePluginId={activePluginId}
        enabledPlugins={enabledPlugins}
        ctx={pluginContext}
        suppressDrawerRight
        onClose={() => setActivePluginId(null)}
      />

      <FocusRulerOverlay enabled={Boolean(enabledPlugins['focus-ruler'])} />

      {enabledPlugins['study-buddy'] && (
        <Suspense fallback={null}>
          <StudyBuddyWidget
            enabled
            dueCount={flashcards.filter((c) => c.dueDate <= Date.now()).length}
            currentPage={currentPage}
            pageCount={activeDoc?.pageCount ?? 0}
            activeDocTitle={activeDoc?.title}
            onOpenSettings={() =>
              setActivePluginId((prev) => (prev === 'study-buddy' ? null : 'study-buddy'))
            }
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </div>
  );
}
