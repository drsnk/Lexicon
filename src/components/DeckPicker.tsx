import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { FlashcardRecord } from '../db/schema';
import {
  buildDeckTree,
  collectDeckSuggestions,
  DEFAULT_DECK_FILTER,
  getParentDeckPath,
  normalizeDeckPath,
  type DeckTreeNode,
} from '../utils/deckUtils';

interface DeckTreePickerProps {
  cards: FlashcardRecord[];
  savedDecks: string[];
  selectedDeck: string; // 'all' | DEFAULT_DECK_FILTER | 'Parent::Subdeck'
  onSelectDeck: (deckPath: string) => void;
  onCreateDeck?: (deckPath: string) => void;
  onRenameDeck?: (oldPath: string, newPath: string) => void;
  onDeleteDeck?: (deckPath: string) => void;
}

/**
 * Compact collapsible Deck & Subdeck selector embedded in the Flashcards Review panel.
 * Stays collapsed to a single hairline bar until clicked, keeping the UI minimal.
 */
export const DeckTreePicker: React.FC<DeckTreePickerProps> = ({
  cards,
  savedDecks,
  selectedDeck,
  onSelectDeck,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
}) => {
  const [open, setOpen] = useState(false);
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set());
  const [addingParent, setAddingParent] = useState<string | null>(null); // '' for root, or parent path
  const [newDeckName, setNewDeckName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const { tree, defaultStats, allStats } = useMemo(() => {
    const now = Date.now();
    let defaultTotal = 0;
    let defaultDue = 0;
    let allDue = 0;
    for (const c of cards) {
      const isDue = c.dueDate <= now;
      if (isDue) allDue += 1;
      if (!normalizeDeckPath(c.deck)) {
        defaultTotal += 1;
        if (isDue) defaultDue += 1;
      }
    }
    return {
      tree: buildDeckTree(cards, savedDecks, now),
      defaultStats: { total: defaultTotal, due: defaultDue },
      allStats: { total: cards.length, due: allDue },
    };
  }, [cards, savedDecks]);

  const activeLabel =
    selectedDeck === 'all'
      ? 'All Decks'
      : selectedDeck === DEFAULT_DECK_FILTER
      ? 'General'
      : selectedDeck.split('::').join(' ▸ ');

  const toggleCollapse = (path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const submitAddDeck = () => {
    const cleanLeaf = normalizeDeckPath(newDeckName);
    if (!cleanLeaf || addingParent === null) return;
    const full = addingParent ? `${addingParent}::${cleanLeaf}` : cleanLeaf;
    onCreateDeck?.(full);
    setNewDeckName('');
    setAddingParent(null);
    onSelectDeck(full);
  };

  const submitRename = () => {
    if (!renamingPath) return;
    const cleanNew = normalizeDeckPath(renameValue);
    if (!cleanNew || cleanNew === renamingPath) {
      setRenamingPath(null);
      return;
    }
    onRenameDeck?.(renamingPath, cleanNew);
    if (selectedDeck.toLowerCase() === renamingPath.toLowerCase()) {
      onSelectDeck(cleanNew);
    } else if (selectedDeck.toLowerCase().startsWith(`${renamingPath.toLowerCase()}::`)) {
      onSelectDeck(`${cleanNew}${selectedDeck.slice(renamingPath.length)}`);
    }
    setRenamingPath(null);
  };

  const renderNodes = (nodes: DeckTreeNode[], nested = false): React.ReactNode =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const expanded = !collapsedPaths.has(node.path);
      const isSelected = selectedDeck.toLowerCase() === node.path.toLowerCase();
      const isRenaming = renamingPath === node.path;
      const isConfirmingDel = confirmDeletePath === node.path;

      return (
        <div
          key={node.path}
          className={nested ? 'border-l border-metro-border/60 ml-2.5 pl-1' : undefined}
        >
          <div
            className={`group px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-1 text-xs ${
              isSelected
                ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                : 'hover:bg-metro-surface-alt text-metro-ink'
            }`}
          >
            {isRenaming ? (
              <div className="flex items-center gap-1 flex-1 min-w-0">
                <input
                  type="text"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitRename();
                    if (e.key === 'Escape') setRenamingPath(null);
                  }}
                  aria-label="Rename deck path"
                  className="flex-1 min-w-0 h-5 px-1 text-[11px] bg-metro-bg border border-metro-accent text-metro-ink rounded-[2px] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={submitRename}
                  aria-label="Confirm rename"
                  className="h-5 w-5 flex items-center justify-center text-metro-accent cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingPath(null)}
                  aria-label="Cancel rename"
                  className="h-5 w-5 flex items-center justify-center text-metro-muted cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onSelectDeck(node.path)}
                  className="flex items-center gap-1 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {hasChildren ? (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(node.path);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation();
                          e.preventDefault();
                          toggleCollapse(node.path);
                        }
                      }}
                      className="w-4 h-4 flex items-center justify-center text-metro-muted hover:text-metro-ink shrink-0"
                    >
                      <ChevronRight
                        className={`w-3 h-3 transition-transform ${
                          expanded ? 'rotate-90 text-metro-accent' : ''
                        }`}
                      />
                    </span>
                  ) : (
                    <Folder className="w-3 h-3 text-metro-muted shrink-0 ml-0.5 mr-0.5" />
                  )}
                  <span className="truncate text-[11.5px]">{node.name}</span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {isConfirmingDel ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteDeck?.(node.path);
                          if (
                            selectedDeck.toLowerCase() === node.path.toLowerCase() ||
                            selectedDeck.toLowerCase().startsWith(`${node.path.toLowerCase()}::`)
                          ) {
                            onSelectDeck(getParentDeckPath(node.path) || 'all');
                          }
                          setConfirmDeletePath(null);
                        }}
                        className="h-4 px-1 bg-metro-danger text-white text-[9px] font-mono font-bold rounded-[1px] cursor-pointer"
                      >
                        Del
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePath(null)}
                        className="h-4 w-4 flex items-center justify-center text-metro-muted cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        {onCreateDeck && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingParent(node.path);
                              setNewDeckName('');
                            }}
                            title={`Add subdeck under ${node.name}`}
                            aria-label={`Add subdeck under ${node.name}`}
                            className="h-4 w-4 flex items-center justify-center text-metro-muted hover:text-metro-accent cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {onRenameDeck && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingPath(node.path);
                              setRenameValue(node.path);
                            }}
                            title="Rename deck"
                            aria-label={`Rename ${node.name}`}
                            className="h-4 w-4 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {onDeleteDeck && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePath(node.path)}
                            title="Delete deck (moves cards up)"
                            aria-label={`Delete ${node.name}`}
                            className="h-4 w-4 flex items-center justify-center text-metro-muted hover:text-metro-danger cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                        {node.dueCount > 0 && (
                          <span className="text-metro-accent font-semibold mr-1">
                            {node.dueCount}
                          </span>
                        )}
                        {node.totalCount}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {hasChildren && expanded && (
            <div className="mt-0.5 space-y-0.5">{renderNodes(node.children, true)}</div>
          )}
        </div>
      );
    });

  return (
    <div className="border border-metro-border bg-metro-surface rounded-[2px] shrink-0 overflow-hidden">
      <button
        type="button"
        data-ui-id="deck-picker-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full h-7 px-2 flex items-center justify-between gap-2 text-xs hover:bg-metro-surface-alt cursor-pointer"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <FolderOpen className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          )}
          <span className="font-medium text-metro-ink truncate">{activeLabel}</span>
        </span>
        <ChevronRight
          className={`w-3.5 h-3.5 text-metro-muted transition-transform shrink-0 ${
            open ? 'rotate-90' : ''
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-metro-border bg-metro-bg p-1.5 space-y-1 max-h-56 overflow-y-auto">
          {/* Root: All Decks */}
          <button
            type="button"
            onClick={() => onSelectDeck('all')}
            className={`w-full px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-2 text-[11.5px] cursor-pointer ${
              selectedDeck === 'all'
                ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                : 'hover:bg-metro-surface-alt text-metro-ink'
            }`}
          >
            <span className="truncate">All Decks</span>
            <span className="text-[10px] font-mono tabular-nums text-metro-muted">
              {allStats.due > 0 && (
                <span className="text-metro-accent font-semibold mr-1">{allStats.due}</span>
              )}
              {allStats.total}
            </span>
          </button>

          {/* Default / unassigned bucket */}
          {(defaultStats.total > 0 || tree.length > 0) && (
            <button
              type="button"
              onClick={() => onSelectDeck(DEFAULT_DECK_FILTER)}
              className={`w-full px-1.5 py-1 rounded-[2px] flex items-center justify-between gap-2 text-[11.5px] cursor-pointer ${
                selectedDeck === DEFAULT_DECK_FILTER
                  ? 'bg-metro-accent-soft text-metro-ink font-semibold'
                  : 'hover:bg-metro-surface-alt text-metro-muted'
              }`}
            >
              <span className="truncate">General</span>
              <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                {defaultStats.due > 0 && (
                  <span className="text-metro-accent font-semibold mr-1">{defaultStats.due}</span>
                )}
                {defaultStats.total}
              </span>
            </button>
          )}

          {/* Nested Deck Tree */}
          {tree.length > 0 && (
            <div className="pt-1 border-t border-metro-border/60 space-y-0.5">
              {renderNodes(tree, false)}
            </div>
          )}

          {/* Inline Add Deck / Subdeck input */}
          {onCreateDeck && (
            <div className="pt-1 border-t border-metro-border/60">
              {addingParent !== null ? (
                <div className="space-y-1">
                  {addingParent && (
                    <div className="text-[9.5px] font-mono text-metro-muted truncate px-1">
                      Under {addingParent}::
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      value={newDeckName}
                      onChange={(e) => setNewDeckName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitAddDeck();
                        if (e.key === 'Escape') {
                          setAddingParent(null);
                          setNewDeckName('');
                        }
                      }}
                      placeholder={addingParent ? 'Subdeck name' : 'Deck or Parent::Sub'}
                      aria-label="New deck name"
                      className="flex-1 min-w-0 h-6 px-1.5 text-[11px] bg-metro-surface border border-metro-accent text-metro-ink rounded-[2px] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={submitAddDeck}
                      aria-label="Create deck"
                      className="h-6 w-6 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingParent(null);
                        setNewDeckName('');
                      }}
                      aria-label="Cancel new deck"
                      className="h-6 w-6 border border-metro-border bg-metro-surface text-metro-muted rounded-[2px] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-ui-id="btn-add-deck"
                  onClick={() => {
                    setAddingParent('');
                    setNewDeckName('');
                  }}
                  className="w-full h-6 px-1.5 text-[10.5px] font-medium text-metro-accent hover:bg-metro-accent-soft rounded-[2px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FolderPlus className="w-3 h-3" />
                  <span>New Deck / Subdeck</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface DeckInputProps {
  value: string;
  cards: FlashcardRecord[];
  savedDecks: string[];
  onChange: (nextDeck: string) => void;
  onCreateDeck?: (deckPath: string) => void;
}

/**
 * Custom inline Deck/Subdeck autocomplete input inside the Create/Edit card composer.
 * Replaces native <datalist> so suggestions are consistent across desktop, iPad, and iframes,
 * with keyboard navigation, hierarchical display, General option, and instant subdeck creation.
 */
export const DeckInput: React.FC<DeckInputProps> = ({
  value,
  cards,
  savedDecks,
  onChange,
  onCreateDeck,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);

  const suggestions = useMemo(
    () => collectDeckSuggestions(cards, savedDecks, value),
    [cards, savedDecks, value]
  );

  const normalizedValue = normalizeDeckPath(value);
  const exactExists = useMemo(
    () =>
      Boolean(normalizedValue) &&
      suggestions.some((s) => s.toLowerCase() === normalizedValue.toLowerCase()),
    [normalizedValue, suggestions]
  );

  const menuItems = useMemo(() => {
    const items: Array<{ kind: 'create' | 'deck' | 'general'; value: string; label: string }> = [];
    if (normalizedValue && !exactExists) {
      items.push({
        kind: 'create',
        value: normalizedValue,
        label: `Create “${normalizedValue.split('::').join(' ▸ ')}”`,
      });
    }
    for (const path of suggestions) {
      items.push({
        kind: 'deck',
        value: path,
        label: path.split('::').join(' ▸ '),
      });
    }
    items.push({ kind: 'general', value: '', label: 'General (no deck)' });
    return items;
  }, [normalizedValue, exactExists, suggestions]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const pickItem = (item: { kind: 'create' | 'deck' | 'general'; value: string }) => {
    if (item.kind === 'create' && item.value) {
      onCreateDeck?.(item.value);
    }
    onChange(item.value);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(menuItems.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (menuItems[highlightIdx]) {
        e.preventDefault();
        pickItem(menuItems[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const appendSubdeckSeparator = () => {
    const base = normalizeDeckPath(value);
    if (!base) return;
    onChange(`${base}::`);
    setOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={`flex items-center gap-1.5 h-7 px-2 border bg-metro-surface rounded-[2px] ${
          open ? 'border-metro-accent' : 'border-metro-border'
        }`}
      >
        <Folder className="w-3.5 h-3.5 text-metro-accent shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Deck (use :: for subdeck)"
          aria-label="Card deck or subdeck"
          aria-autocomplete="list"
          aria-expanded={open}
          role="combobox"
          autoComplete="off"
          className="flex-1 min-w-0 bg-transparent text-[11px] text-metro-ink placeholder:text-metro-muted focus:outline-none"
        />
        {normalizedValue && !value.endsWith('::') && (
          <button
            type="button"
            onClick={appendSubdeckSeparator}
            title="Add subdeck (append ::)"
            aria-label="Append subdeck separator"
            className="h-4 px-1 text-[9.5px] font-mono text-metro-muted hover:text-metro-accent hover:bg-metro-accent-soft rounded-[1px] cursor-pointer shrink-0"
          >
            ::
          </button>
        )}
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
            title="Move to General deck"
            aria-label="Clear deck"
            className="text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="Browse saved decks & subdecks"
          aria-label="Toggle deck suggestions"
          className="text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
        >
          <ChevronDown
            className={`w-3 h-3 transition-transform ${open ? 'rotate-180 text-metro-accent' : ''}`}
          />
        </button>
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 bottom-full mb-1 z-30 border border-metro-border bg-metro-surface shadow-lg rounded-[2px] max-h-48 overflow-y-auto py-1"
        >
          {menuItems.map((item, idx) => {
            const highlighted = idx === highlightIdx;
            const isSelected =
              item.kind === 'deck'
                ? normalizedValue.toLowerCase() === item.value.toLowerCase()
                : item.kind === 'general' && !normalizedValue;
            return (
              <button
                key={`${item.kind}-${item.value}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIdx(idx)}
                onMouseDown={(e) => {
                  // Prevent input blur before selection fires
                  e.preventDefault();
                  pickItem(item);
                }}
                className={`w-full px-2 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                  highlighted
                    ? 'bg-metro-accent-soft text-metro-ink'
                    : isSelected
                    ? 'text-metro-accent font-semibold'
                    : item.kind === 'general'
                    ? 'text-metro-muted'
                    : 'text-metro-ink'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {item.kind === 'create' ? (
                    <Plus className="w-3 h-3 text-metro-accent shrink-0" />
                  ) : item.kind === 'deck' ? (
                    <Folder className="w-3 h-3 text-metro-muted shrink-0" />
                  ) : null}
                  <span className="truncate">{item.label}</span>
                </span>
                {isSelected && <Check className="w-3 h-3 text-metro-accent shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
