import React, { useState } from 'react';
import { Check, Plus, StickyNote, X } from 'lucide-react';
import { saveFlashcard, type FlashcardRecord } from '../../db/schema';
import type { PluginComponentProps } from '../types';

const CardScratchpadPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [kind, setKind] = useState<'qa' | 'cloze'>('qa');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const doc = ctx.activeDoc;

  const handleSave = async () => {
    if (!doc || !front.trim()) return;
    if (kind === 'qa' && !back.trim()) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const card: FlashcardRecord = {
        id: `fc-scratch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: doc.id,
        type: kind,
        front: front.trim(),
        back: kind === 'cloze' ? back.trim() || front.trim() : back.trim(),
        sourceQuote: '',
        page: ctx.currentPage,
        tags,
        interval: 0,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: Date.now(),
        lastReviewedAt: null,
        createdAt: Date.now(),
      };
      await saveFlashcard(card);
      await ctx.refreshWorkspace();
      setFront('');
      setBack('');
      setSavedMsg(`Saved to ${doc.title} (p.${ctx.currentPage})`);
      setTimeout(() => setSavedMsg(null), 1800);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <StickyNote className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Quick Card Scratchpad</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close card scratchpad"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-2.5 bg-metro-surface">
        {!doc ? (
          <p className="text-xs text-metro-muted py-4 text-center">
            Open a PDF first to attach quick cards.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
                <button
                  type="button"
                  aria-pressed={kind === 'qa'}
                  onClick={() => setKind('qa')}
                  className={`h-6 px-2.5 text-[11px] font-semibold cursor-pointer ${
                    kind === 'qa'
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  Q&A
                </button>
                <button
                  type="button"
                  aria-pressed={kind === 'cloze'}
                  onClick={() => setKind('cloze')}
                  className={`h-6 px-2.5 text-[11px] font-semibold border-l border-metro-border cursor-pointer ${
                    kind === 'cloze'
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  Cloze
                </button>
              </div>
              <span className="text-[10px] font-mono text-metro-muted truncate">
                p.{ctx.currentPage}
              </span>
            </div>

            <textarea
              rows={2}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder={
                kind === 'cloze'
                  ? 'Wrap deletions like {{c1::answer}}…'
                  : 'Question or prompt…'
              }
              className="w-full px-2 py-1.5 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent resize-y"
            />

            <textarea
              rows={2}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder={kind === 'cloze' ? 'Extra note (optional)…' : 'Answer…'}
              className="w-full px-2 py-1.5 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent resize-y"
            />

            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Tags (comma separated)…"
              className="w-full h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />

            <div className="flex items-center justify-between gap-2">
              {savedMsg ? (
                <span className="text-[11px] text-metro-accent flex items-center gap-1 truncate">
                  <Check className="w-3 h-3 shrink-0" />
                  {savedMsg}
                </span>
              ) : (
                <span className="text-[10px] font-mono text-metro-muted truncate">
                  {doc.title}
                </span>
              )}
              <button
                type="button"
                disabled={saving || !front.trim() || (kind === 'qa' && !back.trim())}
                onClick={() => void handleSave()}
                className="h-7 px-3 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default CardScratchpadPlugin;
