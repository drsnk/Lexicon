import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookA,
  BookMarked,
  Check,
  Copy,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteCustomMedicalEntry,
  getMedicalDictionarySize,
  importCustomMedicalEntries,
  isCustomMedicalTerm,
  lookupMedicalTerm,
  saveCustomMedicalEntry,
  searchMedicalTerms,
  type MedicalDictionaryEntry,
  type MedicalLookupResult,
} from '../utils/medicalLookup';
import {
  isTermInGlossary,
  subscribeSavedGlossary,
  toggleSavedGlossaryItem,
} from '../utils/savedGlossary';

interface MedicalLookupPopoverProps {
  initialResult: MedicalLookupResult | null;
  selectedQuery?: string;
  docId?: string;
  page?: number;
  onClose: () => void;
  onSaveAsCard?: (term: string, definition: string) => void;
}

const MATCH_BADGE_LABELS: Record<MedicalLookupResult['matchType'], string> = {
  exact: 'Local',
  alias: 'Alias',
  phrase: 'Match',
  morpheme: 'Roots',
  fuzzy: 'Fuzzy',
};

export const MedicalLookupPopover: React.FC<MedicalLookupPopoverProps> = ({
  initialResult,
  selectedQuery = '',
  docId,
  page,
  onClose,
  onSaveAsCard,
}) => {
  const importRef = useRef<HTMLInputElement>(null);
  const trackingKey = initialResult?.query ?? `__empty__:${selectedQuery}`;
  const [history, setHistory] = useState<MedicalLookupResult[]>(
    initialResult ? [initialResult] : []
  );
  const [copied, setCopied] = useState(false);
  const [manualQuery, setManualQuery] = useState(initialResult ? '' : selectedQuery);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customTerm, setCustomTerm] = useState('');
  const [customCategory, setCustomCategory] = useState('Custom');
  const [customDef, setCustomDef] = useState('');
  const [customFact, setCustomFact] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dictVersion, setDictVersion] = useState(0);
  const [glossaryVersion, setGlossaryVersion] = useState(0);

  // Reset internal navigation if user selects a brand-new term on the PDF
  const [trackedKey, setTrackedKey] = useState(trackingKey);
  if (trackedKey !== trackingKey) {
    setTrackedKey(trackingKey);
    setHistory(initialResult ? [initialResult] : []);
    setCopied(false);
    setManualQuery(initialResult ? '' : selectedQuery);
    setAddingCustom(false);
    setStatusMsg(null);
  }

  useEffect(() => {
    return subscribeSavedGlossary(() => setGlossaryVersion((v) => v + 1));
  }, []);

  const current = history.length > 0 ? history[history.length - 1] : null;
  const searchResults = useMemo(
    () => (current ? [] : searchMedicalTerms(manualQuery, 6)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, manualQuery, dictVersion]
  );

  const dictCount = useMemo(
    () => getMedicalDictionarySize(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dictVersion]
  );

  const inGlossary = useMemo(
    () => (current ? isTermInGlossary(current.entry.term) : false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, glossaryVersion]
  );

  const isCustomEntry = useMemo(
    () => (current ? isCustomMedicalTerm(current.entry.term) : false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, dictVersion]
  );

  const handleJumpRelated = (relatedTerm: string) => {
    const hit = lookupMedicalTerm(relatedTerm);
    if (!hit) return;
    setCopied(false);
    setStatusMsg(null);
    setHistory((prev) => [...prev, hit]);
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const term = customTerm.trim();
    const definition = customDef.trim();
    if (!term || !definition) return;
    const entry: MedicalDictionaryEntry = {
      term,
      category: customCategory.trim() || 'Custom',
      definition,
      keyFact: customFact.trim() || undefined,
    };
    const ok = saveCustomMedicalEntry(entry);
    if (ok) {
      setDictVersion((v) => v + 1);
      setAddingCustom(false);
      setCustomTerm('');
      setCustomDef('');
      setCustomFact('');
      setStatusMsg('Saved custom term');
      const hit = lookupMedicalTerm(term);
      if (hit) {
        setHistory([hit]);
      }
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.entries)
        ? parsed.entries
        : [];
      const count = importCustomMedicalEntries(list);
      setDictVersion((v) => v + 1);
      setStatusMsg(count > 0 ? `Imported ${count} entries` : 'No valid entries found');
    } catch {
      setStatusMsg('Invalid JSON file');
    }
  };

  if (!current) {
    return (
      <div
        data-ui-id="medical-lookup-popover"
        className="border-t border-metro-border bg-metro-bg p-2.5 space-y-2 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookMarked className="w-3 h-3 text-metro-accent shrink-0" />
            <span className="text-[10px] font-mono uppercase tracking-wider text-metro-accent font-semibold">
              Local Dictionary
            </span>
            <span className="text-[9.5px] font-mono text-metro-muted border border-metro-border px-1 rounded-[1px]">
              {dictCount}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAddingCustom((v) => !v);
                if (!addingCustom) {
                  setCustomTerm(manualQuery.trim() || selectedQuery.trim());
                }
              }}
              title="Add custom term"
              aria-label="Add custom term"
              className={`h-5 px-1.5 border text-[9.5px] font-mono rounded-[2px] flex items-center gap-0.5 cursor-pointer ${
                addingCustom
                  ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                  : 'border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink'
              }`}
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              title="Import JSON dictionary pack"
              aria-label="Import JSON dictionary pack"
              className="h-5 w-5 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
            >
              <Upload className="w-2.5 h-2.5" />
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleImportJson(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={onClose}
              title="Hide dictionary"
              aria-label="Hide dictionary"
              className="text-metro-muted hover:text-metro-ink p-0.5 cursor-pointer shrink-0 ml-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="text-[10px] font-mono text-metro-accent">{statusMsg}</div>
        )}

        {addingCustom ? (
          <form onSubmit={handleSaveCustom} className="space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                autoFocus
                required
                value={customTerm}
                onChange={(e) => setCustomTerm(e.target.value)}
                placeholder="Term"
                className="flex-1 min-w-0 h-7 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Category"
                className="w-24 h-7 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />
            </div>
            <textarea
              required
              rows={2}
              value={customDef}
              onChange={(e) => setCustomDef(e.target.value)}
              placeholder="Definition..."
              className="w-full p-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent resize-none"
            />
            <input
              type="text"
              value={customFact}
              onChange={(e) => setCustomFact(e.target.value)}
              placeholder="Optional key fact / pearl"
              className="w-full h-7 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setAddingCustom(false)}
                className="h-6 px-2 border border-metro-border bg-metro-surface text-[10.5px] text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-6 px-2.5 bg-metro-accent text-metro-accent-ink text-[10.5px] font-semibold rounded-[2px] cursor-pointer"
              >
                Save Term
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="relative">
              <Search className="w-3 h-3 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    onClose();
                  } else if (e.key === 'Enter' && manualQuery.trim()) {
                    const hit = lookupMedicalTerm(manualQuery);
                    if (hit) {
                      setHistory([hit]);
                    }
                  }
                }}
                placeholder="Search local medical terms..."
                aria-label="Search local medical dictionary"
                className="w-full h-7 pl-6 pr-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
              />
            </div>

            {searchResults.length > 0 ? (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {searchResults.map((item) => (
                  <button
                    key={item.term}
                    type="button"
                    onClick={() => handleJumpRelated(item.term)}
                    className="w-full text-left px-2 py-1 border border-metro-border bg-metro-surface hover:border-metro-accent hover:bg-metro-accent-soft/40 rounded-[2px] cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-[11px] text-metro-ink truncate">
                      {item.term}
                    </span>
                    <span className="text-[9.5px] font-mono text-metro-muted shrink-0">
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-metro-muted font-serif py-1">
                No local entry found for &ldquo;{manualQuery.trim()}&rdquo;. Click <strong>+ Add</strong> to save it locally.
              </p>
            )}
          </>
        )}
      </div>
    );
  }

  const { entry, morphemeParts } = current;

  const handleCopy = () => {
    const text = [
      `${entry.term} (${entry.category})`,
      entry.definition,
      entry.keyFact ? `Pearl: ${entry.keyFact}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleToggleGlossary = () => {
    const saved = toggleSavedGlossaryItem({
      term: entry.term,
      category: entry.category,
      definition: entry.definition,
      keyFact: entry.keyFact,
      docId,
      page,
    });
    setStatusMsg(saved ? 'Added to Glossary' : 'Removed from Glossary');
    window.setTimeout(() => setStatusMsg(null), 1500);
  };

  return (
    <div
      data-ui-id="medical-lookup-popover"
      className="border-t border-metro-border bg-metro-bg p-2.5 space-y-2 text-xs"
    >
      {/* Header: Category + Match Badge + Back/Close */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {history.length > 1 && (
              <button
                type="button"
                onClick={() => setHistory((prev) => prev.slice(0, -1))}
                title="Back"
                aria-label="Previous term"
                className="text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
            )}
            <BookMarked className="w-3 h-3 text-metro-accent shrink-0" />
            <span className="text-[10px] font-mono uppercase tracking-wider text-metro-accent font-semibold">
              {entry.category}
            </span>
            <span className="text-[9.5px] font-mono text-metro-muted border border-metro-border px-1 rounded-[1px]">
              {MATCH_BADGE_LABELS[current.matchType]}
            </span>
            {current.matchType === 'fuzzy' && (
              <span className="text-[9.5px] font-mono text-metro-muted">
                from &ldquo;{current.query}&rdquo;
              </span>
            )}
          </div>
          <div className="font-semibold text-[12.5px] text-metro-ink leading-snug">
            {entry.term}
            {entry.aliases && entry.aliases.length > 0 && current.matchType !== 'morpheme' && (
              <span className="ml-1.5 text-[10px] font-mono font-normal text-metro-muted">
                {entry.aliases.slice(0, 2).join(', ')}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Hide definition"
          aria-label="Hide definition"
          className="text-metro-muted hover:text-metro-ink p-0.5 cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Morpheme Chips (when matched by offline root analysis) */}
      {morphemeParts && morphemeParts.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {morphemeParts.map((part, idx) => (
            <span
              key={`${part.affix}-${idx}`}
              className="px-1.5 py-0.5 text-[10px] font-mono border border-metro-border bg-metro-surface text-metro-ink rounded-[2px]"
            >
              <strong className="text-metro-accent">{part.affix}</strong> {part.meaning}
            </span>
          ))}
        </div>
      )}

      {/* Definition */}
      <p className="text-[11.5px] text-metro-ink font-serif leading-relaxed">
        {entry.definition}
      </p>

      {/* Optional High-Yield Key Fact */}
      {entry.keyFact && (
        <div className="px-2 py-1 border-l-2 border-metro-accent bg-metro-accent-soft/50 text-[10.5px] text-metro-ink leading-snug">
          {entry.keyFact}
        </div>
      )}

      {/* Optional Etymology line */}
      {entry.etymology && !morphemeParts && (
        <div className="text-[10px] font-mono text-metro-muted leading-snug">
          {entry.etymology}
        </div>
      )}

      {/* Clickable Related Terms */}
      {entry.related && entry.related.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap pt-0.5">
          {entry.related.slice(0, 4).map((rel) => {
            const exists = Boolean(lookupMedicalTerm(rel));
            if (!exists) return null;
            return (
              <button
                key={rel}
                type="button"
                onClick={() => handleJumpRelated(rel)}
                className="px-1.5 py-0.5 text-[10px] font-mono border border-metro-border bg-metro-surface hover:border-metro-accent hover:text-metro-accent text-metro-muted rounded-[2px] cursor-pointer"
              >
                {rel}
              </button>
            );
          })}
        </div>
      )}

      {statusMsg && (
        <div className="text-[10px] font-mono text-metro-accent">{statusMsg}</div>
      )}

      {/* Action Footer */}
      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-metro-border/70">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="h-6 px-2 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt text-[10.5px] text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-metro-accent" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleToggleGlossary}
            title={inGlossary ? 'Remove from Glossary' : 'Save to Glossary'}
            aria-label={inGlossary ? 'Remove from Glossary' : 'Save to Glossary'}
            aria-pressed={inGlossary}
            className={`h-6 px-1.5 border text-[10.5px] rounded-[2px] flex items-center gap-1 cursor-pointer ${
              inGlossary
                ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-medium'
                : 'border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink'
            }`}
          >
            <BookA className="w-3 h-3" />
            <span>{inGlossary ? 'Saved' : 'Glossary'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setHistory([]);
              setManualQuery('');
              setStatusMsg(null);
            }}
            title="Search dictionary"
            aria-label="Search dictionary"
            className="h-6 w-6 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <Search className="w-3 h-3" />
          </button>
          {isCustomEntry && (
            <button
              type="button"
              onClick={() => {
                deleteCustomMedicalEntry(entry.term);
                setDictVersion((v) => v + 1);
                setHistory([]);
                setManualQuery('');
                setStatusMsg('Removed custom term');
              }}
              title="Delete custom entry"
              aria-label="Delete custom entry"
              className="h-6 w-6 border border-metro-border bg-metro-surface hover:text-metro-danger text-metro-muted rounded-[2px] flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {onSaveAsCard && (
          <button
            type="button"
            onClick={() => {
              const back = [entry.definition, entry.keyFact ? `\n\n${entry.keyFact}` : ''].join('');
              onSaveAsCard(entry.term, back);
              onClose();
            }}
            className="h-6 px-2 border border-metro-accent bg-metro-accent-soft hover:bg-metro-accent hover:text-metro-accent-ink text-[10.5px] font-medium text-metro-accent rounded-[2px] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>To Card</span>
          </button>
        )}
      </div>
    </div>
  );
};
