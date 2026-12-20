import {
  Bookmark,
  Columns2,
  Command,
  Download,
  Timer,
  Volume2,
} from 'lucide-react';
import type {
  LexiconPluginManifest,
  PluginEventMap,
  PluginId,
} from './types';

const STORAGE_KEY = 'lexicon-plugins-v1';
const PINNED_STORAGE_KEY = 'lexicon-plugins-pinned-v1';

/**
 * Single registry for all optional Lexicon tools.
 * Each plugin is code-split with dynamic import() so unused or disabled
 * plugins add zero runtime memory and zero initial render work.
 */
export const PLUGIN_MANIFESTS: LexiconPluginManifest[] = [
  {
    id: 'command-palette',
    label: 'Command Palette',
    description: 'Jump to docs, chapters, pages, and actions',
    icon: Command,
    shortcut: 'Ctrl/Cmd+K',
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./command-palette/CommandPalettePlugin'),
  },
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    description: 'Pin pages and track reading progress',
    icon: Bookmark,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./bookmarks/BookmarkPlugin'),
  },
  {
    id: 'split-view',
    label: 'Split View',
    description: 'Side-by-side reference PDF pane',
    icon: Columns2,
    presentation: 'drawer-right',
    defaultEnabled: true,
    load: () => import('./split-view/SplitViewPlugin'),
  },
  {
    id: 'study-timer',
    label: 'Study Timer',
    description: 'Pomodoro timer and daily review streak',
    icon: Timer,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./study-timer/StudyTimerPlugin'),
  },
  {
    id: 'read-aloud',
    label: 'Read Aloud',
    description: 'Browser text-to-speech for the current page',
    icon: Volume2,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./read-aloud/ReadAloudPlugin'),
  },
  {
    id: 'export',
    label: 'Export & Import',
    description: 'Markdown notes, Anki TSV, and JSON backup',
    icon: Download,
    presentation: 'modal',
    defaultEnabled: true,
    showInLauncher: false,
    load: () => import('./export/ExportPlugin'),
  },
];

export function getPluginManifest(id: PluginId): LexiconPluginManifest | undefined {
  return PLUGIN_MANIFESTS.find((p) => p.id === id);
}

export function loadEnabledPlugins(): Record<PluginId, boolean> {
  const defaults = {} as Record<PluginId, boolean>;
  for (const m of PLUGIN_MANIFESTS) {
    defaults[m.id] = m.defaultEnabled;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<PluginId, boolean>>;
    for (const m of PLUGIN_MANIFESTS) {
      if (typeof parsed[m.id] === 'boolean') {
        defaults[m.id] = parsed[m.id] as boolean;
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

export function saveEnabledPlugins(map: Record<PluginId, boolean>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
  emitPluginEvent('plugins-changed', { enabledMap: map });
}

export function setPluginEnabled(id: PluginId, enabled: boolean): Record<PluginId, boolean> {
  const next = { ...loadEnabledPlugins(), [id]: enabled };
  saveEnabledPlugins(next);
  return next;
}

export function loadPinnedPlugins(): PluginId[] {
  try {
    const raw = window.localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(
      PLUGIN_MANIFESTS.filter((p) => p.showInLauncher !== false).map((p) => p.id)
    );
    return parsed.filter((id): id is PluginId => typeof id === 'string' && validIds.has(id as PluginId));
  } catch {
    return [];
  }
}

export function savePinnedPlugins(ids: PluginId[]): void {
  try {
    window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export function togglePluginPinned(id: PluginId): PluginId[] {
  const current = loadPinnedPlugins();
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...current, id];
  savePinnedPlugins(next);
  return next;
}

// Tiny zero-dependency typed event bus so plugins stay completely decoupled from App.tsx
type Listener<K extends keyof PluginEventMap> = (payload: PluginEventMap[K]) => void;
const listeners = new Map<keyof PluginEventMap, Set<Listener<any>>>();

export function onPluginEvent<K extends keyof PluginEventMap>(
  event: K,
  listener: Listener<K>
): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

export function emitPluginEvent<K extends keyof PluginEventMap>(
  event: K,
  payload: PluginEventMap[K]
): void {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of set) {
    try {
      fn(payload);
    } catch {
      // isolate plugin listener failures from host
    }
  }
}
