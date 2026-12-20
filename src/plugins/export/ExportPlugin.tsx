import React, { useRef, useState } from 'react';
import { Download, Upload, FileText, Layers, Database, Check, X } from 'lucide-react';
import { getAllFlashcards } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  exportDocHighlightsToMarkdown,
  exportFlashcardsToAnkiTsv,
  exportWorkspaceBackupJson,
  restoreWorkspaceBackupJson,
} from './exporters';

interface ExportPluginProps extends PluginComponentProps {
  embedded?: boolean;
}

const ExportPlugin: React.FC<ExportPluginProps> = ({ ctx, onClose, embedded = false }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const flash = (msg: string) => {
    setStatus(msg);
    window.setTimeout(() => setStatus((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleExportMd = () => {
    if (!ctx.activeDoc) return;
    exportDocHighlightsToMarkdown(ctx.activeDoc, ctx.highlights, ctx.focusPins);
    flash('Markdown downloaded');
  };

  const handleExportAnki = async (allDecks: boolean) => {
    setBusy(true);
    try {
      const cards = allDecks ? await getAllFlashcards() : ctx.flashcards;
      exportFlashcardsToAnkiTsv(
        cards,
        ctx.documents,
        allDecks ? 'lexicon_all_decks' : ctx.activeDoc?.title ?? 'deck'
      );
      flash(`${cards.length} cards exported`);
    } finally {
      setBusy(false);
    }
  };

  const handleBackup = async () => {
    setBusy(true);
    try {
      await exportWorkspaceBackupJson();
      flash('Backup saved');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const counts = await restoreWorkspaceBackupJson(file);
      await ctx.refreshWorkspace();
      flash(`Restored ${counts.highlights} marks, ${counts.cards} cards`);
    } catch {
      flash('Invalid backup file');
    } finally {
      setBusy(false);
    }
  };

  const hasMarks = ctx.highlights.length + ctx.focusPins.length > 0;

  return (
    <div className="flex flex-col">
      {!embedded && (
        <div className="px-3.5 py-2.5 border-b border-metro-border bg-metro-bg flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-semibold text-metro-ink">
            <Download className="w-4 h-4 text-metro-accent" />
            <span>Export & Import</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export"
            className="h-7 w-7 flex items-center justify-center rounded-[2px] border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={embedded ? 'space-y-2' : 'p-4 space-y-2.5 bg-metro-surface'}>
        <button
          type="button"
          disabled={!ctx.activeDoc || !hasMarks || busy}
          onClick={handleExportMd}
          className="w-full h-11 px-3 border border-metro-border bg-metro-bg hover:border-metro-accent rounded-[2px] flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-40"
        >
          <span className="flex items-center gap-2.5 text-xs font-medium text-metro-ink">
            <FileText className="w-4 h-4 text-metro-accent" />
            <span>Highlights & Notes (.md)</span>
          </span>
          <span className="text-[10px] font-mono tabular-nums text-metro-muted">
            {ctx.highlights.length + ctx.focusPins.length}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!ctx.activeDoc || ctx.flashcards.length === 0 || busy}
            onClick={() => handleExportAnki(false)}
            className="h-11 px-3 border border-metro-border bg-metro-bg hover:border-metro-accent rounded-[2px] flex items-center justify-between gap-2 text-xs font-medium text-metro-ink cursor-pointer disabled:opacity-40"
          >
            <span className="flex items-center gap-2 truncate">
              <Layers className="w-4 h-4 text-metro-accent shrink-0" />
              <span className="truncate">Deck (.tsv)</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums text-metro-muted">
              {ctx.flashcards.length}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleExportAnki(true)}
            className="h-11 px-3 border border-metro-border bg-metro-bg hover:border-metro-accent rounded-[2px] flex items-center justify-between gap-2 text-xs font-medium text-metro-ink cursor-pointer disabled:opacity-40"
          >
            <span className="flex items-center gap-2 truncate">
              <Layers className="w-4 h-4 text-metro-muted shrink-0" />
              <span className="truncate">All Decks (.tsv)</span>
            </span>
          </button>
        </div>

        <div className="pt-2 border-t border-metro-border grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleBackup}
            className="h-10 px-3 border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Backup (.json)</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="h-10 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent rounded-[2px] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleRestoreFile}
          />
        </div>

        {status && (
          <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] font-mono text-metro-success">
            <Check className="w-3.5 h-3.5" />
            <span>{status}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExportPlugin;
