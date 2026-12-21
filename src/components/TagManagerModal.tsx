import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  GitMerge,
  Loader2,
  Pencil,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteTagGlobally,
  getAllTagUsage,
  mergeTagsGlobally,
  normalizeTag,
  renameTagGlobally,
  type TagUsageSummary,
} from '../db/schema';

interface TagManagerModalProps {
  open: boolean;
  onClose: () => void;
  onTagsChanged: () => Promise<void> | void;
}

export const TagManagerModal: React.FC<TagManagerModalProps> = ({
  open,
  onClose,
  onTagsChanged,
}) => {
  const [items, setItems] = useState<TagUsageSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'count'>('name');
  const [notice, setNotice] = useState<string | null>(null);

  // Per-row interactive state
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [mergingKey, setMergingKey] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState('');
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Multi-select bulk merge
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [bulkTarget, setBulkTarget] = useState('');

  const loadTags = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getAllTagUsage();
      setItems(next);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setRenamingKey(null);
    setMergingKey(null);
    setDeletingKey(null);
    setSelectedKeys(new Set());
    setBulkTarget('');
    void loadTags();
  }, [open, loadTags]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (renamingKey || mergingKey || deletingKey) {
          setRenamingKey(null);
          setMergingKey(null);
          setDeletingKey(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, renamingKey, mergingKey, deletingKey]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter((it) => it.key.includes(q)) : [...items];
    if (sortBy === 'count') {
      list.sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag));
    } else {
      list.sort((a, b) => a.tag.localeCompare(b.tag));
    }
    return list;
  }, [items, query, sortBy]);

  if (!open) return null;

  const flashNotice = (msg: string) => {
    setNotice(msg);
  };

  const handleRename = async (item: TagUsageSummary) => {
    const clean = normalizeTag(renameValue);
    if (!clean) return;
    if (clean === item.tag) {
      setRenamingKey(null);
      return;
    }
    setBusy(true);
    try {
      const isMerge = items.some((other) => other.key === clean.toLowerCase() && other.key !== item.key);
      const res = isMerge
        ? await mergeTagsGlobally([item.tag], clean)
        : await renameTagGlobally(item.tag, clean);
      const totalUpdated = res.highlightsUpdated + res.flashcardsUpdated + res.pinsUpdated;
      setRenamingKey(null);
      setRenameValue('');
      await Promise.all([loadTags(), onTagsChanged()]);
      flashNotice(
        isMerge
          ? `Merged "${item.tag}" into "${clean}" (${totalUpdated} item${totalUpdated === 1 ? '' : 's'}).`
          : `Renamed "${item.tag}" to "${clean}" (${totalUpdated} item${totalUpdated === 1 ? '' : 's'}).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMergeSingle = async (item: TagUsageSummary) => {
    const clean = normalizeTag(mergeTarget);
    if (!clean || clean.toLowerCase() === item.key) return;
    setBusy(true);
    try {
      const res = await mergeTagsGlobally([item.tag], clean);
      const totalUpdated = res.highlightsUpdated + res.flashcardsUpdated + res.pinsUpdated;
      setMergingKey(null);
      setMergeTarget('');
      await Promise.all([loadTags(), onTagsChanged()]);
      flashNotice(
        `Merged "${item.tag}" into "${clean}" (${totalUpdated} item${totalUpdated === 1 ? '' : 's'}).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBulkMerge = async () => {
    const clean = normalizeTag(bulkTarget);
    const sources = items.filter((it) => selectedKeys.has(it.key)).map((it) => it.tag);
    if (!clean || sources.length < 2) return;
    setBusy(true);
    try {
      const res = await mergeTagsGlobally(sources, clean);
      const totalUpdated = res.highlightsUpdated + res.flashcardsUpdated + res.pinsUpdated;
      setSelectedKeys(new Set());
      setBulkTarget('');
      await Promise.all([loadTags(), onTagsChanged()]);
      flashNotice(
        `Merged ${sources.length} tags into "${clean}" (${totalUpdated} item${totalUpdated === 1 ? '' : 's'}).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: TagUsageSummary) => {
    setBusy(true);
    try {
      const res = await deleteTagGlobally(item.tag);
      const totalUpdated = res.highlightsUpdated + res.flashcardsUpdated + res.pinsUpdated;
      setDeletingKey(null);
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
      await Promise.all([loadTags(), onTagsChanged()]);
      flashNotice(
        `Deleted "${item.tag}" from ${totalUpdated} item${totalUpdated === 1 ? '' : 's'}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Tag Management"
      data-ui-id="tag-manager-modal"
    >
      <div
        className="w-full max-w-lg max-h-[84dvh] bg-metro-bg border border-metro-border rounded-[2px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 px-3.5 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Tag className="w-4 h-4 text-metro-accent shrink-0" />
            <span className="text-xs font-semibold text-metro-ink">Manage Tags</span>
            <span className="text-[10px] font-mono tabular-nums text-metro-muted">
              ({items.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tag Management"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & sort toolbar */}
        <div className="p-3 bg-metro-surface border-b border-metro-border space-y-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0 relative">
              <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tags…"
                aria-label="Filter tags"
                className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
              />
            </div>
            <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden shrink-0">
              <button
                type="button"
                aria-pressed={sortBy === 'name'}
                onClick={() => setSortBy('name')}
                className={`h-7 px-2 text-[11px] font-mono cursor-pointer ${
                  sortBy === 'name'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                A–Z
              </button>
              <button
                type="button"
                aria-pressed={sortBy === 'count'}
                onClick={() => setSortBy('count')}
                className={`h-7 px-2 text-[11px] font-mono border-l border-metro-border cursor-pointer ${
                  sortBy === 'count'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                Used
              </button>
            </div>
          </div>

          {selectedKeys.size >= 2 && (
            <div className="flex items-center gap-1.5 p-2 border border-metro-accent bg-metro-accent-soft rounded-[2px]">
              <GitMerge className="w-3.5 h-3.5 text-metro-accent shrink-0" />
              <span className="text-[11px] font-mono text-metro-ink shrink-0">
                {selectedKeys.size} →
              </span>
              <input
                type="text"
                value={bulkTarget}
                onChange={(e) => setBulkTarget(e.target.value)}
                placeholder="Target tag name…"
                aria-label="Target tag name for bulk merge"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleBulkMerge();
                }}
                list="lexicon-tag-merge-options"
                className="flex-1 min-w-0 h-6 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
              />
              <datalist id="lexicon-tag-merge-options">
                {items.map((it) => (
                  <option key={it.key} value={it.tag} />
                ))}
              </datalist>
              <button
                type="button"
                disabled={busy || !normalizeTag(bulkTarget)}
                onClick={() => void handleBulkMerge()}
                className="h-6 px-2.5 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-40 shrink-0"
              >
                Merge
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedKeys(new Set());
                  setBulkTarget('');
                }}
                aria-label="Clear selection"
                className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {notice && (
            <div className="px-2.5 py-1.5 border border-metro-border bg-metro-bg text-[11px] text-metro-ink rounded-[2px] flex items-center justify-between gap-2">
              <span className="truncate">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Tag list */}
        <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[180px]">
          {loading ? (
            <div className="py-12 flex items-center justify-center text-metro-muted">
              <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-metro-muted">
              {items.length === 0
                ? 'No study tags yet. Add tags to highlights or flashcards to manage them here.'
                : 'No tags match your filter.'}
            </div>
          ) : (
            filtered.map((item) => {
              const isRenaming = renamingKey === item.key;
              const isMerging = mergingKey === item.key;
              const isDeleting = deletingKey === item.key;
              const otherTags = items.filter((other) => other.key !== item.key);

              return (
                <div key={item.key} className="px-3 py-2 space-y-1.5 hover:bg-metro-surface/70">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedKeys.has(item.key)}
                        onChange={() => toggleSelect(item.key)}
                        aria-label={`Select tag ${item.tag} for bulk merge`}
                        className="accent-metro-accent cursor-pointer shrink-0"
                      />
                      {isRenaming ? (
                        <div className="flex items-center gap-1 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            aria-label={`Rename tag ${item.tag}`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRename(item);
                              if (e.key === 'Escape') setRenamingKey(null);
                            }}
                            className="h-6 w-36 px-1.5 text-xs font-mono bg-metro-bg border border-metro-accent rounded-[2px] text-metro-ink focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busy || !normalizeTag(renameValue)}
                            onClick={() => void handleRename(item)}
                            aria-label="Save renamed tag"
                            className="h-6 w-6 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center justify-center cursor-pointer disabled:opacity-40"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingKey(null)}
                            aria-label="Cancel rename"
                            className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex items-center gap-2 flex-wrap">
                          <span className="px-1.5 py-0.5 text-[11px] font-mono bg-metro-accent-soft text-metro-accent border border-metro-accent/40 rounded-[2px] truncate max-w-[180px]">
                            {item.tag}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-metro-muted whitespace-nowrap">
                            {item.highlights > 0 && `${item.highlights} hl`}
                            {item.highlights > 0 && item.flashcards > 0 && ' · '}
                            {item.flashcards > 0 && `${item.flashcards} card`}
                            {(item.highlights > 0 || item.flashcards > 0) && item.pins > 0 && ' · '}
                            {item.pins > 0 && `${item.pins} pin`}
                          </span>
                        </div>
                      )}
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          title={`Rename ${item.tag}`}
                          aria-label={`Rename ${item.tag}`}
                          onClick={() => {
                            setMergingKey(null);
                            setDeletingKey(null);
                            setRenamingKey(item.key);
                            setRenameValue(item.tag);
                          }}
                          className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:border-metro-accent rounded-[2px] cursor-pointer disabled:opacity-40"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || otherTags.length === 0}
                          title={`Merge ${item.tag} into another tag`}
                          aria-label={`Merge ${item.tag} into another tag`}
                          onClick={() => {
                            setRenamingKey(null);
                            setDeletingKey(null);
                            setMergingKey(isMerging ? null : item.key);
                            setMergeTarget(otherTags[0]?.tag ?? '');
                          }}
                          className={`h-6 w-6 flex items-center justify-center border rounded-[2px] cursor-pointer disabled:opacity-35 ${
                            isMerging
                              ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                              : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:border-metro-accent'
                          }`}
                        >
                          <GitMerge className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          title={`Delete ${item.tag}`}
                          aria-label={`Delete ${item.tag}`}
                          onClick={() => {
                            setRenamingKey(null);
                            setMergingKey(null);
                            setDeletingKey(isDeleting ? null : item.key);
                          }}
                          className={`h-6 w-6 flex items-center justify-center border rounded-[2px] cursor-pointer disabled:opacity-40 ${
                            isDeleting
                              ? 'border-metro-danger bg-metro-danger/10 text-metro-danger'
                              : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-danger hover:border-metro-danger'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isMerging && otherTags.length > 0 && (
                    <div className="pl-6 flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-metro-muted shrink-0">into</span>
                      <select
                        value={mergeTarget}
                        onChange={(e) => setMergeTarget(e.target.value)}
                        aria-label={`Select target tag to merge ${item.tag} into`}
                        className="flex-1 min-w-0 h-6 px-1.5 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                      >
                        {otherTags.map((ot) => (
                          <option key={ot.key} value={ot.tag}>
                            {ot.tag} ({ot.total})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !mergeTarget}
                        onClick={() => void handleMergeSingle(item)}
                        className="h-6 px-2.5 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-40 shrink-0"
                      >
                        Merge
                      </button>
                      <button
                        type="button"
                        onClick={() => setMergingKey(null)}
                        className="h-6 px-2 border border-metro-border bg-metro-bg text-[11px] text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {isDeleting && (
                    <div className="pl-6 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-metro-danger">
                        Remove from {item.total} item{item.total === 1 ? '' : 's'}?
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(item)}
                          className="h-6 px-2.5 bg-metro-danger text-white text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:opacity-40"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingKey(null)}
                          className="h-6 px-2 border border-metro-border bg-metro-bg text-[11px] text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
