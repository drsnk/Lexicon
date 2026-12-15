import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateSM2,
  clearInkStrokesOnPage,
  DEFAULT_SETTINGS,
  deleteDocument,
  deleteFlashcard,
  deleteFocusPin,
  deleteHighlight,
  deleteInkStroke,
  getAllDocuments,
  getFlashcardsByDoc,
  getFocusPinsByDoc,
  getHighlightsByDoc,
  getInkStrokesByDoc,
  getPageText,
  getPdfBlob,
  getStudyPageInfo,
  loadSettings,
  saveDocument,
  saveFlashcard,
  saveFocusPin,
  saveHighlight,
  saveInkStroke,
  savePdfBlob,
  saveSettings,
  updateDocumentMeta,
  type AppSettings,
  type AppTheme,
  type CitationRef,
  type CloudByokConfig,
  type CustomMlcModelRecord,
  type FlashcardRecord,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type InkStrokeRecord,
  type LexiconDocument,
  type NormalizedRect,
  type PageCropConfig,
  type ReaderMode,
  type SrsRating,
  type StudyTag,
  type TocItem,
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
  buildSmartClozeFromSelection,
  createEmptyDraft,
  extractClozeAnswers,
  type ComposerCardType,
  type FlashcardDraft,
} from './utils/flashcardUtils';
import { generateSamplePdfs } from './utils/samplePdfs';
import { getAIProvider, getAllAvailableLocalModels, type WebLLMProgress } from './ai/AIProvider';
import type { RagSearchHit } from './workers/rag.worker';
import { TopUtilityBar } from './components/TopUtilityBar';
import { LeftSidebar, type FlashcardPanelTab } from './components/LeftSidebar';
import { CenterCanvas, type PageJumpRequest } from './components/CenterCanvas';
import { RightCompanion, type CompanionTab } from './components/RightCompanion';
import { LibraryDrawer } from './components/LibraryDrawer';
import { AIConfigModal } from './components/AIConfigModal';
import { SettingsModal } from './components/SettingsModal';
import { ToolsInfoModal } from './components/ToolsInfoModal';

export default function App() {
  const aiProvider = useMemo(() => getAIProvider(), []);

  // Core workspace state
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [documents, setDocuments] = useState<LexiconDocument[]>([]);
  const [openDocIds, setOpenDocIds] = useState<string[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Panes & Resizable Splitters (Left = Flashcards Review & Create, Right = Optional Outline/Marks/Concepts Drawer)
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(336);
  const [rightWidth, setRightWidth] = useState(340);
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

  // Per-document persisted study data
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [focusPins, setFocusPins] = useState<FocusPinRecord[]>([]);
  const [inkStrokes, setInkStrokes] = useState<InkStrokeRecord[]>([]);
  const [deckNotice, setDeckNotice] = useState<string | null>(null);
  const [requestedDragTool, setRequestedDragTool] = useState<'none' | 'snip-card' | 'ocr'>('none');
  const [requestedSnipMode, setRequestedSnipMode] = useState<'image' | 'occlusion'>('image');

  const [flashcards, setFlashcards] = useState<FlashcardRecord[]>([]);
  const [cardDraft, setCardDraft] = useState<FlashcardDraft>(() => createEmptyDraft(1, 'qa'));
  const [savedCardToast, setSavedCardToast] = useState<{
    cardId: string;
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

  // Apply high-contrast theme immediately to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next).catch(console.error);
  }, []);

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

      // Seed 2 starter tagged highlights so users can test strict highlight-only quiz/cards right away
      if (studyPage1 && p1Para) {
        await saveHighlight({
          id: `seed-hl-1-${primary.id.slice(0, 6)}`,
          docId: primary.id,
          page: studyPage1.page,
          text: p1Para.text,
          color: 'yellow',
          rects: [p1Para.bbox],
          note: 'Core definition of Testing Effect',
          tags: ['quiz', 'cards'],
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
          tags: ['quiz', 'cards', 'table'],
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
        tags: ['cards'],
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
            } else {
              upgraded.push(d);
            }
          }
          if (migrated) docs = upgraded;
        }

        if (!active) return;

        setDocuments(docs);
        setOpenDocIds(docs.map((d) => d.id));
        if (docs[0]) {
          const firstStudySheet =
            docs[0].pages.find((p) => !p.isFrontMatter)?.page ?? docs[0].lastPage ?? 1;
          const initialPage = docs[0].lastPage || firstStudySheet;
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
    if (!activeDocId) return;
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

  const lastPageSaveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (lastPageSaveTimerRef.current !== null) {
        window.clearTimeout(lastPageSaveTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showSavedToast = useCallback((cardId: string, label: string, pageLabel: string) => {
    setSavedCardToast({ cardId, label, pageLabel });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setSavedCardToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const handlePassivePageChange = useCallback(
    (page: number) => {
      setCurrentPage((prev) => (prev === page ? prev : page));
      if (!activeDoc) return;
      if (lastPageSaveTimerRef.current !== null) {
        window.clearTimeout(lastPageSaveTimerRef.current);
      }
      const docId = activeDoc.id;
      lastPageSaveTimerRef.current = window.setTimeout(() => {
        updateDocumentMeta(docId, { lastPage: page, lastOpenedAt: Date.now() }).catch(() => {});
      }, 1200);
    },
    [activeDoc]
  );

  const handleJumpToTarget = useCallback(
    (target: { docId: string; page: number; bbox?: NormalizedRect; flash?: boolean }) => {
      if (!openDocIds.includes(target.docId)) {
        setOpenDocIds((prev) => [...prev, target.docId]);
      }
      if (activeDocId !== target.docId) {
        setActiveDocId(target.docId);
      }
      setCurrentPage(target.page);
      setPageJumpRequest({
        docId: target.docId,
        page: target.page,
        bbox: target.bbox,
        flash: target.flash ?? Boolean(target.bbox),
        nonce: Date.now() + Math.random(),
      });
    },
    [activeDocId, openDocIds]
  );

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
      kind: FocusPinRecord['kind'];
      label: string;
      text: string;
      page: number;
      bbox?: NormalizedRect;
      tags?: StudyTag[];
      imageDataUrl?: string;
      occlusionRects?: NormalizedRect[];
    }) => {
      if (!activeDoc) return;
      const pin: FocusPinRecord = {
        id: `fp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: activeDoc.id,
        kind: payload.kind,
        label: payload.label,
        text: payload.text,
        page: payload.page,
        bbox: payload.bbox,
        tags: payload.tags && payload.tags.length > 0 ? payload.tags : ['quiz', 'cards'],
        imageDataUrl: payload.imageDataUrl,
        occlusionRects: payload.occlusionRects,
        createdAt: Date.now(),
      };
      await saveFocusPin(pin);
      setFocusPins((prev) => [...prev, pin]);
      setDeckNotice(null);
    },
    [activeDoc]
  );

  const handleRemoveFocusPin = async (pinId: string) => {
    await deleteFocusPin(pinId);
    setFocusPins((prev) => prev.filter((p) => p.id !== pinId));
  };

  const handleTogglePinTag = async (pinId: string, tag: StudyTag) => {
    const existing = focusPins.find((p) => p.id === pinId);
    if (!existing) return;
    const prevTags = existing.tags ?? [];
    const nextTags = prevTags.includes(tag)
      ? prevTags.filter((t) => t !== tag)
      : [...prevTags, tag];
    const updated: FocusPinRecord = { ...existing, tags: nextTags };
    setFocusPins((prev) => prev.map((p) => (p.id === pinId ? updated : p)));
    await saveFocusPin(updated);
  };

  // Stylus / Ink stroke persistence handlers
  const handleSaveInkStroke = useCallback(async (stroke: InkStrokeRecord) => {
    setInkStrokes((prev) => [...prev, stroke]);
    await saveInkStroke(stroke);
  }, []);

  const handleDeleteInkStroke = useCallback(async (id: string) => {
    setInkStrokes((prev) => prev.filter((s) => s.id !== id));
    await deleteInkStroke(id);
  }, []);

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
  const handleImportFiles = async (files: FileList) => {
    setImportingPdf(true);
    setImportError(null);
    setImportStatus('Preparing PDF import...');
    try {
      const newlyAdded: LexiconDocument[] = [];
      for (const file of Array.from(files)) {
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') continue;
        const parsed = await parsePdfDocument(
          file,
          { fileName: file.name, folder: 'Library' },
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
    await deleteDocument(docId);
    const refreshed = await getAllDocuments();
    setDocuments(refreshed);
    setOpenDocIds((prev) => prev.filter((id) => id !== docId));
    if (activeDocId === docId) {
      setActiveDocId(refreshed[0]?.id ?? null);
      setCurrentPage(refreshed[0]?.lastPage ?? 1);
    }
    await syncRagIndex(refreshed);
  };

  // Highlight CRUD with Study Tags
  const handleCreateHighlight = async (payload: {
    page: number;
    text: string;
    color: HighlightColor;
    rects: NormalizedRect[];
    tags?: StudyTag[];
  }) => {
    if (!activeDoc) return;
    const hl: HighlightRecord = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docId: activeDoc.id,
      page: payload.page,
      text: payload.text,
      color: payload.color,
      rects: payload.rects,
      note: '',
      tags: payload.tags && payload.tags.length > 0 ? payload.tags : ['quiz', 'cards'],
      createdAt: Date.now(),
    };
    await saveHighlight(hl);
    setHighlights((prev) => [...prev, hl].sort((a, b) => a.page - b.page));
    setDeckNotice(null);
  };

  const handleDeleteHighlight = async (id: string) => {
    await deleteHighlight(id);
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  };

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
    const prevTags = existing.tags ?? [];
    const nextTags = prevTags.includes(tag)
      ? prevTags.filter((t) => t !== tag)
      : [...prevTags, tag];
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
          tags: ['cards'],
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

  // Streamlined, zero-interruption Front / Back text capture:
  // Tap Front on one passage, keep reading, tap Back on the answer -> auto-saves card!
  const handleCaptureTextToFront = useCallback(
    async (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.trim();
      if (!clean) return;

      const hasStagedBack =
        !cardDraft.editingCardId &&
        (cardDraft.back.trim().length > 0 ||
          (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back'));

      if (hasStagedBack) {
        const isImageBack = Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back';
        const now = Date.now();
        const card: FlashcardRecord = {
          id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page,
          type: isImageBack ? 'image' : 'qa',
          front: clean,
          back: cardDraft.back.trim() || 'See image',
          sourceQuote: clean,
          bbox: rects[0] ?? cardDraft.bbox,
          imageDataUrl: cardDraft.imageDataUrl,
          imageSide: isImageBack ? 'back' : undefined,
          tags: ['cards'],
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000,
          lastReviewedAt: null,
          createdAt: now,
        };
        await saveFlashcard(card);
        setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
        setCardDraft(createEmptyDraft(page, 'qa'));
        showSavedToast(
          card.id,
          isImageBack ? 'Image card' : 'Front/Back card',
          getStudyPageInfo(activeDoc, page).label
        );
        return;
      }

      setCardDraft((prev) => ({
        ...prev,
        type: prev.type === 'cloze' || prev.type === 'image-occlusion' ? 'qa' : prev.type,
        front: clean,
        sourceQuote: prev.sourceQuote || clean,
        page,
        bbox: rects[0] ?? prev.bbox,
      }));
    },
    [activeDoc, cardDraft, showSavedToast]
  );

  const handleCaptureTextToBack = useCallback(
    async (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.trim();
      if (!clean) return;

      const hasStagedFront =
        !cardDraft.editingCardId &&
        (cardDraft.front.trim().length > 0 ||
          (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'front'));

      if (hasStagedFront) {
        const isImageFront = Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'front';
        const now = Date.now();
        const targetPage = cardDraft.page || page;
        const card: FlashcardRecord = {
          id: `fc-qa-${now}-${Math.random().toString(36).slice(2, 5)}`,
          docId: activeDoc.id,
          page: targetPage,
          type: isImageFront ? 'image' : 'qa',
          front: cardDraft.front.trim() || 'Identify this figure',
          back: clean,
          sourceQuote: cardDraft.sourceQuote || clean,
          bbox: cardDraft.bbox ?? rects[0],
          imageDataUrl: cardDraft.imageDataUrl,
          imageSide: isImageFront ? 'front' : undefined,
          tags: ['cards'],
          interval: 1,
          repetitions: 0,
          easeFactor: 2.5,
          dueDate: now - 1000,
          lastReviewedAt: null,
          createdAt: now,
        };
        await saveFlashcard(card);
        setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
        setCardDraft(createEmptyDraft(page, 'qa'));
        showSavedToast(
          card.id,
          isImageFront ? 'Image card' : 'Front/Back card',
          getStudyPageInfo(activeDoc, targetPage).label
        );
        return;
      }

      setCardDraft((prev) => ({
        ...prev,
        type: prev.type === 'cloze' || prev.type === 'image-occlusion' ? 'qa' : prev.type,
        back: clean,
        sourceQuote: prev.sourceQuote || clean,
        page,
        bbox: prev.bbox ?? rects[0],
      }));
    },
    [activeDoc, cardDraft, showSavedToast]
  );

  // Instant 1-tap Cloze creation from PDF text selection (auto-expands short phrase into surrounding sentence)
  const handleQuickClozeFromSelection = useCallback(
    async (text: string, page: number, rects: NormalizedRect[]) => {
      if (!activeDoc) return;
      const clean = text.trim();
      if (!clean) return;

      let paragraphs =
        (activeDoc.pages[page - 1]?.page === page
          ? activeDoc.pages[page - 1]
          : activeDoc.pages.find((p) => p.page === page)
        )?.paragraphs ?? [];
      if (paragraphs.length === 0) {
        const stored = await getPageText(activeDoc.id, page).catch(() => undefined);
        if (stored && stored.paragraphs.length > 0) {
          paragraphs = stored.paragraphs;
        }
      }

      const built = buildSmartClozeFromSelection(clean, paragraphs);
      const now = Date.now();
      const card: FlashcardRecord = {
        id: `fc-clz-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: activeDoc.id,
        page,
        type: 'cloze',
        front: built.front,
        back: built.back,
        sourceQuote: built.sourceQuote,
        bbox: rects[0],
        tags: ['cards'],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      };
      await saveFlashcard(card);
      setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
      showSavedToast(card.id, 'Cloze card', getStudyPageInfo(activeDoc, page).label);
    },
    [activeDoc, showSavedToast]
  );

  // Save Image Flashcard directly from Unified Snip Studio without interrupting reading
  const handleCreateImageCard = useCallback(
    async (payload: {
      page: number;
      front: string;
      back: string;
      sourceQuote: string;
      bbox: NormalizedRect;
      imageDataUrl: string;
      imageSide: 'front' | 'back';
    }) => {
      if (!activeDoc) return;
      const now = Date.now();
      const card: FlashcardRecord = {
        id: `fc-img-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: activeDoc.id,
        page: payload.page,
        type: 'image',
        front: payload.front.trim() || (payload.imageSide === 'front' ? 'Identify this figure' : ''),
        back: payload.back.trim() || (payload.imageSide === 'back' ? 'Visual reference' : ''),
        sourceQuote: payload.sourceQuote || payload.front || payload.back,
        bbox: payload.bbox,
        imageDataUrl: payload.imageDataUrl,
        imageSide: payload.imageSide,
        tags: ['cards'],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      };
      await saveFlashcard(card);
      setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
      showSavedToast(card.id, 'Image card', getStudyPageInfo(activeDoc, payload.page).label);
    },
    [activeDoc, showSavedToast]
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
      setCardDraft((prev) => ({
        ...prev,
        type: prev.type === 'image-occlusion' ? 'image-occlusion' : 'image',
        imageDataUrl: payload.imageDataUrl,
        imageSide: payload.side,
        page: payload.page,
        bbox: payload.bbox,
        sourceQuote: prev.sourceQuote || payload.text,
      }));
    },
    []
  );

  // Direct Image Occlusion Flashcard Creator (stays non-intrusive, shows toast with Edit/Undo)
  const handleCreateOcclusionCard = useCallback(
    async (payload: {
      page: number;
      label: string;
      text: string;
      bbox: NormalizedRect;
      imageDataUrl: string;
      occlusionRects: NormalizedRect[];
    }) => {
      if (!activeDoc) return;
      const now = Date.now();
      const card: FlashcardRecord = {
        id: `fc-occ-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: activeDoc.id,
        page: payload.page,
        type: 'image-occlusion',
        front: payload.label.trim() || `Occluded diagram (p. ${getStudyPageInfo(activeDoc, payload.page).label})`,
        back: payload.text || payload.label,
        sourceQuote: payload.text || payload.label,
        bbox: payload.bbox,
        imageDataUrl: payload.imageDataUrl,
        occlusionRects: payload.occlusionRects,
        tags: ['image-occlusion', 'cards'],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      };
      await saveFlashcard(card);
      setFlashcards((prev) => [card, ...prev].sort((a, b) => a.dueDate - b.dueDate));
      showSavedToast(
        card.id,
        `Occlusion card (${payload.occlusionRects.length})`,
        getStudyPageInfo(activeDoc, payload.page).label
      );
    },
    [activeDoc, showSavedToast]
  );

  // Save or update card from LeftSidebar Create/Edit composer
  const handleSaveDraft = useCallback(
    async (draft: FlashcardDraft) => {
      if (!activeDoc) return;
      const now = Date.now();
      const existing = draft.editingCardId
        ? flashcards.find((c) => c.id === draft.editingCardId)
        : undefined;

      const resolvedType =
        draft.type === 'qa' && draft.imageDataUrl ? 'image' : draft.type;

      let front = draft.front.trim();
      let back = draft.back.trim();

      if (resolvedType === 'cloze') {
        const answers = extractClozeAnswers(front);
        if (!back && answers.length > 0) back = answers.join(' · ');
      } else if (resolvedType === 'image') {
        if (!front && draft.imageSide === 'front') front = 'Identify this figure';
        if (!back && draft.imageSide === 'back') back = 'Visual reference';
      } else if (resolvedType === 'image-occlusion') {
        if (!front) front = `Occluded diagram (p. ${getStudyPageInfo(activeDoc, draft.page || currentPage).label})`;
      }

      const card: FlashcardRecord = {
        id: existing?.id ?? `fc-${resolvedType}-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: activeDoc.id,
        page: draft.page || currentPage,
        type: resolvedType,
        front,
        back,
        sourceQuote: draft.sourceQuote || front || back,
        bbox: draft.bbox,
        imageDataUrl:
          resolvedType === 'image' || resolvedType === 'image-occlusion'
            ? draft.imageDataUrl
            : undefined,
        imageSide: resolvedType === 'image' ? draft.imageSide : undefined,
        occlusionRects: resolvedType === 'image-occlusion' ? draft.occlusionRects : undefined,
        tags: resolvedType === 'image-occlusion' ? ['image-occlusion', 'cards'] : ['cards'],
        interval: existing?.interval ?? 1,
        repetitions: existing?.repetitions ?? 0,
        easeFactor: existing?.easeFactor ?? 2.5,
        dueDate: existing?.dueDate ?? now - 1000,
        lastReviewedAt: existing?.lastReviewedAt ?? null,
        createdAt: existing?.createdAt ?? now,
      };

      await saveFlashcard(card);
      setFlashcards((prev) => {
        const filtered = prev.filter((c) => c.id !== card.id);
        return [card, ...filtered].sort((a, b) => a.dueDate - b.dueDate);
      });
      setCardDraft(createEmptyDraft(currentPage, draft.type));
      if (existing) {
        setFlashcardTab('review');
      }
      const typeLabel =
        resolvedType === 'cloze'
          ? 'Cloze card'
          : resolvedType === 'image'
          ? 'Image card'
          : resolvedType === 'image-occlusion'
          ? 'Occlusion card'
          : 'Front/Back card';
      showSavedToast(
        card.id,
        existing ? `Updated ${typeLabel}` : typeLabel,
        getStudyPageInfo(activeDoc, card.page).label
      );
    },
    [activeDoc, currentPage, flashcards, showSavedToast]
  );

  const handleStartEditCard = useCallback((card: FlashcardRecord) => {
    const composerType: ComposerCardType =
      card.type === 'cloze'
        ? 'cloze'
        : card.type === 'image'
        ? 'image'
        : card.type === 'image-occlusion'
        ? 'image-occlusion'
        : 'qa';
    setCardDraft({
      editingCardId: card.id,
      type: composerType,
      front: card.front,
      back: card.back,
      sourceQuote: card.sourceQuote,
      page: card.page,
      bbox: card.bbox,
      imageDataUrl: card.imageDataUrl,
      imageSide: card.imageSide ?? 'front',
      occlusionRects: card.occlusionRects ?? [],
    });
    setLeftPaneOpen(true);
    setFlashcardTab('create');
  }, []);

  const handleEditSavedCard = useCallback(
    (cardId: string) => {
      const target = flashcards.find((c) => c.id === cardId);
      if (target) {
        setSavedCardToast(null);
        handleStartEditCard(target);
      }
    },
    [flashcards, handleStartEditCard]
  );

  const handleRequestPdfSnip = useCallback((mode: 'image' | 'occlusion') => {
    setRequestedSnipMode(mode);
    setRequestedDragTool('snip-card');
  }, []);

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
          tags: ['cards'],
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

  const handleRateFlashcard = async (cardId: string, rating: SrsRating) => {
    const card = flashcards.find((c) => c.id === cardId);
    if (!card) return;
    const nextStats = calculateSM2(card, rating);
    const updated: FlashcardRecord = {
      ...card,
      ...nextStats,
      lastReviewedAt: Date.now(),
    };
    await saveFlashcard(updated);
    setFlashcards((prev) =>
      prev.map((c) => (c.id === cardId ? updated : c)).sort((a, b) => a.dueDate - b.dueDate)
    );
  };

  const handleDeleteFlashcard = useCallback(async (cardId: string) => {
    await deleteFlashcard(cardId);
    setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
  }, []);

  const handleUndoSavedCard = useCallback(
    async (cardId: string) => {
      setSavedCardToast(null);
      await handleDeleteFlashcard(cardId);
    },
    [handleDeleteFlashcard]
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

  const aiEnabled = Boolean(settings.aiEnabled);
  const aiIsCloud = Boolean(settings.cloudByok.enabled && settings.cloudByok.apiKey.trim());
  const aiIsWebLLM = Boolean(loadedWebLLMModel && !aiIsCloud);

  const activeDraftHint = useMemo(() => {
    if (cardDraft.editingCardId) return null;
    if (leftPaneOpen && flashcardTab === 'create') return null;
    const hasFront =
      cardDraft.front.trim().length > 0 ||
      (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'front');
    const hasBack =
      cardDraft.back.trim().length > 0 ||
      (Boolean(cardDraft.imageDataUrl) && cardDraft.imageSide === 'back');
    const hasImage = Boolean(cardDraft.imageDataUrl);
    if (!hasFront && !hasBack && !hasImage) return null;
    const preview =
      cardDraft.front.trim() ||
      cardDraft.back.trim() ||
      (hasImage ? `Snipped image (${cardDraft.imageSide})` : '');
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
        aiEnabled={aiEnabled}
        aiEngineLabel={aiEngineLabel}
        aiIsCloud={aiIsCloud}
        aiIsWebLLM={aiIsWebLLM}
        onOpenLibrary={() => setLibraryOpen(true)}
        onToggleLeftPane={() => setLeftPaneOpen((v) => !v)}
        onToggleRightPane={() => setRightPaneOpen((v) => !v)}
        onSelectDocTab={(docId) => {
          setActiveDocId(docId);
          const target = documents.find((d) => d.id === docId);
          const p = target?.lastPage || 1;
          setCurrentPage(p);
          setPageJumpRequest({ docId, page: p, flash: false, nonce: Date.now() + Math.random() });
        }}
        onCloseDocTab={(docId) => {
          setOpenDocIds((prev) => {
            const next = prev.filter((id) => id !== docId);
            if (activeDocId === docId) {
              setActiveDocId(next[0] ?? null);
              setCurrentPage(1);
            }
            return next;
          });
        }}
        onChangeReaderMode={(mode: ReaderMode) =>
          persistSettings({ ...settings, readerMode: mode })
        }
        onOpenAiConfig={() => {
          setAiModalTab('local');
          setAiModalOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {booting ? (
        <div className="flex-1 flex items-center justify-center bg-metro-bg">
          <div className="border border-metro-border bg-metro-surface px-5 py-4 text-xs font-mono text-metro-ink space-y-1">
            <div className="font-semibold">Initializing Lexicon Local Workspace</div>
            <div className="text-metro-muted">
              Loading IndexedDB corpus, text-matched study outlines, and concept graph...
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
                onResetDraft={(type) => setCardDraft(createEmptyDraft(currentPage, type ?? 'qa'))}
                onSaveDraft={handleSaveDraft}
                onStartEditCard={handleStartEditCard}
                onRequestPdfSnip={handleRequestPdfSnip}
                onGenerateAiCloze={handleGenerateAiCloze}
                onRateFlashcard={handleRateFlashcard}
                onDeleteFlashcard={handleDeleteFlashcard}
                onJumpToCitation={handleJumpToCitation}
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

          {/* PANE 2: CENTER VIRTUALIZED PDF READER + SELECTION TOOLS + STYLUS ANNOTATIONS */}
          <CenterCanvas
            doc={activeDoc}
            aiEnabled={aiEnabled}
            currentPage={currentPage}
            pageCount={activeDoc?.pageCount ?? 0}
            readerMode={settings.readerMode}
            zoom={settings.zoom}
            fitToWidth={settings.fitToWidth}
            pageCrop={settings.pageCrop}
            writingConfig={settings.writing}
            highlights={highlights}
            focusPins={focusPins}
            inkStrokes={inkStrokes}
            pageJumpRequest={pageJumpRequest}
            requestedDragTool={requestedDragTool}
            requestedSnipMode={requestedSnipMode}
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
            onCreateHighlight={handleCreateHighlight}
            onToggleHighlightTag={handleToggleHighlightTag}
            onDeleteHighlight={handleDeleteHighlight}
            onAddFocusPin={handleAddFocusPin}
            onTogglePinTag={handleTogglePinTag}
            onRemoveFocusPin={handleRemoveFocusPin}
            onCaptureTextToFront={handleCaptureTextToFront}
            onCaptureTextToBack={handleCaptureTextToBack}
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
          />

          {/* PANE 3: OPTIONAL RIGHT STUDY DRAWER (OUTLINE, MARKS, CONCEPTS) */}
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

      {/* Drawers & Modals */}
      <LibraryDrawer
        open={libraryOpen}
        documents={documents}
        activeDocId={activeDocId}
        importing={importingPdf}
        importStatus={importStatus}
        importError={importError}
        onClose={() => setLibraryOpen(false)}
        onImportFiles={handleImportFiles}
        onOpenDocument={(docId) => {
          if (!openDocIds.includes(docId)) {
            setOpenDocIds((prev) => [...prev, docId]);
          }
          setActiveDocId(docId);
          const target = documents.find((d) => d.id === docId);
          const p = target?.lastPage || 1;
          setCurrentPage(p);
          setPageJumpRequest({ docId, page: p, flash: false, nonce: Date.now() + Math.random() });
        }}
        onDeleteDocument={handleDeleteDocument}
      />

      {aiEnabled && (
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

      <SettingsModal
        open={settingsOpen}
        theme={settings.theme}
        aiEnabled={aiEnabled}
        aiEngineLabel={aiEngineLabel}
        importedModelCount={settings.customMlcModels.length}
        onClose={() => setSettingsOpen(false)}
        onChangeTheme={(theme: AppTheme) => persistSettings({ ...settings, theme })}
        onToggleAiEnabled={(enabled: boolean) => {
          persistSettings({ ...settings, aiEnabled: enabled });
          if (!enabled) setAiModalOpen(false);
        }}
        onOpenAiImport={(targetTab) => {
          setAiModalTab(targetTab);
          setAiModalOpen(true);
        }}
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
          await syncRagIndex(refreshed);
        }}
      />
      <ToolsInfoModal
        open={toolsInfoOpen}
        aiEnabled={aiEnabled}
        aiEngineLabel={aiEngineLabel}
        aiIsCloud={aiIsCloud}
        onClose={() => setToolsInfoOpen(false)}
      />
    </div>
  );
}
