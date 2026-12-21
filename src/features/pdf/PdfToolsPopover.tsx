import React, { useEffect, useState } from 'react';
import {
  Download,
  FilePlus2,
  Maximize2,
  RotateCw,
  Scissors,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  getPdfBlob,
  type FocusPinRecord,
  type HighlightRecord,
  type InkStrokeRecord,
  type LexiconDocument,
} from '../../db/schema';
import { exportFlattenedAnnotatedPdf } from './exportAnnotatedPdf';
import {
  deletePdfPagesToFile,
  extractPdfPagesToFile,
  mergePdfBlobsToFile,
  parsePageRange,
} from './pageManager';
import { getMarginNotesForDoc, saveMarginNote } from '../reader/marginNotes';

interface PdfToolsPopoverProps {
  doc: LexiconDocument;
  allDocs: LexiconDocument[];
  currentPage: number;
  highlights: HighlightRecord[];
  inkStrokes: InkStrokeRecord[];
  focusPins: FocusPinRecord[];
  zenMode: boolean;
  onToggleZenMode: () => void;
  onRotateCurrentPage: () => void;
  onImportGeneratedFiles: (files: File[]) => Promise<void>;
  onClose: () => void;
}

/**
 * Self-contained PDF Tools panel:
 * - Flattened annotated PDF export (highlights + ink + pins baked in)
 * - Rotate current page (90 deg)
 * - Zen reading mode toggle
 * - Per-page inline margin note editor
 * - Extract page range, delete pages, or merge with another PDF locally
 */
export const PdfToolsPopover: React.FC<PdfToolsPopoverProps> = ({
  doc,
  allDocs,
  currentPage,
  highlights,
  inkStrokes,
  focusPins,
  zenMode,
  onToggleZenMode,
  onRotateCurrentPage,
  onImportGeneratedFiles,
  onClose,
}) => {
  const [rangeText, setRangeText] = useState(`${currentPage}`);
  const [mergeDocId, setMergeDocId] = useState('');
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const existing = getMarginNotesForDoc(doc.id).find((n) => n.page === currentPage);
    setNoteText(existing?.text ?? '');
    setRangeText(`${currentPage}`);
  }, [doc.id, currentPage]);

  const handleExportAnnotated = async () => {
    setBusy(true);
    setStatus('Baking annotations into PDF…');
    try {
      const blob = await getPdfBlob(doc.id);
      if (!blob) throw new Error('PDF data missing');
      await exportFlattenedAnnotatedPdf({
        sourceBlob: blob,
        fileName: doc.fileName || doc.title,
        highlights,
        inkStrokes,
        focusPins,
      });
      setStatus('Annotated PDF downloaded.');
    } catch {
      setStatus('Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtract = async () => {
    const pages = parsePageRange(rangeText, doc.pageCount);
    if (pages.length === 0) {
      setStatus('Enter valid page numbers (e.g. 1-5, 8).');
      return;
    }
    setBusy(true);
    setStatus('Extracting pages…');
    try {
      const blob = await getPdfBlob(doc.id);
      if (!blob) throw new Error('PDF data missing');
      const file = await extractPdfPagesToFile(
        blob,
        pages,
        `${doc.title}_p${pages[0]}-${pages[pages.length - 1]}.pdf`
      );
      await onImportGeneratedFiles([file]);
      setStatus(`Added extracted PDF (${pages.length}p).`);
    } catch {
      setStatus('Extract failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePages = async () => {
    const pages = parsePageRange(rangeText, doc.pageCount);
    if (pages.length === 0) {
      setStatus('Enter page numbers to remove.');
      return;
    }
    setBusy(true);
    setStatus('Creating trimmed copy…');
    try {
      const blob = await getPdfBlob(doc.id);
      if (!blob) throw new Error('PDF data missing');
      const file = await deletePdfPagesToFile(blob, pages, `${doc.title}_trimmed.pdf`);
      await onImportGeneratedFiles([file]);
      setStatus(`Created trimmed PDF (-${pages.length}p).`);
    } catch {
      setStatus('Cannot remove all pages.');
    } finally {
      setBusy(false);
    }
  };

  const handleMerge = async () => {
    if (!mergeDocId) return;
    setBusy(true);
    setStatus('Merging PDFs…');
    try {
      const [b1, b2] = await Promise.all([getPdfBlob(doc.id), getPdfBlob(mergeDocId)]);
      if (!b1 || !b2) throw new Error('PDF data missing');
      const other = allDocs.find((d) => d.id === mergeDocId);
      const file = await mergePdfBlobsToFile(
        [b1, b2],
        `${doc.title}_plus_${other?.title ?? 'doc'}.pdf`
      );
      await onImportGeneratedFiles([file]);
      setStatus('Merged PDF added to Library.');
    } catch {
      setStatus('Merge failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = () => {
    saveMarginNote(doc.id, currentPage, noteText);
    setStatus(noteText.trim() ? `Saved note for p.${currentPage}` : `Cleared note for p.${currentPage}`);
  };

  const otherDocs = allDocs.filter((d) => d.id !== doc.id);

  return (
    <div
      data-ui-id="pdf-tools-popover"
      className="fixed top-12 right-3 z-50 w-[min(320px,calc(100vw-24px))] border border-metro-border bg-metro-surface shadow-lg rounded-[2px] p-3 space-y-3 text-xs"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-metro-border">
        <span className="font-semibold text-metro-ink truncate">
          PDF Tools — p.{currentPage}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close PDF tools"
          className="text-metro-muted hover:text-metro-ink cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick toggles */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onRotateCurrentPage}
          className="h-8 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-metro-ink rounded-[2px] flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Rotate 90°</span>
        </button>
        <button
          type="button"
          onClick={onToggleZenMode}
          aria-pressed={zenMode}
          className={`h-8 px-1.5 border rounded-[2px] flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer ${
            zenMode
              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
              : 'border-metro-border bg-metro-bg hover:border-metro-accent text-metro-ink'
          }`}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Zen</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleExportAnnotated}
          className="h-8 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-metro-ink rounded-[2px] flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export PDF</span>
        </button>
      </div>

      {/* Inline Page Margin Note */}
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-metro-muted">
          <StickyNote className="w-3 h-3" />
          <span>Page {currentPage} Note</span>
        </div>
        <textarea
          rows={2}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          onBlur={handleSaveNote}
          placeholder="Quick margin note for this page…"
          className="w-full p-1.5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent resize-none"
        />
      </div>

      {/* Page Range Extract / Delete */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase text-metro-muted">
          Pages (e.g. 1-5, 8)
        </div>
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={rangeText}
            onChange={(e) => setRangeText(e.target.value)}
            className="flex-1 min-w-0 h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleExtract}
            title="Extract pages as new PDF"
            className="h-7 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[10.5px] text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Scissors className="w-3 h-3" />
            <span>Extract</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeletePages}
            title="Create copy without these pages"
            className="h-7 w-7 border border-metro-border bg-metro-bg hover:text-metro-danger rounded-[2px] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Merge with another Library PDF */}
      {otherDocs.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase text-metro-muted">Merge PDF</div>
          <div className="flex items-center gap-1">
            <select
              value={mergeDocId}
              onChange={(e) => setMergeDocId(e.target.value)}
              className="flex-1 min-w-0 h-7 px-1.5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            >
              <option value="">Choose PDF to append…</option>
              {otherDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy || !mergeDocId}
              onClick={handleMerge}
              className="h-7 px-2 bg-metro-accent text-metro-accent-ink text-[10.5px] font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <FilePlus2 className="w-3 h-3" />
              <span>Merge</span>
            </button>
          </div>
        </div>
      )}

      {status && <div className="text-[10.5px] font-mono text-metro-accent">{status}</div>}
    </div>
  );
};
