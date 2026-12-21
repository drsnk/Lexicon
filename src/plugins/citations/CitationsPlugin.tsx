import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Quote, X } from 'lucide-react';
import { getStudyPageInfo } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import {
  formatAPA,
  formatBibTeX,
  formatCitedQuotes,
  formatMLA,
  loadCitationMeta,
  saveCitationMeta,
  type CitationMeta,
} from './formatter';

type StyleTab = 'apa' | 'mla' | 'bibtex';

const CitationsPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const doc = ctx.activeDoc;
  const [style, setStyle] = useState<StyleTab>('apa');
  const [meta, setMeta] = useState<CitationMeta | null>(() =>
    doc ? loadCitationMeta(doc) : null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setMeta(doc ? loadCitationMeta(doc) : null);
  }, [doc]);

  const formatted = useMemo(() => {
    if (!meta) return '';
    if (style === 'apa') return formatAPA(meta);
    if (style === 'mla') return formatMLA(meta);
    return formatBibTeX(meta);
  }, [meta, style]);

  const citedHighlights = useMemo(() => {
    if (!doc || !meta || ctx.highlights.length === 0) return '';
    return formatCitedQuotes(ctx.highlights, meta, (p) => getStudyPageInfo(doc, p).label);
  }, [doc, meta, ctx.highlights]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadBib = () => {
    if (!meta) return;
    const content = formatBibTeX(meta);
    const blob = new Blob([content], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(meta.title || 'reference').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase()}.bib`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const updateField = (field: keyof CitationMeta, value: string) => {
    if (!doc || !meta) return;
    const next = { ...meta, [field]: value };
    setMeta(next);
    saveCitationMeta(doc.id, next);
  };

  if (!doc || !meta) {
    return (
      <div className="p-4 flex items-center justify-between text-xs text-metro-muted">
        <span className="flex items-center gap-2">
          <Quote className="w-4 h-4 opacity-50" />
          Open a PDF to generate citations
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close citations"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <Quote className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="truncate">Citations & BibTeX</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close citations"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto bg-metro-surface">
        {/* Editable metadata */}
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Title</span>
            <input
              type="text"
              value={meta.title}
              onChange={(e) => updateField('title', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Author(s)</span>
            <input
              type="text"
              placeholder="Doe, J. & Smith, A."
              value={meta.author}
              onChange={(e) => updateField('author', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Year</span>
            <input
              type="text"
              value={meta.year}
              onChange={(e) => updateField('year', e.target.value)}
              className="w-full h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Journal / Source</span>
            <input
              type="text"
              value={meta.journal}
              onChange={(e) => updateField('journal', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Publisher</span>
            <input
              type="text"
              value={meta.publisher}
              onChange={(e) => updateField('publisher', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Volume / Issue</span>
            <input
              type="text"
              value={meta.volume}
              onChange={(e) => updateField('volume', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">Pages</span>
            <input
              type="text"
              value={meta.pages}
              onChange={(e) => updateField('pages', e.target.value)}
              className="w-full h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">DOI</span>
            <input
              type="text"
              placeholder="10.1000/xyz123"
              value={meta.doi}
              onChange={(e) => updateField('doi', e.target.value)}
              className="w-full h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono uppercase text-metro-muted">URL</span>
            <input
              type="text"
              placeholder="https://..."
              value={meta.url}
              onChange={(e) => updateField('url', e.target.value)}
              className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </label>
        </div>

        {/* Format tabs */}
        <div className="space-y-2 border-t border-metro-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
              {(['apa', 'mla', 'bibtex'] as StyleTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={style === tab}
                  onClick={() => setStyle(tab)}
                  className={`h-7 px-2.5 text-[11px] font-mono font-semibold uppercase cursor-pointer ${
                    style === tab
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyText('citation', formatted)}
                className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === 'citation' ? (
                  <Check className="w-3.5 h-3.5 text-metro-accent" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-metro-muted" />
                )}
                <span>{copiedId === 'citation' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={downloadBib}
                title="Download .bib file"
                className="h-7 px-2.5 border border-metro-accent bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.bib</span>
              </button>
            </div>
          </div>

          <pre className="p-2.5 border border-metro-border bg-metro-bg rounded-[2px] text-[11px] font-mono text-metro-ink whitespace-pre-wrap break-words select-all">
            {formatted}
          </pre>
        </div>

        {/* Highlighted quotes with inline citations */}
        {ctx.highlights.length > 0 && (
          <div className="space-y-1.5 border-t border-metro-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-metro-ink">
                Cited Highlights ({ctx.highlights.length})
              </span>
              <button
                type="button"
                onClick={() => copyText('quotes', citedHighlights)}
                className="h-6 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'quotes' ? (
                  <Check className="w-3 h-3 text-metro-accent" />
                ) : (
                  <Copy className="w-3 h-3 text-metro-muted" />
                )}
                <span>{copiedId === 'quotes' ? 'Copied' : 'Copy all'}</span>
              </button>
            </div>
            <pre className="max-h-36 overflow-y-auto p-2.5 border border-metro-border bg-metro-bg rounded-[2px] text-[11px] text-metro-ink whitespace-pre-wrap break-words">
              {citedHighlights}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};

export default CitationsPlugin;
