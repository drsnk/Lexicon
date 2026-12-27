import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Keyboard,
  MousePointerClick,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { DEFAULT_SHORTCUTS, type ShortcutActionId } from '../../db/schema';
import {
  eventToShortcutString,
  formatShortcutBinding,
  MOUSE_SHORTCUT_META,
  SHORTCUT_ACTION_META,
  type ShortcutTier,
} from '../../utils/shortcuts';
import type { PluginComponentProps } from '../types';

type TabMode = 'keyboard' | 'mouse';
type TierFilter = 'all' | ShortcutTier;

const KeyboardShortcutsPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const shortcuts = ctx.shortcuts ?? DEFAULT_SHORTCUTS;
  const canEdit = Boolean(ctx.setShortcuts);

  const [tab, setTab] = useState<TabMode>('keyboard');
  const [tier, setTier] = useState<TierFilter>('all');
  const [query, setQuery] = useState('');
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [copied, setCopied] = useState(false);

  // Inform App.tsx to suspend global shortcut firing while recording a new binding
  useEffect(() => {
    ctx.setRecordingShortcut?.(recordingId !== null);
    return () => {
      ctx.setRecordingShortcut?.(false);
    };
  }, [recordingId, ctx]);

  useEffect(() => {
    if (!recordingId || !ctx.setShortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        ctx.setShortcuts?.({ ...shortcuts, [recordingId]: '' });
        setRecordingId(null);
        return;
      }
      const nextBinding = eventToShortcutString(e);
      if (!nextBinding) return;
      ctx.setShortcuts?.({ ...shortcuts, [recordingId]: nextBinding });
      setRecordingId(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingId, shortcuts, ctx]);

  const conflicts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const val of Object.values(shortcuts)) {
      const clean = val.trim().toLowerCase();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
    const dupes = new Set<string>();
    for (const [k, n] of counts.entries()) {
      if (n > 1) dupes.add(k);
    }
    return dupes;
  }, [shortcuts]);

  const groupedKeyboard = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, typeof SHORTCUT_ACTION_META>();
    for (const item of SHORTCUT_ACTION_META) {
      if (tier !== 'all' && item.tier !== tier) continue;
      const binding = shortcuts[item.id] ?? '';
      const formatted = formatShortcutBinding(binding);
      if (
        q &&
        !item.label.toLowerCase().includes(q) &&
        !item.group.toLowerCase().includes(q) &&
        !formatted.toLowerCase().includes(q) &&
        !binding.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, [query, tier, shortcuts]);

  const groupedMouse = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, typeof MOUSE_SHORTCUT_META>();
    for (const item of MOUSE_SHORTCUT_META) {
      if (tier !== 'all' && item.tier !== tier) continue;
      if (
        q &&
        !item.gesture.toLowerCase().includes(q) &&
        !item.action.toLowerCase().includes(q) &&
        !item.group.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, [query, tier]);

  const handleCopyCheatSheet = async () => {
    const lines = [
      '# Lexicon Shortcuts Cheat Sheet',
      '',
      '| Action | Shortcut | Group |',
      '| --- | --- | --- |',
      ...SHORTCUT_ACTION_META.map(
        (m) => `| ${m.label} | ${formatShortcutBinding(shortcuts[m.id] ?? '')} | ${m.group} |`
      ),
      '',
      '## Mouse & Touch',
      '',
      '| Gesture | Action |',
      '| --- | --- |',
      ...MOUSE_SHORTCUT_META.map((m) => `| ${m.gesture} | ${m.action} |`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col max-h-[82dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink truncate">
          <Keyboard className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Keyboard Shortcuts & Mapper</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Keyboard Shortcuts"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Controls */}
      <div className="p-2.5 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex-1 min-w-[160px] relative">
            <Search className="w-3.5 h-3.5 text-metro-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search action or key…"
              aria-label="Search shortcuts"
              className="w-full h-7 pl-7 pr-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            />
          </div>

          <button
            type="button"
            onClick={handleCopyCheatSheet}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg hover:border-metro-accent text-xs font-medium text-metro-ink rounded-[2px] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-metro-accent" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-metro-muted" />
            )}
            <span>{copied ? 'Copied' : 'Cheat sheet'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
            <button
              type="button"
              aria-pressed={tab === 'keyboard'}
              onClick={() => setTab('keyboard')}
              className={`h-6 px-2.5 text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                tab === 'keyboard'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <Keyboard className="w-3 h-3" />
              <span>Keyboard</span>
            </button>
            <button
              type="button"
              aria-pressed={tab === 'mouse'}
              onClick={() => setTab('mouse')}
              className={`h-6 px-2.5 text-[11px] font-medium flex items-center gap-1 border-l border-metro-border cursor-pointer ${
                tab === 'mouse'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <MousePointerClick className="w-3 h-3" />
              <span>Mouse & Touch</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                ['all', 'All'],
                ['basics', 'Basics'],
                ['advanced', 'Advanced'],
              ] as Array<[TierFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tier === id}
                onClick={() => setTier(id)}
                className={`h-6 px-2 border text-[10.5px] font-medium rounded-[2px] cursor-pointer ${
                  tier === id
                    ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                    : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {recordingId && (
          <div className="text-[11px] text-metro-accent bg-metro-accent-soft border border-metro-accent/40 px-2.5 py-1.5 rounded-[2px]">
            Press a new key combination (Esc to cancel, Backspace to clear).
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto bg-metro-bg p-3 space-y-3 min-h-[180px]">
        {tab === 'keyboard' ? (
          groupedKeyboard.length === 0 ? (
            <div className="py-10 text-center text-xs text-metro-muted">No matching shortcuts.</div>
          ) : (
            groupedKeyboard.map(([group, items]) => (
              <div key={group} className="space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-metro-muted px-1">
                  {group}
                </div>
                <div className="border border-metro-border bg-metro-surface rounded-[2px] divide-y divide-metro-border/70">
                  {items.map((item) => {
                    const binding = shortcuts[item.id] ?? '';
                    const isRecording = recordingId === item.id;
                    const isConflict =
                      Boolean(binding.trim()) && conflicts.has(binding.trim().toLowerCase());
                    return (
                      <div
                        key={item.id}
                        className="px-3 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs text-metro-ink truncate flex items-center gap-1.5">
                          <span>{item.label}</span>
                          {isConflict && (
                            <span
                              title="Duplicate binding shared with another action"
                              className="text-amber-600 inline-flex items-center"
                            >
                              <AlertTriangle className="w-3 h-3" />
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() =>
                              setRecordingId((cur) => (cur === item.id ? null : item.id))
                            }
                            aria-label={`Remap ${item.label}`}
                            className={`h-6 min-w-[72px] px-2 border rounded-[2px] text-[10.5px] font-mono font-medium cursor-pointer disabled:cursor-default ${
                              isRecording
                                ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                                : isConflict
                                ? 'border-amber-500 bg-amber-500/10 text-amber-700'
                                : 'border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent'
                            }`}
                          >
                            {isRecording ? 'Press key…' : formatShortcutBinding(binding)}
                          </button>
                          {canEdit && binding && (
                            <button
                              type="button"
                              onClick={() =>
                                ctx.setShortcuts?.({ ...shortcuts, [item.id]: '' })
                              }
                              title="Clear shortcut"
                              aria-label={`Clear ${item.label} shortcut`}
                              className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )
        ) : groupedMouse.length === 0 ? (
          <div className="py-10 text-center text-xs text-metro-muted">No matching gestures.</div>
        ) : (
          groupedMouse.map(([group, items]) => (
            <div key={group} className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-metro-muted px-1">
                {group}
              </div>
              <div className="border border-metro-border bg-metro-surface rounded-[2px] divide-y divide-metro-border/70">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs font-medium text-metro-ink shrink-0">
                      {item.gesture}
                    </span>
                    <span className="text-[11px] text-metro-muted text-right">{item.action}</span>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      {tab === 'keyboard' && (
        <div className="px-3 py-2 border-t border-metro-border bg-metro-surface flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] text-metro-muted">
            {conflicts.size > 0
              ? `${conflicts.size} duplicate key binding${conflicts.size === 1 ? '' : 's'} detected.`
              : 'Click any key badge to record a new shortcut.'}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setRecordingId(null);
                ctx.setShortcuts?.({ ...DEFAULT_SHORTCUTS });
              }}
              className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink text-[11px] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset defaults</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default KeyboardShortcutsPlugin;
