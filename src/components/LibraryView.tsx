import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  CheckSquare,
  Columns2,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Highlighter,
  Layers,
  LayoutGrid,
  Library,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  getAllFlashcards,
  getAllHighlights,
  type LexiconDocument,
} from '../db/schema';
import { PdfCoverThumb } from '../features/library/PdfCoverThumb';
import {
  addSavedFolder,
  listUniqueFolders,
  loadSavedFolders,
  normalizeFolderName,
  removeSavedFolder,
  renameSavedFolder,
} from '../features/library/folderHelpers';

interface LibraryViewProps {
  documents: LexiconDocument[];
  openDocIds: string[];
  activeDocId: string | null;
  activeDocTitle?: string | null;
  splitDocId?: string | null;
  canOpenInSplit?: boolean;
  importing: boolean;
  importStatus?: string | null;
  importError?: string | null;
  canReturnToReader: boolean;
  onReturnToReader: () => void;
  onImportFiles: (files: FileList, targetFolder?: string) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onOpenInSplit?: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
  onMoveDocumentsToFolder?: (docIds: string[], folder: string) => void | Promise<void>;
}

type SortKey = 'recent' | 'title' | 'progress' | 'pages';
type ViewMode = 'grid' | 'list';

interface DocStudyStats {
  highlights: number;
  cards: number;
  dueCards: number;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getProgressPct(doc: LexiconDocument): number {
  const total = Math.max(1, doc.pageCount || doc.studyPageCount || 1);
  const current = Math.max(1, Math.min(total, doc.lastPage || 1));
  if (current <= 1 && doc.lastOpenedAt <= doc.addedAt) return 0;
  return Math.min(100, Math.round((current / total) * 100));
}

function formatRelativeTime(ts: number): string {
  if (!ts) return '—';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

const VIEW_PREF_KEY = 'lexicon-library-view-v2';

export const LibraryView: React.FC<LibraryViewProps> = ({
  documents,
  openDocIds,
  activeDocId,
  activeDocTitle,
  splitDocId,
  canOpenInSplit = false,
  importing,
  importStatus,
  importError,
  canReturnToReader,
  onReturnToReader,
  onImportFiles,
  onOpenDocument,
  onOpenInSplit,
  onDeleteDocument,
  onMoveDocumentsToFolder,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [savedFolders, setSavedFolders] = useState<string[]>(() => loadSavedFolders());
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolder, setRenamingFolder] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState(false);
  const [dropFolderTarget, setDropFolderTarget] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [bulkFolderInput, setBulkFolderInput] = useState('');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return window.localStorage.getItem(VIEW_PREF_KEY) === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [statsByDoc, setStatsByDoc] = useState<Record<string, DocStudyStats>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_PREF_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [allHl, allCards] = await Promise.all([getAllHighlights(), getAllFlashcards()]);
        if (cancelled) return;
        const now = Date.now();
        const next: Record<string, DocStudyStats> = {};
        for (const h of allHl) {
          const entry = next[h.docId] ?? { highlights: 0, cards: 0, dueCards: 0 };
          entry.highlights += 1;
          next[h.docId] = entry;
        }
        for (const c of allCards) {
          const entry = next[c.docId] ?? { highlights: 0, cards: 0, dueCards: 0 };
          entry.cards += 1;
          if (c.dueDate <= now) entry.dueCards += 1;
          next[c.docId] = entry;
        }
        setStatsByDoc(next);
      } catch {
        // leave stats empty if IndexedDB query fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documents.length]);

  const openSet = useMemo(() => new Set(openDocIds), [openDocIds]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const totalStats = useMemo(() => {
    let pages = 0;
    let highlights = 0;
    let cards = 0;
    let due = 0;
    for (const d of documents) pages += d.studyPageCount || d.pageCount || 0;
    for (const s of Object.values(statsByDoc)) {
      highlights += s.highlights;
      cards += s.cards;
      due += s.dueCards;
    }
    return { docs: documents.length, pages, highlights, cards, due };
  }, [documents, statsByDoc]);

  const folderOptions = useMemo(
    () => listUniqueFolders(documents, savedFolders),
    [documents, savedFolders]
  );

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      const f = normalizeFolderName(d.folder);
      map.set(f, (map.get(f) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const activeCustomFolder =
    folderFilter !== 'all' && folderFilter.toLowerCase() !== 'library' ? folderFilter : null;

  const visibleDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = documents.filter((d) => {
      if (q && !d.title.toLowerCase().includes(q) && !d.fileName.toLowerCase().includes(q)) {
        return false;
      }
      if (folderFilter !== 'all' && normalizeFolderName(d.folder) !== folderFilter) {
        return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'progress') return getProgressPct(b) - getProgressPct(a);
      if (sortBy === 'pages') return (b.pageCount || 0) - (a.pageCount || 0);
      return (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0);
    });
    return filtered;
  }, [documents, query, sortBy, folderFilter]);

  // Keep focusedIndex in bounds and drop deleted IDs from selection
  useEffect(() => {
    const validIds = new Set(documents.map((d) => d.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [documents]);

  useEffect(() => {
    if (visibleDocs.length === 0) {
      setFocusedIndex(-1);
    } else if (focusedIndex >= visibleDocs.length) {
      setFocusedIndex(visibleDocs.length - 1);
    }
  }, [visibleDocs.length, focusedIndex]);

  // Keyboard navigation: ArrowUp/Down (or j/k), Enter to open, S for Split View, Escape to clear
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      );
      if (e.key === 'Escape') {
        if (confirmBulkDelete) {
          setConfirmBulkDelete(false);
          e.preventDefault();
          return;
        }
        if (confirmDeleteId) {
          setConfirmDeleteId(null);
          e.preventDefault();
          return;
        }
        if (selectedIds.length > 0) {
          setSelectedIds([]);
          e.preventDefault();
          return;
        }
        if (!inInput && canReturnToReader) {
          onReturnToReader();
          e.preventDefault();
        }
        return;
      }
      if (inInput || e.metaKey || e.ctrlKey || e.altKey || visibleDocs.length === 0) return;

      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        setFocusedIndex((idx) => Math.min(visibleDocs.length - 1, idx < 0 ? 0 : idx + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        setFocusedIndex((idx) => Math.max(0, idx < 0 ? 0 : idx - 1));
      } else if (e.key === 'Enter' && focusedIndex >= 0 && visibleDocs[focusedIndex]) {
        e.preventDefault();
        onOpenDocument(visibleDocs[focusedIndex].id);
      } else if (
        (e.key === 's' || e.key === 'S') &&
        canOpenInSplit &&
        onOpenInSplit &&
        focusedIndex >= 0 &&
        visibleDocs[focusedIndex]
      ) {
        e.preventDefault();
        onOpenInSplit(visibleDocs[focusedIndex].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    visibleDocs,
    focusedIndex,
    selectedIds.length,
    confirmDeleteId,
    confirmBulkDelete,
    canReturnToReader,
    canOpenInSplit,
    onReturnToReader,
    onOpenDocument,
    onOpenInSplit,
  ]);

  const toggleSelectId = (docId: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const allVisibleSelected =
    visibleDocs.length > 0 && visibleDocs.every((d) => selectedSet.has(d.id));

  const toggleSelectAllVisible = () => {
    setConfirmBulkDelete(false);
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleDocs.map((d) => d.id));
    }
  };

  const handleBulkDelete = () => {
    for (const id of selectedIds) {
      onDeleteDocument(id);
    }
    setSelectedIds([]);
    setConfirmBulkDelete(false);
  };

  const recentDoc = useMemo(() => {
    if (documents.length === 0) return null;
    return [...documents].sort(
      (a, b) => (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0)
    )[0];
  }, [documents]);

  const handleCreateFolder = () => {
    const clean = normalizeFolderName(newFolderName);
    if (!newFolderName.trim()) return;
    if (clean.toLowerCase() !== 'library') {
      const next = addSavedFolder(clean);
      setSavedFolders(next);
      setFolderFilter(clean);
    }
    setNewFolderName('');
    setCreatingFolder(false);
    setConfirmDeleteFolder(false);
    setRenamingFolder(false);
  };

  const handleRenameFolderSubmit = async () => {
    if (!activeCustomFolder) return;
    const nextName = normalizeFolderName(renameDraft);
    if (!renameDraft.trim() || nextName === activeCustomFolder) {
      setRenamingFolder(false);
      return;
    }
    const idsInFolder = documents
      .filter((d) => normalizeFolderName(d.folder) === activeCustomFolder)
      .map((d) => d.id);
    const updatedFolders = renameSavedFolder(activeCustomFolder, nextName);
    setSavedFolders(updatedFolders);
    if (idsInFolder.length > 0 && onMoveDocumentsToFolder) {
      await onMoveDocumentsToFolder(idsInFolder, nextName);
    }
    setFolderFilter(nextName);
    setRenamingFolder(false);
    setRenameDraft('');
  };

  const handleDeleteFolderConfirm = async () => {
    if (!activeCustomFolder) return;
    const idsInFolder = documents
      .filter((d) => normalizeFolderName(d.folder) === activeCustomFolder)
      .map((d) => d.id);
    if (idsInFolder.length > 0 && onMoveDocumentsToFolder) {
      await onMoveDocumentsToFolder(idsInFolder, 'Library');
    }
    setSavedFolders(removeSavedFolder(activeCustomFolder));
    setConfirmDeleteFolder(false);
    setFolderFilter('all');
  };

  const handleMoveSingleDoc = (docId: string, folder: string) => {
    if (!onMoveDocumentsToFolder) return;
    const clean = normalizeFolderName(folder);
    if (clean.toLowerCase() !== 'library') {
      setSavedFolders(addSavedFolder(clean));
    }
    void onMoveDocumentsToFolder([docId], clean);
  };

  const handleDocDragStart = (e: React.DragEvent, docId: string) => {
    const ids = selectedSet.has(docId) ? selectedIds : [docId];
    e.dataTransfer.setData('application/x-lexicon-doc-ids', JSON.stringify(ids));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleFolderDrop = (e: React.DragEvent, targetFolder: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropFolderTarget(null);
    if (!onMoveDocumentsToFolder) return;
    const raw = e.dataTransfer.getData('application/x-lexicon-doc-ids');
    if (!raw) return;
    try {
      const ids = JSON.parse(raw);
      if (Array.isArray(ids) && ids.length > 0) {
        const clean = normalizeFolderName(targetFolder);
        if (clean.toLowerCase() !== 'library') {
          setSavedFolders(addSavedFolder(clean));
        }
        void onMoveDocumentsToFolder(
          ids.filter((id): id is string => typeof id === 'string'),
          clean
        );
        setSelectedIds([]);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.getData('application/x-lexicon-doc-ids')) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportFiles(
        e.dataTransfer.files,
        activeCustomFolder ?? undefined
      );
    }
  };

  return (
    <main
      data-ui-id="integrated-library-view"
      className="fixed inset-0 z-40 bg-metro-bg flex flex-col overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-lexicon-doc-ids')) return;
        e.preventDefault();
        if (!isDraggingOver) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Integrated Library Header Bar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-metro-border bg-metro-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {canReturnToReader && (
            <button
              type="button"
              onClick={onReturnToReader}
              title={activeDocTitle ? `Back to ${activeDocTitle}` : 'Back to Reader'}
              aria-label="Back to Reader"
              className="h-7 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent hover:text-metro-accent rounded-[2px] flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reader</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <Library className="w-4 h-4 text-metro-accent shrink-0" />
            <h1 className="text-sm font-semibold text-metro-ink truncate">Library</h1>
            <span className="text-[11px] font-mono tabular-nums text-metro-muted">
              {totalStats.docs}
            </span>
          </div>
          <div className="hidden md:flex items-center gap-3 pl-3 ml-1 border-l border-metro-border text-[11px] font-mono tabular-nums text-metro-muted">
            <span className="inline-flex items-center gap-1" title="Total highlights">
              <Highlighter className="w-3 h-3" />
              {totalStats.highlights}
            </span>
            <span className="inline-flex items-center gap-1" title="Total flashcards">
              <Layers className="w-3 h-3" />
              {totalStats.cards}
              {totalStats.due > 0 && (
                <span className="text-metro-accent font-semibold">({totalStats.due} due)</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter PDFs..."
              aria-label="Filter library documents"
              className="w-36 sm:w-48 h-7 pl-7 pr-6 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center border border-metro-border bg-metro-bg rounded-[2px] h-7 px-1.5 gap-1">
            <ArrowUpDown className="w-3 h-3 text-metro-muted shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort documents"
              className="bg-transparent text-[11px] text-metro-ink focus:outline-none cursor-pointer"
            >
              <option value="recent">Recent</option>
              <option value="title">Title</option>
              <option value="progress">Progress</option>
              <option value="pages">Pages</option>
            </select>
          </div>

          <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`h-7 w-7 flex items-center justify-center cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`h-7 w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            data-ui-id="btn-import-pdf"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2.5 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (e.target.files && e.target.files.length > 0) {
                await onImportFiles(e.target.files, activeCustomFolder ?? undefined);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="shrink-0 px-4 py-1.5 border-b border-metro-border bg-metro-accent-soft/60 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="flex items-center gap-1 text-[11px] font-mono text-metro-ink hover:text-metro-accent cursor-pointer"
            >
              {allVisibleSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-metro-accent" />
              ) : (
                <Square className="w-3.5 h-3.5 text-metro-muted" />
              )}
              <span>{selectedIds.length} selected</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setConfirmBulkDelete(false);
              }}
              className="text-[11px] text-metro-muted hover:text-metro-ink cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {onMoveDocumentsToFolder && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const targetFolder = normalizeFolderName(bulkFolderInput);
                  if (!bulkFolderInput.trim()) return;
                  if (targetFolder.toLowerCase() !== 'library') {
                    setSavedFolders(addSavedFolder(targetFolder));
                  }
                  void onMoveDocumentsToFolder(selectedIds, targetFolder);
                  setBulkFolderInput('');
                  setSelectedIds([]);
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  list="lexicon-folder-options"
                  value={bulkFolderInput}
                  onChange={(e) => setBulkFolderInput(e.target.value)}
                  placeholder="Move to folder…"
                  aria-label="Move selected documents to folder"
                  className="h-6 w-32 px-2 text-[11px] bg-metro-surface border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                />
                <datalist id="lexicon-folder-options">
                  {folderOptions.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
                <button
                  type="submit"
                  disabled={!bulkFolderInput.trim()}
                  className="h-6 px-2 border border-metro-border bg-metro-surface hover:border-metro-accent text-[11px] text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <FolderInput className="w-3 h-3" />
                  <span>Move</span>
                </button>
              </form>
            )}
            {confirmBulkDelete ? (
              <>
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="h-6 px-2.5 bg-metro-danger text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
                >
                  Confirm Delete ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-6 px-2 border border-metro-border bg-metro-surface text-[11px] text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="h-6 px-2 border border-metro-danger/60 bg-metro-surface text-metro-danger hover:bg-metro-danger hover:text-white text-[11px] font-medium rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete Selected</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Folder Management & Smart Filter Strip */}
      <div className="shrink-0 px-4 py-1.5 border-b border-metro-border bg-metro-bg flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => {
              setFolderFilter('all');
              setRenamingFolder(false);
              setConfirmDeleteFolder(false);
            }}
            className={`h-6 px-2 text-[10.5px] font-mono rounded-[2px] border cursor-pointer ${
              folderFilter === 'all'
                ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
            }`}
          >
            All ({documents.length})
          </button>

          {folderOptions.map((folder) => {
            const active = folderFilter === folder;
            const isDropTarget = dropFolderTarget === folder;
            const count = folderCounts.get(folder) ?? 0;
            return (
              <button
                key={folder}
                type="button"
                onClick={() => {
                  setFolderFilter(active ? 'all' : folder);
                  setRenamingFolder(false);
                  setConfirmDeleteFolder(false);
                }}
                onDragOver={(e) => {
                  if (!onMoveDocumentsToFolder) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dropFolderTarget !== folder) setDropFolderTarget(folder);
                }}
                onDragLeave={() => {
                  if (dropFolderTarget === folder) setDropFolderTarget(null);
                }}
                onDrop={(e) => handleFolderDrop(e, folder)}
                title={`Click to filter · Drop PDFs here to move into "${folder}"`}
                className={`h-6 px-2 text-[10.5px] font-mono rounded-[2px] border flex items-center gap-1 cursor-pointer ${
                  isDropTarget
                    ? 'border-metro-accent bg-metro-accent text-metro-accent-ink ring-1 ring-metro-accent'
                    : active
                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                    : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
                }`}
              >
                <Folder className="w-2.5 h-2.5 shrink-0" />
                <span>{folder}</span>
                <span className="opacity-70 tabular-nums">{count}</span>
              </button>
            );
          })}

          {creatingFolder ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateFolder();
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingFolder(false);
                    setNewFolderName('');
                  }
                }}
                placeholder="Folder name…"
                aria-label="New folder name"
                className="h-6 w-32 px-2 text-[11px] bg-metro-surface border border-metro-accent rounded-[2px] text-metro-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="h-6 px-2 bg-metro-accent text-metro-accent-ink text-[10.5px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-40"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(false);
                  setNewFolderName('');
                }}
                aria-label="Cancel new folder"
                className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(true);
                setRenamingFolder(false);
                setConfirmDeleteFolder(false);
              }}
              className="h-6 px-2 text-[10.5px] font-mono rounded-[2px] border border-dashed border-metro-border bg-metro-surface text-metro-muted hover:text-metro-accent hover:border-metro-accent flex items-center gap-1 cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" />
              <span>New Folder</span>
            </button>
          )}

          {activeCustomFolder && !creatingFolder && (
            <div className="flex items-center gap-1 pl-1 ml-1 border-l border-metro-border">
              {renamingFolder ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRenameFolderSubmit();
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={40}
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setRenamingFolder(false);
                        setRenameDraft('');
                      }
                    }}
                    aria-label="Rename folder"
                    className="h-6 w-28 px-2 text-[11px] bg-metro-surface border border-metro-accent rounded-[2px] text-metro-ink focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-6 px-2 bg-metro-accent text-metro-accent-ink text-[10.5px] font-semibold rounded-[2px] cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingFolder(false);
                      setRenameDraft('');
                    }}
                    aria-label="Cancel rename"
                    className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-muted rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              ) : confirmDeleteFolder ? (
                <div className="flex items-center gap-1">
                  <span className="text-[10.5px] text-metro-muted">
                    Move PDFs to Library & delete?
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFolderConfirm()}
                    className="h-6 px-2 bg-metro-danger text-white text-[10.5px] font-semibold rounded-[2px] cursor-pointer"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFolder(false)}
                    className="h-6 px-2 border border-metro-border bg-metro-surface text-[10.5px] text-metro-muted rounded-[2px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameDraft(activeCustomFolder);
                      setRenamingFolder(true);
                      setConfirmDeleteFolder(false);
                    }}
                    title={`Rename "${activeCustomFolder}"`}
                    className="h-6 px-1.5 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center gap-1 text-[10px] cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    <span className="hidden sm:inline">Rename</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteFolder(true);
                      setRenamingFolder(false);
                    }}
                    title={`Delete folder "${activeCustomFolder}" (PDFs stay in Library)`}
                    className="h-6 px-1.5 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-danger rounded-[2px] flex items-center gap-1 text-[10px] cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    <span className="hidden sm:inline">Delete</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Status banners */}
      {importing && importStatus && (
        <div className="px-4 py-1.5 border-b border-metro-border bg-metro-accent-soft text-[11px] font-mono text-metro-accent flex items-center gap-2 shrink-0">
          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
          <span className="truncate">{importStatus}</span>
        </div>
      )}
      {importError && (
        <div className="px-4 py-1.5 border-b border-metro-danger bg-metro-surface text-[11px] text-metro-danger shrink-0">
          {importError}
        </div>
      )}

      {/* Drag-and-drop full-pane overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 bg-metro-bg/85 border-2 border-dashed border-metro-accent flex flex-col items-center justify-center gap-2 text-metro-accent pointer-events-none">
          <Upload className="w-8 h-8" />
          <span className="text-sm font-semibold">Drop PDF files to add to Library</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
        {/* Compact Quick Resume Strip */}
        {!query && recentDoc && documents.length > 1 && (
          <div className="border border-metro-border bg-metro-surface rounded-[2px] px-3 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 border border-metro-accent/40 bg-metro-accent-soft text-metro-accent flex items-center justify-center rounded-[2px] shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex flex-wrap items-baseline gap-x-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-metro-muted shrink-0">
                  Resume
                </span>
                <span className="text-xs font-semibold text-metro-ink truncate">
                  {recentDoc.title}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-metro-muted shrink-0">
                  p.{recentDoc.lastPage || 1}/{recentDoc.pageCount} · {getProgressPct(recentDoc)}% ·{' '}
                  {formatRelativeTime(recentDoc.lastOpenedAt || recentDoc.addedAt)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenDocument(recentDoc.id)}
              className="h-6 px-2.5 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] cursor-pointer shrink-0"
            >
              Open
            </button>
          </div>
        )}

        {visibleDocs.length === 0 ? (
          <div className="border border-dashed border-metro-border bg-metro-surface py-14 px-6 rounded-[2px] flex flex-col items-center gap-3 text-center">
            <FileText className="w-8 h-8 text-metro-muted opacity-40" />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-metro-ink">
                {query
                  ? 'No matching PDFs'
                  : activeCustomFolder
                  ? `"${activeCustomFolder}" is empty`
                  : 'Your Library is empty'}
              </div>
              <p className="text-[11px] text-metro-muted">
                {query
                  ? 'Try clearing your filter or search term.'
                  : activeCustomFolder
                  ? 'Import PDFs here, drag files onto this folder chip, or use the folder dropdown on any PDF.'
                  : 'Drop PDFs anywhere here or import from your device.'}
              </p>
            </div>
            {!query && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{activeCustomFolder ? `Import into ${activeCustomFolder}` : 'Import PDF'}</span>
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(195px,1fr))] gap-2">
            {visibleDocs.map((doc, idx) => {
              const isActive = doc.id === activeDocId;
              const isSplit = Boolean(splitDocId && doc.id === splitDocId);
              const isOpenTab = openSet.has(doc.id);
              const isSelected = selectedSet.has(doc.id);
              const isFocused = idx === focusedIndex;
              const pct = getProgressPct(doc);
              const stats = statsByDoc[doc.id] ?? { highlights: 0, cards: 0, dueCards: 0 };
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  draggable={Boolean(onMoveDocumentsToFolder)}
                  onDragStart={(e) => handleDocDragStart(e, doc.id)}
                  onClick={() => onOpenDocument(doc.id)}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenDocument(doc.id);
                    }
                  }}
                  className={`border rounded-[2px] p-2 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                    isSelected || isFocused
                      ? 'border-metro-accent bg-metro-accent-soft/50'
                      : isActive
                      ? 'border-metro-accent/80 bg-metro-accent-soft/30'
                      : 'border-metro-border bg-metro-surface hover:border-metro-accent'
                  }`}
                >
                  {/* Cached first-page cover thumbnail */}
                  <PdfCoverThumb docId={doc.id} alt={doc.title} className="w-full h-24" />
                  {/* Row 1: Checkbox + compact title + status tags */}
                  <div className="flex items-start justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectId(doc.id);
                        }}
                        aria-label={`Select ${doc.title}`}
                        className="text-metro-muted hover:text-metro-accent cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-3.5 h-3.5 text-metro-accent" />
                        ) : (
                          <Square className="w-3.5 h-3.5 opacity-60" />
                        )}
                      </button>
                      <span
                        title={doc.title}
                        className="text-[11.5px] font-semibold text-metro-ink truncate leading-tight"
                      >
                        {doc.title}
                      </span>
                    </div>
                    {(isActive || isSplit || isOpenTab) && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {isSplit && (
                          <span className="px-1 text-[8.5px] font-mono uppercase border border-metro-accent/60 bg-metro-accent-soft text-metro-accent rounded-[1px]">
                            Split
                          </span>
                        )}
                        {(isActive || isOpenTab) && (
                          <span
                            className={`px-1 text-[8.5px] font-mono uppercase border rounded-[1px] ${
                              isActive
                                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                : 'bg-metro-bg text-metro-muted border-metro-border'
                            }`}
                          >
                            {isActive ? 'On' : 'Tab'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Row 2: Slim progress bar + metadata */}
                  <div className="space-y-1">
                    <div className="h-[3px] w-full bg-metro-bg overflow-hidden">
                      <div className="h-full bg-metro-accent" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono tabular-nums text-metro-muted">
                      <span className="truncate">
                        {doc.lastPage || 1}/{doc.pageCount}p · {pct}% · {formatFileSize(doc.sizeBytes)}
                      </span>
                      <span className="shrink-0">
                        {formatRelativeTime(doc.lastOpenedAt || doc.addedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Tiny stats + inline actions */}
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <div className="flex items-center gap-2 text-[9.5px] font-mono tabular-nums text-metro-muted min-w-0">
                      <span className="inline-flex items-center gap-0.5" title="Highlights">
                        <Highlighter className="w-2.5 h-2.5" />
                        {stats.highlights}
                      </span>
                      <span className="inline-flex items-center gap-0.5" title="Flashcards">
                        <Layers className="w-2.5 h-2.5" />
                        {stats.cards}
                        {stats.dueCards > 0 && (
                          <span className="text-metro-accent font-semibold">·{stats.dueCards}</span>
                        )}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteDocument(doc.id);
                            }}
                            className="h-5 px-1.5 bg-metro-danger text-white text-[9.5px] font-mono font-semibold rounded-[2px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <Check className="w-2.5 h-2.5" />
                            <span>Del</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-5 w-5 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          {onMoveDocumentsToFolder && (
                            <select
                              value={normalizeFolderName(doc.folder)}
                              onChange={(e) => handleMoveSingleDoc(doc.id, e.target.value)}
                              aria-label={`Move ${doc.title} to folder`}
                              title="Move to folder"
                              className="h-5 max-w-[82px] px-1 text-[9.5px] font-mono bg-metro-bg border border-metro-border text-metro-muted hover:text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent cursor-pointer"
                            >
                              {folderOptions.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          )}
                          {canOpenInSplit && onOpenInSplit && (
                            <button
                              type="button"
                              onClick={() => onOpenInSplit(doc.id)}
                              title={isSplit ? 'Open in Split View' : 'Open in right split pane'}
                              aria-label={`Open ${doc.title} in split view`}
                              className={`h-5 w-5 rounded-[2px] flex items-center justify-center cursor-pointer ${
                                isSplit
                                  ? 'bg-metro-accent-soft text-metro-accent'
                                  : 'text-metro-muted hover:text-metro-accent hover:bg-metro-bg'
                              }`}
                            >
                              <Columns2 className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(doc.id)}
                            title="Remove from Library"
                            aria-label={`Remove ${doc.title}`}
                            className="h-5 w-5 text-metro-muted hover:text-metro-danger hover:bg-metro-bg rounded-[2px] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="border border-metro-border rounded-[2px] divide-y divide-metro-border bg-metro-surface overflow-hidden">
            {visibleDocs.map((doc, idx) => {
              const isActive = doc.id === activeDocId;
              const isSplit = Boolean(splitDocId && doc.id === splitDocId);
              const isOpenTab = openSet.has(doc.id);
              const isSelected = selectedSet.has(doc.id);
              const isFocused = idx === focusedIndex;
              const pct = getProgressPct(doc);
              const stats = statsByDoc[doc.id] ?? { highlights: 0, cards: 0, dueCards: 0 };
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  draggable={Boolean(onMoveDocumentsToFolder)}
                  onDragStart={(e) => handleDocDragStart(e, doc.id)}
                  onClick={() => onOpenDocument(doc.id)}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenDocument(doc.id);
                    }
                  }}
                  className={`px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected || isFocused
                      ? 'bg-metro-accent-soft/60'
                      : isActive
                      ? 'bg-metro-accent-soft/35'
                      : 'hover:bg-metro-bg'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectId(doc.id);
                      }}
                      aria-label={`Select ${doc.title}`}
                      className="text-metro-muted hover:text-metro-accent cursor-pointer shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-metro-accent" />
                      ) : (
                        <Square className="w-4 h-4 opacity-60" />
                      )}
                    </button>
                    <FileText
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-metro-accent' : 'text-metro-muted'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-metro-ink truncate">
                          {doc.title}
                        </span>
                        {isSplit && (
                          <span className="px-1 py-0 text-[9px] font-mono uppercase border border-metro-accent/60 bg-metro-accent-soft text-metro-accent rounded-[1px] shrink-0">
                            Split
                          </span>
                        )}
                        {(isActive || isOpenTab) && (
                          <span
                            className={`px-1 py-0 text-[9px] font-mono uppercase border rounded-[1px] shrink-0 ${
                              isActive
                                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                : 'bg-metro-bg text-metro-muted border-metro-border'
                            }`}
                          >
                            {isActive ? 'Active' : 'Open'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10.5px] font-mono tabular-nums text-metro-muted flex items-center gap-2">
                        <span>{doc.studyPageCount || doc.pageCount}p</span>
                        <span>·</span>
                        <span>{formatFileSize(doc.sizeBytes)}</span>
                        <span>·</span>
                        <span>{pct}% read</span>
                        {stats.highlights > 0 && (
                          <>
                            <span>·</span>
                            <span>{stats.highlights} hl</span>
                          </>
                        )}
                        {stats.cards > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {stats.cards} cards
                              {stats.dueCards > 0 ? ` (${stats.dueCards} due)` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block w-20 shrink-0">
                    <div className="h-1 w-full bg-metro-bg border border-metro-border/50 overflow-hidden">
                      <div className="h-full bg-metro-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteDocument(doc.id);
                          }}
                          className="h-6 px-1.5 bg-metro-danger text-white text-[10px] font-mono font-semibold rounded-[2px] cursor-pointer"
                        >
                          Del
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted rounded-[2px] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <>
                        {onMoveDocumentsToFolder && (
                          <select
                            value={normalizeFolderName(doc.folder)}
                            onChange={(e) => handleMoveSingleDoc(doc.id, e.target.value)}
                            aria-label={`Move ${doc.title} to folder`}
                            title="Move to folder"
                            className="h-6 max-w-[110px] px-1.5 text-[10px] font-mono bg-metro-bg border border-metro-border text-metro-muted hover:text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent cursor-pointer"
                          >
                            {folderOptions.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        )}
                        {canOpenInSplit && onOpenInSplit && (
                          <button
                            type="button"
                            onClick={() => onOpenInSplit(doc.id)}
                            title={isSplit ? 'Open in Split View' : 'Open in right split pane'}
                            aria-label={`Open ${doc.title} in split view`}
                            className={`h-7 w-7 rounded-[2px] flex items-center justify-center cursor-pointer ${
                              isSplit
                                ? 'bg-metro-accent-soft text-metro-accent'
                                : 'text-metro-muted hover:text-metro-accent hover:bg-metro-surface-alt'
                            }`}
                          >
                            <Columns2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          title="Remove from Library"
                          aria-label={`Remove ${doc.title}`}
                          className="h-7 w-7 text-metro-muted hover:text-metro-danger hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Subtle keyboard hint */}
        {visibleDocs.length > 0 && (
          <div className="hidden sm:flex items-center justify-end gap-3 text-[10px] font-mono text-metro-muted/80 pt-1">
            <span>↑↓ Navigate</span>
            <span>Enter Open</span>
            {canOpenInSplit && <span>S Split</span>}
            {canReturnToReader && <span>Esc Reader</span>}
          </div>
        )}
      </div>
    </main>
  );
};
