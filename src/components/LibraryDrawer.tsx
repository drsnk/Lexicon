import React, { useMemo, useRef, useState } from 'react';
import { X, Plus, FileText, Trash2, Search, Loader2, Library, Upload } from 'lucide-react';
import type { LexiconDocument } from '../db/schema';

interface LibraryDrawerProps {
  open: boolean;
  documents: LexiconDocument[];
  activeDocId: string | null;
  importing: boolean;
  importStatus?: string | null;
  importError?: string | null;
  onClose: () => void;
  onImportFiles: (files: FileList) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const LibraryDrawer: React.FC<LibraryDrawerProps> = ({
  open,
  documents,
  activeDocId,
  importing,
  importStatus,
  importError,
  onClose,
  onImportFiles,
  onOpenDocument,
  onDeleteDocument,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const visibleDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)
    );
  }, [documents, query]);

  if (!open) return null;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Library"
    >
      <aside
        className="w-full max-w-sm h-full bg-metro-bg border-r border-metro-border flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDraggingOver) setIsDraggingOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDraggingOver(false);
        }}
        onDrop={handleDrop}
      >
        <div className="h-11 px-3 border-b border-metro-border bg-metro-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Library className="w-4 h-4 text-metro-accent shrink-0" />
            <span className="text-xs font-mono tabular-nums text-metro-muted">
              {documents.length}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-ui-id="btn-import-pdf"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              title="Import PDF"
              aria-label="Import PDF"
              className="h-7 w-7 bg-metro-accent text-metro-accent-ink flex items-center justify-center rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={async (e) => {
                if (e.target.files && e.target.files.length > 0) {
                  await onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={onClose}
              title="Close"
              aria-label="Close Library"
              className="h-7 w-7 flex items-center justify-center text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {importing && importStatus && (
          <div className="px-3 py-1.5 border-b border-metro-border bg-metro-accent-soft text-[11px] font-mono text-metro-accent flex items-center gap-2 shrink-0">
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            <span className="truncate">{importStatus}</span>
          </div>
        )}

        {importError && (
          <div className="px-3 py-1.5 border-b border-metro-danger bg-metro-surface text-[11px] text-metro-danger shrink-0">
            {importError}
          </div>
        )}

        <div className="px-3 py-2 border-b border-metro-border bg-metro-bg shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search PDFs"
              className="w-full h-7 pl-7 pr-7 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isDraggingOver && (
          <div className="mx-3 mt-3 p-4 border border-dashed border-metro-accent bg-metro-accent-soft flex flex-col items-center gap-1.5 text-metro-accent rounded-[2px]">
            <Upload className="w-5 h-5" />
            <span className="text-[11px] font-semibold">PDF</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-metro-border">
          {visibleDocs.length === 0 ? (
            <div className="p-8 flex flex-col items-center gap-3 text-metro-muted">
              <FileText className="w-6 h-6 opacity-40" />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          ) : (
            visibleDocs.map((doc) => {
              const isActive = doc.id === activeDocId;
              return (
                <div
                  key={doc.id}
                  className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                    isActive ? 'bg-metro-accent-soft' : 'bg-metro-bg hover:bg-metro-surface'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDocument(doc.id);
                      onClose();
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer flex items-center gap-2.5"
                  >
                    <FileText
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-metro-accent' : 'text-metro-muted'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-metro-ink truncate">
                        {doc.title}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-metro-muted font-mono tabular-nums flex items-center gap-1.5">
                        <span>{doc.studyPageCount || doc.pageCount}p</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(doc.sizeBytes)}</span>
                        {doc.indexingComplete === false && doc.pageCount > 60 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-metro-accent">
                              {doc.indexedPageCount ?? 0}/{doc.pageCount}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    title="Remove"
                    aria-label={`Remove ${doc.title}`}
                    className="h-7 w-7 flex items-center justify-center text-metro-muted hover:text-metro-danger hover:bg-metro-surface-alt rounded-[2px] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
