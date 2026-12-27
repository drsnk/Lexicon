import {
  AlertTriangle,
  BarChart3,
  Bird,
  BookA,
  Bookmark,
  Calculator,
  CalendarClock,
  Clock,
  Columns2,
  Columns3,
  Command,
  Download,
  Grid3x3,
  Highlighter,
  Image,
  Keyboard,
  ListTree,
  Palette,
  Quote,
  Ruler,
  Sigma,
  StickyNote,
  Timer,
  Volume2,
} from 'lucide-react';
import type {
  LexiconPluginManifest,
  PluginEventMap,
  PluginId,
  PluginPlacement,
  PluginPlacementMap,
} from './types';

const STORAGE_KEY = 'lexicon-plugins-v1';
const PINNED_STORAGE_KEY = 'lexicon-plugins-pinned-v1';
const PLACEMENT_STORAGE_KEY = 'lexicon-plugins-placement-v1';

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
    id: 'focus-ruler',
    label: 'Focus Ruler',
    description: 'Movable translucent line-guide mask for dense PDFs',
    icon: Ruler,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./focus-ruler/FocusRulerPlugin'),
  },
  {
    id: 'citations',
    label: 'Citations & BibTeX',
    description: 'Format APA, MLA, BibTeX, and cited highlights',
    icon: Quote,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./citations/CitationsPlugin'),
  },
  {
    id: 'formula-scratchpad',
    label: 'Formula Scratchpad',
    description: 'LaTeX equation drawer with live preview and snippets',
    icon: Sigma,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./formula-scratchpad/FormulaScratchpadPlugin'),
  },
  {
    id: 'glossary',
    label: 'Glossary',
    description: 'Auto-detected acronyms and definitions across PDF',
    icon: BookA,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./glossary/GlossaryPlugin'),
  },
  {
    id: 'review-analytics',
    label: 'Review Analytics',
    description: 'Streak, retention, 14-day activity, and due forecast',
    icon: BarChart3,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./review-analytics/ReviewAnalyticsPlugin'),
  },
  {
    id: 'highlight-aggregator',
    label: 'Highlights & Notes',
    description: 'Filter highlights across every PDF and export Markdown',
    icon: Highlighter,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./highlight-aggregator/HighlightAggregatorPlugin'),
  },
  {
    id: 'card-scratchpad',
    label: 'Card Scratchpad',
    description: 'Quick Q&A and Cloze capture while reading',
    icon: StickyNote,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./card-scratchpad/CardScratchpadPlugin'),
  },
  {
    id: 'leech-manager',
    label: 'Leeches & Suspended',
    description: 'Spot repeatedly missed cards, pause, or reset ease',
    icon: AlertTriangle,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./leech-manager/LeechManagerPlugin'),
  },
  {
    id: 'reading-eta',
    label: 'Reading ETA',
    description: 'Words remaining and reading finish-time estimate',
    icon: Clock,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./reading-eta/ReadingEtaPlugin'),
  },
  {
    id: 'unit-converter',
    label: 'Units & Constants',
    description: 'Offline STEM unit converter and physical constants',
    icon: Calculator,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./unit-converter/UnitConverterPlugin'),
  },
  {
    id: 'exam-planner',
    label: 'Exam Planner',
    description: 'Countdown dates and daily review quotas',
    icon: CalendarClock,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./exam-planner/ExamPlannerPlugin'),
  },
  {
    id: 'compare-notes',
    label: 'Compare Notes',
    description: 'Side-by-side highlights, cards, and shared tags',
    icon: Columns3,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./compare-notes/CompareNotesPlugin'),
  },
  {
    id: 'custom-theme',
    label: 'Typography & Accent',
    description: 'Custom accent hex, font scale, and spacing',
    icon: Palette,
    presentation: 'popover',
    defaultEnabled: true,
    load: () => import('./custom-theme/CustomThemePlugin'),
  },
  {
    id: 'study-buddy',
    label: 'Study Buddy',
    description: '12 optional 2D animal & bird companions with tips, goals, break cues, and ambient sound',
    icon: Bird,
    presentation: 'popover',
    defaultEnabled: false,
    load: () => import('./study-buddy/StudyBuddyPlugin'),
  },
  {
    id: 'figure-extractor',
    label: 'Tables & Figures',
    description: 'Collect detected tables, figures, boxes, and pinned visual crops with previews',
    icon: Image,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./figure-extractor/FigureExtractorPlugin'),
  },
  {
    id: 'auto-toc',
    label: 'Auto Table of Contents',
    description: 'Detect headings from PDF pages and merge or replace the clickable outline',
    icon: ListTree,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./auto-toc/AutoTocPlugin'),
  },
  {
    id: 'reading-heatmap',
    label: 'Reading Heat Map',
    description: 'Visual map of visited pages, highlights, flashcards, and skipped gaps',
    icon: Grid3x3,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./reading-heatmap/ReadingHeatmapPlugin'),
  },
  {
    id: 'keyboard-shortcuts',
    label: 'Keyboard Shortcuts',
    description: 'Browse, search, and remap keyboard and mouse shortcuts with cheat-sheet export',
    icon: Keyboard,
    presentation: 'modal',
    defaultEnabled: true,
    load: () => import('./keyboard-shortcuts/KeyboardShortcutsPlugin'),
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

export function loadPluginPlacements(): PluginPlacementMap {
  try {
    const raw = window.localStorage.getItem(PLACEMENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: PluginPlacementMap = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        const cleaned = val.filter((v): v is PluginPlacement => v === 'tabbar' || v === 'toolbar');
        if (cleaned.length > 0) out[id] = cleaned;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePluginPlacements(map: PluginPlacementMap): void {
  try {
    window.localStorage.setItem(PLACEMENT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
  emitPluginEvent('placements-changed', { placements: map });
}

export function togglePluginPlacement(id: string, target: PluginPlacement): PluginPlacementMap {
  const map = loadPluginPlacements();
  const cur = map[id] ?? [];
  const nextArr = cur.includes(target)
    ? cur.filter((p) => p !== target)
    : [...cur, target];
  const next: PluginPlacementMap = { ...map };
  if (nextArr.length === 0) delete next[id];
  else next[id] = nextArr;
  savePluginPlacements(next);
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
