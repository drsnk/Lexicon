import React, { useMemo, useRef, useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import { normalizeTag } from '../db/schema';

interface TagEditorProps {
  tags: string[];
  availableTags?: string[];
  onToggleTag: (tag: string) => void;
  placeholder?: string;
  compact?: boolean;
  startOpen?: boolean;
  className?: string;
}

export const TagEditor: React.FC<TagEditorProps> = ({
  tags,
  availableTags = [],
  onToggleTag,
  placeholder = 'Tag...',
  compact = false,
  startOpen = false,
  className = '',
}) => {
  const [adding, setAdding] = useState(startOpen);
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const lowerSelected = useMemo(
    () => new Set(tags.map((t) => t.toLowerCase())),
    [tags]
  );

  const suggestions = useMemo(() => {
    const q = normalizeTag(inputValue).toLowerCase();
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of availableTags) {
      const clean = normalizeTag(raw);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (lowerSelected.has(lower) || seen.has(lower)) continue;
      if (q && !lower.includes(q)) continue;
      seen.add(lower);
      out.push(clean);
    }
    return out.slice(0, 8);
  }, [availableTags, inputValue, lowerSelected]);

  const commitInput = () => {
    const clean = normalizeTag(inputValue);
    if (!clean) return;
    if (!lowerSelected.has(clean.toLowerCase())) {
      onToggleTag(clean);
    }
    setInputValue('');
  };

  const chipHeight = compact ? 'h-5 text-[10px]' : 'h-5.5 text-[10.5px]';

  return (
    <div
      className={`flex flex-col gap-1 ${className}`}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1 flex-wrap">
        {tags.map((tag) => (
          <span
            key={tag}
            className={`${chipHeight} inline-flex items-center gap-1 px-1.5 font-mono bg-metro-accent-soft text-metro-accent border border-metro-accent/45 rounded-[2px] whitespace-nowrap max-w-[140px]`}
          >
            <span className="truncate">{tag}</span>
            <button
              type="button"
              onClick={() => onToggleTag(tag)}
              title={`Remove ${tag}`}
              aria-label={`Remove tag ${tag}`}
              className="hover:text-metro-danger cursor-pointer shrink-0"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}

        {adding ? (
          <div className="inline-flex items-center border border-metro-accent bg-metro-bg rounded-[2px] overflow-hidden">
            <input
              ref={inputRef}
              type="text"
              autoFocus={!startOpen}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  commitInput();
                } else if (e.key === 'Escape') {
                  e.stopPropagation();
                  setInputValue('');
                  if (!startOpen) setAdding(false);
                }
              }}
              placeholder={placeholder}
              aria-label="Add custom tag"
              className={`${compact ? 'h-5 w-20 text-[10px]' : 'h-5.5 w-24 text-[11px]'} px-1.5 font-mono bg-transparent text-metro-ink focus:outline-none select-text`}
            />
            <button
              type="button"
              onClick={() => {
                if (normalizeTag(inputValue)) {
                  commitInput();
                  inputRef.current?.focus();
                } else if (!startOpen) {
                  setAdding(false);
                }
              }}
              title="Add tag"
              aria-label="Add tag"
              className={`${compact ? 'h-5 w-5' : 'h-5.5 w-5.5'} flex items-center justify-center border-l border-metro-border text-metro-accent hover:bg-metro-accent-soft cursor-pointer`}
            >
              <Plus className="w-2.5 h-2.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            title="Add tag"
            aria-label="Add tag"
            className={`${chipHeight} px-1.5 inline-flex items-center gap-0.5 font-mono border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:border-metro-accent rounded-[2px] cursor-pointer`}
          >
            <Tag className="w-2.5 h-2.5" />
            <Plus className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {adding && suggestions.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap">
          {suggestions.map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => {
                onToggleTag(sug);
                setInputValue('');
              }}
              className="h-4.5 px-1.5 text-[9.5px] font-mono border border-dashed border-metro-border bg-metro-surface text-metro-muted hover:text-metro-accent hover:border-metro-accent rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              + {sug}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
