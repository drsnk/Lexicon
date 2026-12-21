import React, { useEffect, useMemo, useState } from 'react';
import { BookA, Check, Copy, Loader2, Search, X } from 'lucide-react';
import { getPageTextsByDoc, getStudyPageInfo } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  extractGlossaryFromPages,
  glossaryToMarkdown,
  type GlossaryEntry,
} from './extractor';

type FilterKind = 'all' | 'acronym' | 'definition';

const GlossaryPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [entries, setEntries] = useState<GlossaryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!doc) {
      setEntries([]);
      return;
    }
    setLoading(true);
    getPageTextsByDoc(doc.id)
      .then((pages) => {
        if (!cancelled) {
          setEntries(extractGlossaryFromPages(pages));
        }
      })
      .catch(() => {
        if (!cancelled) setEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, query]);

  const acrCount = useMemo(
    () => entries.filter((e) => e.kind === 'acronym').length,
    [entries]
  );
  const defCount = useMemo(
    () => entries.filter((e) => e.kind === 'definition').length,
    [entries]
  );

  const handleCopy = async () => {
    if (!doc || filtered.length === 0) return;
    try {
      await navigator.clipboard.writeText(glossaryToMarkdown(doc.title, filtered));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!doc) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <BookA className="w-4 h-4 opacity-50" />
          Open a PDF to build its glossary
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close glossary"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-h-[80dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <BookA className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">Glossary — {doc.title}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close glossary"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Controls */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 min-w-0 relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter terms…"
              aria-label="Filter glossary terms"
              className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleCopy}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-metro-accent" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-metro-muted" />
            )}
            <span>{copied ? 'Copied' : 'Markdown'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              ['all', `All (${entries.length})`],
              ['acronym', `Acronyms (${acrCount})`],
              ['definition', `Definitions (${defCount})`],
            ] as Array<[FilterKind, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`h-6 px-2 border text-[11px] font-medium rounded-[2px] cursor-pointer ${
                filter === id
                  ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                  : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results list */}
      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[160px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center text-metro-muted">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-metro-muted">
            {entries.length === 0
              ? 'No acronyms or definitions found in indexed pages yet.'
              : 'No matching terms.'}
          </div>
        ) : (
          filtered.map((entry) => {
            const pLabel = getStudyPageInfo(doc, entry.firstPage).label;
            return (
              <div
                key={entry.key}
                className="px-3 py-2 flex items-start justify-between gap-2.5 hover:bg-metro-surface"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-metro-ink font-mono">
                      {entry.term}
                    </span>
                    <span className="text-[9px] font-mono uppercase px-1 border border-metro-border text-metro-muted rounded-[1px]">
                      {entry.kind === 'acronym' ? `${entry.count}×` : 'def'}
                    </span>
                  </div>
                  {entry.detail && (
                    <p className="text-[11px] text-metro-muted leading-snug">
                      {entry.detail}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    ctx.jumpToTarget({
                      docId: doc.id,
                      page: entry.firstPage,
                      flash: true,
                    });
                    onClose();
                  }}
                  title={`Jump to page ${pLabel}`}
                  className="min-w-7 h-5 px-1.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold tabular-nums rounded-[2px] shrink-0 cursor-pointer"
                >
                  p.{pLabel}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default GlossaryPlugin;
