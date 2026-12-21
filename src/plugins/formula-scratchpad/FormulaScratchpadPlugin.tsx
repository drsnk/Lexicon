import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Plus, Sigma, Trash2, X } from 'lucide-react';
import type { PluginComponentProps } from '../types';
import {
  BUILTIN_SNIPPETS,
  SYMBOL_CHIPS,
  loadCustomFormulas,
  renderLatexToUnicode,
  saveCustomFormulas,
  type FormulaSnippet,
} from './latexPreview';

const FormulaScratchpadPlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [latex, setLatex] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [customLabel, setCustomLabel] = useState('');
  const [saved, setSaved] = useState<FormulaSnippet[]>(() => loadCustomFormulas());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const preview = useMemo(() => renderLatexToUnicode(latex), [latex]);

  const insertAtCursor = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      setLatex((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? latex.length;
    const end = el.selectionEnd ?? latex.length;
    const next = latex.slice(0, start) + snippet + latex.slice(end);
    setLatex(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const saveSnippet = () => {
    const clean = latex.trim();
    if (!clean) return;
    const next: FormulaSnippet[] = [
      {
        id: `f-${Date.now()}`,
        label: customLabel.trim() || renderLatexToUnicode(clean).slice(0, 14) || 'Formula',
        latex: clean,
        custom: true,
      },
      ...saved,
    ];
    setSaved(next);
    saveCustomFormulas(next);
    setCustomLabel('');
  };

  const deleteSnippet = (id: string) => {
    const next = saved.filter((item) => item.id !== id);
    setSaved(next);
    saveCustomFormulas(next);
  };

  return (
    <div className="flex flex-col max-h-[76dvh]">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Sigma className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Formula Scratchpad</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close formula scratchpad"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-2.5 overflow-y-auto bg-metro-surface">
        {/* Live preview */}
        <div className="min-h-[42px] px-2.5 py-2 border border-metro-border bg-metro-bg rounded-[2px] flex items-center justify-center text-center text-sm font-serif text-metro-ink break-words">
          {preview || <span className="text-[11px] font-mono text-metro-muted">Preview</span>}
        </div>

        {/* LaTeX editor */}
        <textarea
          ref={inputRef}
          rows={2}
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          placeholder="Type LaTeX equation…"
          aria-label="LaTeX equation input"
          className="w-full px-2 py-1.5 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent resize-y"
        />

        {/* Copy actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => copyText('inline', `$${latex.trim()}$`)}
            className="h-7 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-mono text-metro-ink rounded-[2px] flex items-center justify-center gap-1 cursor-pointer"
          >
            {copiedId === 'inline' ? <Check className="w-3 h-3 text-metro-accent" /> : <Copy className="w-3 h-3 text-metro-muted" />}
            <span>$…$</span>
          </button>
          <button
            type="button"
            onClick={() => copyText('block', `$$${latex.trim()}$$`)}
            className="h-7 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-mono text-metro-ink rounded-[2px] flex items-center justify-center gap-1 cursor-pointer"
          >
            {copiedId === 'block' ? <Check className="w-3 h-3 text-metro-accent" /> : <Copy className="w-3 h-3 text-metro-muted" />}
            <span>$$…$$</span>
          </button>
          <button
            type="button"
            onClick={() => copyText('unicode', preview)}
            className="h-7 px-1.5 border border-metro-accent bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] flex items-center justify-center gap-1 cursor-pointer"
          >
            {copiedId === 'unicode' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>Text</span>
          </button>
        </div>

        {/* Symbol palette */}
        <div className="flex flex-wrap gap-1 border-t border-metro-border pt-2">
          {SYMBOL_CHIPS.map((chip) => (
            <button
              key={chip.display}
              type="button"
              onClick={() => insertAtCursor(chip.latex)}
              title={chip.latex.trim()}
              className="h-6 min-w-6 px-1.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-serif text-metro-ink rounded-[2px] cursor-pointer"
            >
              {chip.display}
            </button>
          ))}
        </div>

        {/* Quick templates */}
        <div className="space-y-1 border-t border-metro-border pt-2">
          <div className="text-[10px] font-mono uppercase text-metro-muted">Templates</div>
          <div className="flex flex-wrap gap-1">
            {BUILTIN_SNIPPETS.map((snip) => (
              <button
                key={snip.id}
                type="button"
                onClick={() => setLatex(snip.latex)}
                className="h-6 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-medium text-metro-ink rounded-[2px] cursor-pointer"
              >
                {snip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Save custom snippet */}
        <div className="border-t border-metro-border pt-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Save snippet label…"
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveSnippet();
              }}
              className="flex-1 min-w-0 h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
            <button
              type="button"
              onClick={saveSnippet}
              aria-label="Save formula snippet"
              className="h-7 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-metro-accent" />
              <span>Save</span>
            </button>
          </div>

          {saved.length > 0 && (
            <div className="divide-y divide-metro-border/70 border border-metro-border bg-metro-bg rounded-[2px] max-h-32 overflow-y-auto">
              {saved.map((item) => (
                <div key={item.id} className="px-2 py-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLatex(item.latex)}
                    className="flex-1 min-w-0 text-left text-[11px] text-metro-ink hover:text-metro-accent truncate cursor-pointer"
                    title={item.latex}
                  >
                    <span className="font-semibold">{item.label}</span>{' '}
                    <span className="font-serif text-metro-muted">
                      {renderLatexToUnicode(item.latex)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSnippet(item.id)}
                    aria-label={`Delete ${item.label}`}
                    className="p-0.5 text-metro-muted hover:text-metro-danger cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FormulaScratchpadPlugin;
