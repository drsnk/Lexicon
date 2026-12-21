import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Highlighter, Loader2, Search, X } from 'lucide-react';
import {
  getAllHighlights,
  getStudyPageInfo,
  type HighlightColor,
  type HighlightRecord,
} from '../../db/schema';
import type { PluginComponentProps } from '../types';

const COLOR_HEX: Record<HighlightColor, string> = {
  yellow: '#facc15',
  cyan: '#22d3ee',
  magenta: '#f472b6',
  lime: '#a3e635',
};

const HighlightAggregatorPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [items, setItems] = useState<HighlightRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [docFilter, setDocFilter] = useState<string>('all');
  const [colorFilter, setColorFilter] = useState<HighlightColor | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAllHighlights()
      .then((all) => {
        if (!cancelled) {
          setItems(all.sort((a, b) => b.createdAt - a.createdAt));
        }
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const docMap = useMemo(() => {
    const m = new Map<string, (typeof ctx.documents)[number]>();
    for (const d of ctx.documents) m.set(d.id, d);
    return m;
  }, [ctx.documents]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const h of items) for (const t of h.tags ?? []) s.add(t);
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((h) => {
      if (docFilter !== 'all' && h.docId !== docFilter) return false;
      if (colorFilter !== 'all' && h.color !== colorFilter) return false;
      if (tagFilter !== 'all' && !(h.tags ?? []).some((t) => t === tagFilter)) return false;
      if (!q) return true;
      return (
        h.text.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        (h.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, query, docFilter, colorFilter, tagFilter]);

  const exportMarkdown = async () => {
    const lines = ['# Highlights & Notes', ''];
    for (const h of filtered) {
      const doc = docMap.get(h.docId);
      const pLabel = doc ? getStudyPageInfo(doc, h.page).label : String(h.page);
      lines.push(`> ${h.text.replace(/\s+/g, ' ').trim()}`);
      lines.push(`— *${doc?.title ?? 'PDF'}*, p. ${pLabel}${(h.tags ?? []).length ? ` [${(h.tags ?? []).join(', ')}]` : ''}`);
      if (h.note.trim()) lines.push(`  Note: ${h.note.trim()}`);
      lines.push('');
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Highlighter className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Highlights & Notes ({filtered.length})</span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportMarkdown}
            className="h-6 px-2 border border-metro-border bg-metro-surface hover:border-metro-accent text-[11px] rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            {copied ? <Check className="w-3 h-3 text-metro-accent" /> : <Copy className="w-3 h-3 text-metro-muted" />}
            <span>{copied ? 'Copied' : 'Markdown'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close highlight aggregator"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search highlights, notes, tags…"
            className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            aria-label="Filter by document"
            className="h-6 px-1.5 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink max-w-[160px]"
          >
            <option value="all">All PDFs</option>
            {ctx.documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
          {allTags.length > 0 && (
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              aria-label="Filter by tag"
              className="h-6 px-1.5 text-[11px] font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink max-w-[120px]"
            >
              <option value="all">All tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => setColorFilter('all')}
              className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer ${
                colorFilter === 'all'
                  ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                  : 'border-metro-border text-metro-muted'
              }`}
            >
              All
            </button>
            {(Object.keys(COLOR_HEX) as HighlightColor[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Filter ${c}`}
                onClick={() => setColorFilter((cur) => (cur === c ? 'all' : c))}
                className={`w-4 h-4 rounded-full border cursor-pointer ${
                  colorFilter === c ? 'border-metro-ink scale-110' : 'border-metro-border'
                }`}
                style={{ backgroundColor: COLOR_HEX[c] }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[180px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-metro-muted">
            No highlights match.
          </div>
        ) : (
          filtered.map((h) => {
            const doc = docMap.get(h.docId);
            const pLabel = doc ? getStudyPageInfo(doc, h.page).label : String(h.page);
            return (
              <div key={h.id} className="px-3 py-2 space-y-1 hover:bg-metro-surface">
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="pl-2 text-xs text-metro-ink leading-snug border-l-2"
                    style={{ borderColor: COLOR_HEX[h.color] }}
                  >
                    {h.text}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      ctx.jumpToTarget({
                        docId: h.docId,
                        page: h.page,
                        bbox: h.rects[0],
                        flash: true,
                      });
                      onClose();
                    }}
                    className="min-w-7 h-5 px-1.5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer"
                  >
                    p.{pLabel}
                  </button>
                </div>
                {h.note && <p className="text-[11px] text-metro-muted pl-2.5">{h.note}</p>}
                <div className="pl-2.5 flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-metro-muted">
                  <span className="truncate max-w-[200px]">{doc?.title ?? 'PDF'}</span>
                  {(h.tags ?? []).map((t) => (
                    <span key={t} className="px-1 border border-metro-border rounded-[1px]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HighlightAggregatorPlugin;
