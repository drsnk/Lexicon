import type React from 'react';
import type {
  AppTheme,
  FlashcardRecord,
  FocusPinRecord,
  HighlightRecord,
  KeyboardShortcutsConfig,
  LexiconDocument,
  NormalizedRect,
  PageCropConfig,
  PageTheme,
  ReaderMode,
  TocItem,
} from '../db/schema';

export type PluginId =
  | 'command-palette'
  | 'bookmarks'
  | 'split-view'
  | 'study-timer'
  | 'read-aloud'
  | 'focus-ruler'
  | 'citations'
  | 'formula-scratchpad'
  | 'glossary'
  | 'review-analytics'
  | 'highlight-aggregator'
  | 'card-scratchpad'
  | 'leech-manager'
  | 'reading-eta'
  | 'unit-converter'
  | 'exam-planner'
  | 'compare-notes'
  | 'custom-theme'
  | 'study-buddy'
  | 'figure-extractor'
  | 'auto-toc'
  | 'reading-heatmap'
  | 'keyboard-shortcuts'
  | 'export';

export type PluginPlacement = 'tabbar' | 'toolbar';
export type PluginPlacementMap = Record<string, PluginPlacement[]>;
export type AnyPluginId = PluginId | `custom:${string}`;

export type PluginPresentation = 'popover' | 'modal' | 'drawer-right';

/**
 * Minimal read/action surface passed to every plugin.
 * Keeps plugins decoupled from App.tsx internals so individual plugins
 * can be modified or replaced in isolation.
 */
export interface PluginHostContext {
  documents: LexiconDocument[];
  activeDoc: LexiconDocument | null;
  activeDocId: string | null;
  currentPage: number;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  flashcards: FlashcardRecord[];
  theme: AppTheme;
  pageTheme: PageTheme;
  readerMode: ReaderMode;
  pageCrop?: PageCropConfig;
  zoom?: number;
  fitToWidth?: boolean;
  leftPaneOpen: boolean;
  rightPaneOpen: boolean;

  // Host navigation & actions
  openDocument: (docId: string, page?: number) => void;
  jumpToTarget: (target: {
    docId: string;
    page: number;
    bbox?: NormalizedRect;
    flash?: boolean;
  }) => void;
  toggleLeftPane: () => void;
  toggleRightPane: () => void;
  setReaderMode: (mode: ReaderMode) => void;
  setTheme: (theme: AppTheme) => void;
  setPageTheme: (pageTheme: PageTheme) => void;
  openLibrary: () => void;
  openSearch: () => void;
  openStudyMode: () => void;
  openSettings: () => void;
  openTagManager?: () => void;
  openPlugin: (pluginId: AnyPluginId) => void;
  closePlugin: () => void;
  shortcuts?: KeyboardShortcutsConfig;
  setShortcuts?: (next: KeyboardShortcutsConfig) => void;
  setRecordingShortcut?: (recording: boolean) => void;
  updateDocumentToc?: (docId: string, toc: TocItem[]) => Promise<void>;
  /** Called after backup restore or plugin data imports so host reloads active doc state */
  refreshWorkspace: () => Promise<void>;
}

export interface PluginComponentProps {
  ctx: PluginHostContext;
  onClose: () => void;
}

export interface LexiconPluginManifest {
  id: PluginId;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  shortcut?: string;
  presentation: PluginPresentation;
  defaultEnabled: boolean;
  /** Hide from toolbar launcher/pinning when mounted directly (e.g. Export inside Settings) */
  showInLauncher?: boolean;
  /** Lazy-loaded only when the user actually opens the plugin */
  load: () => Promise<{ default: React.ComponentType<PluginComponentProps> }>;
}

export type PluginEventMap = {
  'page-changed': { docId: string; page: number; pageCount: number };
  'card-reviewed': { cardId: string; rating: number; ts: number };
  'timer-tick': { running: boolean; label: string; remainingSec: number } | null;
  'plugins-changed': { enabledMap: Record<PluginId, boolean> };
  'focus-ruler-changed': { enabled: boolean; yPct: number; heightPx: number; opacity: number; tint: 'neutral' | 'amber' | 'cobalt' };
  'custom-plugins-changed': { count: number };
  'placements-changed': { placements: PluginPlacementMap };
  'study-buddy-changed': {
    visible: boolean;
    minimized: boolean;
    corner: 'bottom-right' | 'bottom-left';
    customPos: { xPct: number; yPct: number } | null;
    character:
      | 'owl'
      | 'cat'
      | 'fox'
      | 'penguin'
      | 'bunny'
      | 'frog'
      | 'robin'
      | 'duck'
      | 'panda'
      | 'bear'
      | 'shiba'
      | 'turtle';
    petName: string;
    finish: 'porcelain' | 'sage' | 'cobalt';
    breakIntervalMin: number;
    breakDurationMin: number;
    dailyGoal: number;
    quietMode: boolean;
    syncTimer: boolean;
    idleNapEnabled: boolean;
    eyeRestEnabled: boolean;
    hydrationEnabled: boolean;
    autoTipsEnabled: boolean;
    tipIntervalMin: number;
    soundEnabled: boolean;
    ambientSound: 'off' | 'brown' | 'rain';
    ambientVolume: number;
    customReminders: string[];
  };
  'study-buddy-preview': {
    mode:
      | 'idle'
      | 'happy'
      | 'celebrate'
      | 'encourage'
      | 'thinking'
      | 'tip'
      | 'eye'
      | 'hydration'
      | 'posture'
      | 'break'
      | 'sleepy'
      | 'paused';
  };
};
