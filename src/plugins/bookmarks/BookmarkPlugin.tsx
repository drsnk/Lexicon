import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, Trash2, X } from 'lucide-react';
import { getStudyPageInfo } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  getDocBookmarks,
  removeBookmark,
  renameBookmark,
  togglePageBookmark,
  type DocBookmarkStore,
} from './storage';

const BookmarkPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [store, setStore] = useState<DocBookmarkStore>(() =>
    doc ? getDocBookmarks(doc.id) : { bookmarks: [], maxPageVisited: 0 }
  );
  const [labelInput, setLabelInput] = useState('');

  useEffect(() => {
    setStore(doc ? getDocBookmarks(doc.id) : { bookmarks: [], maxPageVisited: 0 });
  }, [doc, ctx.currentPage]);

  if (!doc) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 opacity-50" />
          Open a PDF first
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close bookmarks"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const pageLabel = getStudyPageInfo(doc, ctx.currentPage).label;
  const isCurrentBookmarked = store.bookmarks.some((b) => b.page === ctx.currentPage);
  const progressPage = Math.max(store.maxPageVisited, ctx.currentPage);
  const progressPct =
    doc.pageCount > 0 ? Math.min(100, Math.round((progressPage / doc.pageCount) * 100)) : 0;

  return (
    <div className="flex flex-col max-h-[65dvh]">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <Bookmark className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">{doc.title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close bookmarks"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Reading progress bar */}
      <div className="px-3 py-2 border-b border-metro-border space-y-1">
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-metro-muted">
          <span>Progress</span>
          <span>
            {progressPage}/{doc.pageCount} · {progressPct}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-metro-bg border border-metro-border rounded-[1px] overflow-hidden">
          <div
            className="h-full bg-metro-accent transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Toggle current page bookmark */}
      <div className="p-2.5 border-b border-metro-border flex items-center gap-1.5 bg-metro-surface">
        {!isCurrentBookmarked && (
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder={`Note for p. ${pageLabel}…`}
            aria-label="Bookmark label"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const next = togglePageBookmark(doc.id, ctx.currentPage, labelInput || `Page ${pageLabel}`);
                setStore(next);
                setLabelInput('');
              }
            }}
            className="flex-1 min-w-0 h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
          />
        )}
        <button
          type="button"
          onClick={() => {
            const next = togglePageBookmark(
              doc.id,
              ctx.currentPage,
              labelInput || `Page ${pageLabel}`
            );
            setStore(next);
            setLabelInput('');
          }}
          className={`h-7 px-2.5 rounded-[2px] border text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
            isCurrentBookmarked
              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent flex-1 justify-center'
              : 'border-metro-accent bg-metro-accent text-metro-accent-ink'
          }`}
        >
          {isCurrentBookmarked ? (
            <>
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Bookmarked p. {pageLabel}</span>
            </>
          ) : (
            <>
              <Bookmark className="w-3.5 h-3.5" />
              <span>Pin p. {pageLabel}</span>
            </>
          )}
        </button>
      </div>

      {/* Saved bookmarks list */}
      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg">
        {store.bookmarks.length === 0 ? (
          <div className="py-6 text-center text-[11px] font-mono text-metro-muted">0</div>
        ) : (
          store.bookmarks.map((bm) => {
            const pLabel = getStudyPageInfo(doc, bm.page).label;
            const active = bm.page === ctx.currentPage;
            return (
              <div
                key={bm.id}
                className={`px-2.5 py-1.5 flex items-center gap-2 ${
                  active ? 'bg-metro-surface-alt' : 'hover:bg-metro-surface'
                }`}
              >
                <button
                  type="button"
                  onClick={() => ctx.jumpToTarget({ docId: doc.id, page: bm.page, flash: false })}
                  className="min-w-6 h-5 px-1 rounded-full border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shrink-0 cursor-pointer"
                  title={`Jump to page ${pLabel}`}
                >
                  {pLabel}
                </button>
                <input
                  type="text"
                  defaultValue={bm.label}
                  aria-label={`Label for bookmark page ${pLabel}`}
                  onBlur={(e) => {
                    if (e.target.value !== bm.label) {
                      setStore(renameBookmark(doc.id, bm.id, e.target.value || `Page ${pLabel}`));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                  }}
                  className="flex-1 min-w-0 bg-transparent text-xs text-metro-ink focus:outline-none focus:bg-metro-surface focus:px-1 rounded-[1px]"
                />
                <button
                  type="button"
                  onClick={() => setStore(removeBookmark(doc.id, bm.id))}
                  title="Remove bookmark"
                  aria-label="Remove bookmark"
                  className="p-1 text-metro-muted hover:text-metro-danger cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default BookmarkPlugin;
