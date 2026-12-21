import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Sun,
  Moon,
  BookOpen,
  Cpu,
  HelpCircle,
  Sparkles,
  PenTool,
  TextSelect,
  Keyboard,
  RotateCcw,
  SlidersHorizontal,
  Palette,
  FileText,
  AlertTriangle,
  Blocks,
  Download,
  PanelTop,
  Layers2,
  Tag,
  Code2,
  Wrench,
  Pencil,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  DEFAULT_SHORTCUTS,
  type AppTheme,
  type KeyboardShortcutsConfig,
  type PageTheme,
  type ShortcutActionId,
  type StylusDefaultMode,
  type ToolbarPosition,
} from '../db/schema';
import { PWAInstallButton } from './PWAInstallButton';
import {
  MOUSE_SHORTCUT_META,
  SHORTCUT_ACTION_META,
  eventToShortcutString,
  formatShortcutBinding,
  type ShortcutGroup,
  type ShortcutTier,
} from '../utils/shortcuts';
import { PLUGIN_MANIFESTS } from '../plugins/registry';
import type { CustomPluginDefinition } from '../plugins/custom/storage';
import type {
  PluginHostContext,
  PluginId,
  PluginPlacement,
  PluginPlacementMap,
} from '../plugins/types';

const LazyExportPlugin = React.lazy(() => import('../plugins/export/ExportPlugin'));

interface SettingsModalProps {
  open: boolean;
  theme: AppTheme;
  pageTheme: PageTheme;
  stylusDefaultMode: StylusDefaultMode;
  toolbarPosition?: ToolbarPosition;
  shortcuts: KeyboardShortcutsConfig;
  aiEnabled: boolean;
  aiEngineLabel: string;
  importedModelCount: number;
  onClose: () => void;
  onChangeTheme: (theme: AppTheme) => void;
  onChangePageTheme: (pageTheme: PageTheme) => void;
  onChangeStylusDefaultMode: (mode: StylusDefaultMode) => void;
  onChangeToolbarPosition?: (position: ToolbarPosition) => void;
  onChangeShortcuts: (next: KeyboardShortcutsConfig) => void;
  onRecordingShortcutChange?: (recording: boolean) => void;
  onToggleAiEnabled: (enabled: boolean) => void;
  onOpenAiImport: (tab: 'local' | 'guide') => void;
  onResetDemoCorpus: () => void;
  enabledPlugins?: Record<PluginId, boolean>;
  onTogglePlugin?: (id: PluginId, enabled: boolean) => void;
  placements?: PluginPlacementMap;
  onTogglePluginPlacement?: (id: string, target: PluginPlacement) => void;
  customPlugins?: CustomPluginDefinition[];
  onOpenAddCustomPlugin?: () => void;
  onEditCustomPlugin?: (plugin: CustomPluginDefinition) => void;
  onToggleCustomPlugin?: (id: string, enabled: boolean) => void;
  onDeleteCustomPlugin?: (id: string) => void;
  pluginContext?: PluginHostContext;
  tagCount?: number;
  onOpenTagManager?: () => void;
}

const APP_THEMES: Array<{
  id: AppTheme;
  label: string;
  icon: React.FC<{ className?: string }>;
  swatches: [string, string, string];
}> = [
  {
    id: 'high-contrast-light',
    label: 'Light',
    icon: Sun,
    swatches: ['#FFFFFF', '#0A0C10', '#0047CC'],
  },
  {
    id: 'warm-paper',
    label: 'Warm',
    icon: BookOpen,
    swatches: ['#F6F1E5', '#1B1713', '#9A3412'],
  },
  {
    id: 'true-black-oled',
    label: 'OLED Dark',
    icon: Moon,
    swatches: ['#000000', '#F8FAFC', '#38BDF8'],
  },
];

const PAGE_THEMES_LIGHT: Array<{
  id: PageTheme;
  label: string;
  bg: string;
  ink: string;
  border: string;
}> = [
  { id: 'crisp-white', label: 'White', bg: '#FFFFFF', ink: '#111827', border: '#CBD5E1' },
  { id: 'soft-ivory', label: 'Ivory', bg: '#F6F0E0', ink: '#221F1A', border: '#D7CEB6' },
  { id: 'warm-sepia', label: 'Sepia', bg: '#E8DAB9', ink: '#2D2115', border: '#C9B58C' },
  { id: 'sage-calm', label: 'Sage', bg: '#D8E2D5', ink: '#1A2419', border: '#B2C3AD' },
];

const PAGE_THEMES_DARK: Array<{
  id: PageTheme;
  label: string;
  bg: string;
  ink: string;
  border: string;
}> = [
  { id: 'dim-slate', label: 'Slate', bg: '#232425', ink: '#C3CAD4', border: '#454C57' },
  { id: 'warm-night', label: 'Warm Dark', bg: '#211E19', ink: '#CEB89B', border: '#4C4134' },
  { id: 'oled-night', label: 'OLED', bg: '#090909', ink: '#DCDFE4', border: '#2E343F' },
];

const SHORTCUT_GROUPS_BY_TIER: Record<ShortcutTier, ShortcutGroup[]> = {
  basics: ['Navigation', 'Panels', 'Review'],
  advanced: ['Study & Quick Actions', 'Reader Tools'],
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  theme,
  pageTheme,
  stylusDefaultMode,
  toolbarPosition = 'fixed',
  shortcuts,
  aiEnabled,
  aiEngineLabel,
  importedModelCount,
  onClose,
  onChangeTheme,
  onChangePageTheme,
  onChangeStylusDefaultMode,
  onChangeToolbarPosition,
  onChangeShortcuts,
  onRecordingShortcutChange,
  onToggleAiEnabled,
  onOpenAiImport,
  onResetDemoCorpus,
  enabledPlugins,
  onTogglePlugin,
  placements = {},
  onTogglePluginPlacement,
  customPlugins = [],
  onOpenAddCustomPlugin,
  onEditCustomPlugin,
  onToggleCustomPlugin,
  onDeleteCustomPlugin,
  pluginContext,
  tagCount = 0,
  onOpenTagManager,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'shortcuts' | 'plugins'>('general');
  const [shortcutTier, setShortcutTier] = useState<ShortcutTier>('basics');
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);

  useEffect(() => {
    onRecordingShortcutChange?.(recordingId !== null);
    return () => {
      onRecordingShortcutChange?.(false);
    };
  }, [recordingId, onRecordingShortcutChange]);

  useEffect(() => {
    if (!open && recordingId !== null) {
      setRecordingId(null);
    }
  }, [open, recordingId]);

  useEffect(() => {
    if (!recordingId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        onChangeShortcuts({ ...shortcuts, [recordingId]: '' });
        setRecordingId(null);
        return;
      }
      const serialized = eventToShortcutString(e);
      if (!serialized) return;
      onChangeShortcuts({ ...shortcuts, [recordingId]: serialized });
      setRecordingId(null);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingId, shortcuts, onChangeShortcuts]);

  const conflictBindings = useMemo(() => {
    const counts = new Map<string, number>();
    for (const val of Object.values(shortcuts)) {
      const k = val.trim().toLowerCase();
      if (!k) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const dupes = new Set<string>();
    for (const [k, c] of counts.entries()) {
      if (c > 1) dupes.add(k);
    }
    return dupes;
  }, [shortcuts]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => {
        setRecordingId(null);
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Appearance and Preferences"
    >
      <div
        className="w-full max-w-md bg-metro-bg border border-metro-border rounded-[2px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-10 px-3.5 bg-metro-surface border-b border-metro-border flex items-center justify-between">
          <SlidersHorizontal className="w-4 h-4 text-metro-accent" />
          <button
            type="button"
            onClick={() => {
              setRecordingId(null);
              onClose();
            }}
            title="Close Settings"
            aria-label="Close Settings"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Icon-First General | Shortcuts | Plugins Tabs */}
        <div
          role="tablist"
          className="h-9 grid grid-cols-3 border-b border-metro-border bg-metro-surface-alt text-xs font-semibold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            title="General"
            aria-label="General settings"
            onClick={() => {
              setRecordingId(null);
              setActiveTab('general');
            }}
            className={`flex items-center justify-center cursor-pointer border-r border-metro-border ${
              activeTab === 'general'
                ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shortcuts'}
            title="Shortcuts"
            aria-label="Keyboard shortcuts"
            onClick={() => setActiveTab('shortcuts')}
            className={`flex items-center justify-center cursor-pointer border-r border-metro-border ${
              activeTab === 'shortcuts'
                ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Keyboard className="w-4 h-4" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plugins'}
            title="Plugins"
            aria-label="Plugins"
            onClick={() => {
              setRecordingId(null);
              setActiveTab('plugins');
            }}
            className={`flex items-center justify-center cursor-pointer ${
              activeTab === 'plugins'
                ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Blocks className="w-4 h-4" />
          </button>
        </div>

        {activeTab === 'plugins' ? (
          <div className="p-3.5 space-y-3 max-h-[76dvh] overflow-y-auto">
            {/* Header row with Custom Plugin trigger */}
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-metro-border">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-metro-muted">
                <span>Pin:</span>
                <span className="inline-flex items-center gap-1 text-metro-ink">
                  <PanelTop className="w-3 h-3" /> Tab
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-metro-ink">
                  <Wrench className="w-3 h-3" /> Tool
                </span>
              </div>
              {onOpenAddCustomPlugin && (
                <button
                  type="button"
                  data-ui-id="btn-add-custom-plugin"
                  onClick={() => {
                    onClose();
                    onOpenAddCustomPlugin();
                  }}
                  className="h-7 px-2.5 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold rounded-[2px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Plugin</span>
                </button>
              )}
            </div>

            {/* Built-in plugins */}
            <div className="space-y-1.5">
              {PLUGIN_MANIFESTS.filter((p) => p.showInLauncher !== false).map((plugin) => {
                const Icon = plugin.icon;
                const isOn = enabledPlugins
                  ? enabledPlugins[plugin.id] !== false
                  : plugin.defaultEnabled;
                const pluginPlacements = placements[plugin.id] ?? [];
                const pinnedTab = pluginPlacements.includes('tabbar');
                const pinnedTool = pluginPlacements.includes('toolbar');
                return (
                  <div
                    key={plugin.id}
                    className="px-2.5 py-2 border border-metro-border bg-metro-surface rounded-[2px] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-metro-ink truncate">
                              {plugin.label}
                            </span>
                            {plugin.shortcut && (
                              <kbd className="text-[9px] font-mono text-metro-muted border border-metro-border px-1 rounded-[1px] shrink-0">
                                {plugin.shortcut}
                              </kbd>
                            )}
                          </div>
                          <p className="text-[10.5px] text-metro-muted truncate">
                            {plugin.description}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-pressed={isOn}
                        disabled={!onTogglePlugin}
                        onClick={() => onTogglePlugin?.(plugin.id, !isOn)}
                        className={`h-6 px-2 border text-[10px] font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer disabled:opacity-40 ${
                          isOn
                            ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                            : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                        }`}
                      >
                        {isOn ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    {isOn && (
                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-metro-border/60">
                        <div className="flex items-center gap-1">
                          {onTogglePluginPlacement && (
                            <>
                              <button
                                type="button"
                                data-ui-id={`pin-tabbar-${plugin.id}`}
                                aria-pressed={pinnedTab}
                                title="Pin to tab bar"
                                onClick={() => onTogglePluginPlacement(plugin.id, 'tabbar')}
                                className={`h-5 px-1.5 border text-[10px] font-mono rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                                  pinnedTab
                                    ? 'bg-metro-accent-soft border-metro-accent text-metro-accent font-semibold'
                                    : 'bg-metro-bg border-metro-border text-metro-muted hover:text-metro-ink'
                                }`}
                              >
                                <PanelTop className="w-2.5 h-2.5" />
                                <span>Tab</span>
                              </button>
                              <button
                                type="button"
                                data-ui-id={`pin-toolbar-${plugin.id}`}
                                aria-pressed={pinnedTool}
                                title="Pin to reader toolbar"
                                onClick={() => onTogglePluginPlacement(plugin.id, 'toolbar')}
                                className={`h-5 px-1.5 border text-[10px] font-mono rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                                  pinnedTool
                                    ? 'bg-metro-accent-soft border-metro-accent text-metro-accent font-semibold'
                                    : 'bg-metro-bg border-metro-border text-metro-muted hover:text-metro-ink'
                                }`}
                              >
                                <Wrench className="w-2.5 h-2.5" />
                                <span>Tool</span>
                              </button>
                            </>
                          )}
                        </div>
                        {pluginContext && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              pluginContext.openPlugin(plugin.id);
                            }}
                            className="h-5 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent hover:text-metro-accent text-[10px] font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Custom user plugins */}
            <div className="pt-2 border-t border-metro-border space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-metro-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-metro-accent" />
                  <span>Custom Plugins ({customPlugins.length})</span>
                </span>
              </div>

              {customPlugins.length === 0 ? (
                <div className="px-3 py-2.5 border border-dashed border-metro-border bg-metro-surface/50 rounded-[2px] text-[11px] text-metro-muted flex items-center justify-between gap-2">
                  <span>Add HTML/CSS/JS plugins or import JSON.</span>
                  {onOpenAddCustomPlugin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAddCustomPlugin();
                      }}
                      className="text-[10.5px] font-semibold text-metro-accent hover:underline cursor-pointer shrink-0"
                    >
                      Guide & Add
                    </button>
                  )}
                </div>
              ) : (
                customPlugins.map((cp) => {
                  const fullId = `custom:${cp.id}` as const;
                  const cpPlacements = placements[fullId] ?? [];
                  const pinnedTab = cpPlacements.includes('tabbar');
                  const pinnedTool = cpPlacements.includes('toolbar');
                  return (
                    <div
                      key={cp.id}
                      className="px-2.5 py-2 border border-metro-border bg-metro-surface rounded-[2px] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 border border-metro-border bg-metro-bg text-metro-accent text-[10px] font-mono font-bold rounded-[2px] flex items-center justify-center shrink-0">
                            {cp.iconText}
                          </span>
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-metro-ink truncate block">
                              {cp.name}
                            </span>
                            <p className="text-[10.5px] text-metro-muted truncate">
                              {cp.description}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-pressed={cp.enabled}
                          disabled={!onToggleCustomPlugin}
                          onClick={() => onToggleCustomPlugin?.(cp.id, !cp.enabled)}
                          className={`h-6 px-2 border text-[10px] font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer disabled:opacity-40 ${
                            cp.enabled
                              ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                              : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                          }`}
                        >
                          {cp.enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-metro-border/60">
                        <div className="flex items-center gap-1">
                          {cp.enabled && onTogglePluginPlacement && (
                            <>
                              <button
                                type="button"
                                aria-pressed={pinnedTab}
                                title="Pin to tab bar"
                                onClick={() => onTogglePluginPlacement(fullId, 'tabbar')}
                                className={`h-5 px-1.5 border text-[10px] font-mono rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                                  pinnedTab
                                    ? 'bg-metro-accent-soft border-metro-accent text-metro-accent font-semibold'
                                    : 'bg-metro-bg border-metro-border text-metro-muted hover:text-metro-ink'
                                }`}
                              >
                                <PanelTop className="w-2.5 h-2.5" />
                                <span>Tab</span>
                              </button>
                              <button
                                type="button"
                                aria-pressed={pinnedTool}
                                title="Pin to reader toolbar"
                                onClick={() => onTogglePluginPlacement(fullId, 'toolbar')}
                                className={`h-5 px-1.5 border text-[10px] font-mono rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                                  pinnedTool
                                    ? 'bg-metro-accent-soft border-metro-accent text-metro-accent font-semibold'
                                    : 'bg-metro-bg border-metro-border text-metro-muted hover:text-metro-ink'
                                }`}
                              >
                                <Wrench className="w-2.5 h-2.5" />
                                <span>Tool</span>
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {cp.enabled && pluginContext && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                pluginContext.openPlugin(fullId);
                              }}
                              className="h-5 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent hover:text-metro-accent text-[10px] font-mono font-semibold rounded-[2px] cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          {onEditCustomPlugin && (
                            <button
                              type="button"
                              title="Edit plugin"
                              aria-label={`Edit ${cp.name}`}
                              onClick={() => {
                                onClose();
                                onEditCustomPlugin(cp);
                              }}
                              className="h-5 w-5 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {onDeleteCustomPlugin && (
                            <button
                              type="button"
                              title="Delete plugin"
                              aria-label={`Delete ${cp.name}`}
                              onClick={() => onDeleteCustomPlugin(cp.id)}
                              className="h-5 w-5 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-danger hover:border-metro-danger rounded-[2px] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : activeTab === 'general' ? (
          <div className="p-4 space-y-4 max-h-[76dvh] overflow-y-auto">
            {/* Default Stylus Tool Preference */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                <PenTool className="w-3.5 h-3.5 text-metro-muted" />
                <span>Stylus</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-ui-id="stylus-default-select"
                  onClick={() => onChangeStylusDefaultMode('select')}
                  aria-pressed={stylusDefaultMode === 'select'}
                  title="Default stylus to Selection"
                  className={`h-10 px-3 border rounded-[2px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer ${
                    stylusDefaultMode === 'select'
                      ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                      : 'border-metro-border bg-metro-surface text-metro-muted hover:bg-metro-surface-alt hover:text-metro-ink'
                  }`}
                >
                  <TextSelect className="w-4 h-4 text-metro-accent shrink-0" />
                  <span>Select</span>
                </button>
                <button
                  type="button"
                  data-ui-id="stylus-default-annotate"
                  onClick={() => onChangeStylusDefaultMode('annotate')}
                  aria-pressed={stylusDefaultMode === 'annotate'}
                  title="Default stylus to Annotate"
                  className={`h-10 px-3 border rounded-[2px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer ${
                    stylusDefaultMode === 'annotate'
                      ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                      : 'border-metro-border bg-metro-surface text-metro-muted hover:bg-metro-surface-alt hover:text-metro-ink'
                  }`}
                >
                  <PenTool className="w-4 h-4 text-metro-accent shrink-0" />
                  <span>Annotate</span>
                </button>
              </div>
            </div>

            {/* Reader Toolbar Position (Fixed Top vs Floating Bottom) */}
            {onChangeToolbarPosition && (
              <div className="border-t border-metro-border pt-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                  <PanelTop className="w-3.5 h-3.5 text-metro-muted" />
                  <span>Reader Toolbar</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-ui-id="toolbar-position-fixed"
                    onClick={() => onChangeToolbarPosition('fixed')}
                    aria-pressed={toolbarPosition === 'fixed'}
                    title="Dock reader toolbar at top"
                    className={`h-10 px-3 border rounded-[2px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer ${
                      toolbarPosition === 'fixed'
                        ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                        : 'border-metro-border bg-metro-surface text-metro-muted hover:bg-metro-surface-alt hover:text-metro-ink'
                    }`}
                  >
                    <PanelTop className="w-4 h-4 text-metro-accent shrink-0" />
                    <span>Fixed</span>
                  </button>
                  <button
                    type="button"
                    data-ui-id="toolbar-position-floating"
                    onClick={() => onChangeToolbarPosition('floating')}
                    aria-pressed={toolbarPosition === 'floating'}
                    title="Float reader toolbar over bottom of PDF"
                    className={`h-10 px-3 border rounded-[2px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer ${
                      toolbarPosition === 'floating'
                        ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                        : 'border-metro-border bg-metro-surface text-metro-muted hover:bg-metro-surface-alt hover:text-metro-ink'
                    }`}
                  >
                    <Layers2 className="w-4 h-4 text-metro-accent shrink-0" />
                    <span>Floating</span>
                  </button>
                </div>
              </div>
            )}

            {/* Master AI Features Toggle */}
            <div className="border-t border-metro-border pt-3 space-y-2">
              <div className="flex items-center justify-between gap-3 border border-metro-border bg-metro-surface px-3 py-2.5 rounded-[2px]">
                <div className="flex items-center gap-2 text-xs font-semibold text-metro-ink">
                  <Sparkles className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                  <span>AI</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiEnabled}
                  aria-label="Toggle AI features"
                  data-ui-id="toggle-ai-enabled"
                  onClick={() => onToggleAiEnabled(!aiEnabled)}
                  className={`h-7 px-3 border text-xs font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer ${
                    aiEnabled
                      ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                      : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                  }`}
                >
                  {aiEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {aiEnabled && (
                <div className="border border-metro-border bg-metro-surface px-3 py-2.5 rounded-[2px] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                    <span className="text-xs font-medium text-metro-ink truncate">
                      {aiEngineLabel}
                    </span>
                    {importedModelCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-metro-muted shrink-0">
                        {importedModelCount}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Import / Manage AI"
                      aria-label="Import or Manage AI"
                      onClick={() => {
                        onClose();
                        onOpenAiImport('local');
                      }}
                      className="h-7 w-7 bg-metro-accent text-metro-accent-ink flex items-center justify-center rounded-[2px] cursor-pointer"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="HF Model Guide"
                      aria-label="Hugging Face Model Guide"
                      onClick={() => {
                        onClose();
                        onOpenAiImport('guide');
                      }}
                      className="h-7 w-7 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt flex items-center justify-center rounded-[2px] cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-metro-border pt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                <Palette className="w-3.5 h-3.5 text-metro-muted" />
                <span>Theme</span>
              </div>

              {/* Compact App theme strip */}
              <div className="flex items-center gap-2">
                <span className="w-9 text-[10.5px] font-medium text-metro-muted shrink-0">App</span>
                <div className="flex-1 grid grid-cols-3 gap-1">
                  {APP_THEMES.map((t) => {
                    const Icon = t.icon;
                    const active = theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-ui-id={`app-theme-${t.id}`}
                        onClick={() => onChangeTheme(t.id)}
                        aria-pressed={active}
                        title={`App theme: ${t.label}`}
                        className={`h-8 px-1.5 border rounded-[2px] flex items-center justify-center gap-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                            : 'border-metro-border bg-metro-surface text-metro-muted hover:bg-metro-surface-alt hover:text-metro-ink'
                        }`}
                      >
                        <Icon className="w-3 h-3 text-metro-accent shrink-0" />
                        <span>{t.id === 'true-black-oled' ? 'OLED' : t.label}</span>
                        <span
                          className="w-2 h-2 rounded-full border border-metro-border/70 shrink-0"
                          style={{ backgroundColor: t.swatches[0] }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single-row Page paper strip */}
              <div className="flex items-center gap-2">
                <span className="w-9 text-[10.5px] font-medium text-metro-muted shrink-0 inline-flex items-center gap-1">
                  <FileText className="w-3 h-3" />
                  <span>Pg</span>
                </span>
                <div className="flex-1 grid grid-cols-7 gap-1">
                  {[...PAGE_THEMES_LIGHT, ...PAGE_THEMES_DARK].map((pt) => {
                    const active = pageTheme === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        data-ui-id={`page-theme-${pt.id}`}
                        onClick={() => onChangePageTheme(pt.id)}
                        aria-pressed={active}
                        title={`Page: ${pt.label}`}
                        aria-label={`Page theme: ${pt.label}`}
                        style={{
                          backgroundColor: pt.bg,
                          color: pt.ink,
                          borderColor: active ? undefined : pt.border,
                        }}
                        className={`h-8 border rounded-[2px] flex items-center justify-center font-serif text-[11px] font-bold cursor-pointer ${
                          active
                            ? 'border-metro-accent ring-1 ring-metro-accent'
                            : 'hover:opacity-90'
                        }`}
                      >
                        Aa
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {onOpenTagManager && (
              <div className="border-t border-metro-border pt-3">
                <button
                  type="button"
                  data-ui-id="btn-open-tag-manager"
                  onClick={() => {
                    onClose();
                    onOpenTagManager();
                  }}
                  className="w-full h-9 px-3 border border-metro-border bg-metro-surface hover:border-metro-accent text-metro-ink rounded-[2px] flex items-center justify-between text-xs font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Tag className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                    <span>Manage Tags</span>
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                    {tagCount}
                  </span>
                </button>
              </div>
            )}

            {pluginContext && (
              <div className="border-t border-metro-border pt-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                  <Download className="w-3.5 h-3.5 text-metro-muted" />
                  <span>Export & Import</span>
                </div>
                <React.Suspense fallback={null}>
                  <LazyExportPlugin ctx={pluginContext} onClose={onClose} embedded />
                </React.Suspense>
              </div>
            )}

            <div className="border-t border-metro-border pt-3 space-y-2.5">
              <PWAInstallButton />
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoCorpus();
                    onClose();
                  }}
                  title="Restore built-in sample PDFs"
                  aria-label="Restore built-in sample PDFs"
                  className="h-8 px-3 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-xs font-medium rounded-[2px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Samples</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3.5 max-h-[76dvh] overflow-y-auto">
            {/* Basics | Advanced Tier Toggle + Reset */}
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Shortcut tier"
                className="flex-1 grid grid-cols-2 border border-metro-border bg-metro-surface rounded-[2px] overflow-hidden"
              >
                {(['basics', 'advanced'] as const).map((tier, idx) => {
                  const active = shortcutTier === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-ui-id={`shortcuts-tier-${tier}`}
                      onClick={() => {
                        setRecordingId(null);
                        setShortcutTier(tier);
                      }}
                      className={`h-7 text-xs font-semibold capitalize cursor-pointer ${
                        idx > 0 ? 'border-l border-metro-border' : ''
                      } ${
                        active
                          ? 'bg-metro-accent text-metro-accent-ink'
                          : 'text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {tier}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setRecordingId(null);
                  onChangeShortcuts({ ...DEFAULT_SHORTCUTS });
                }}
                title="Reset shortcuts to defaults"
                aria-label="Reset shortcuts to defaults"
                className="h-7 w-7 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt text-metro-ink rounded-[2px] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[10.5px] font-mono text-metro-muted">
              <span>Click any key to rebind</span>
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 border border-metro-border bg-metro-surface rounded-[2px] text-metro-ink">
                  Esc
                </kbd>
                cancel
                <kbd className="px-1 py-0.5 border border-metro-border bg-metro-surface rounded-[2px] text-metro-ink ml-1">
                  ⌫
                </kbd>
                clear
              </span>
            </div>

            {conflictBindings.size > 0 && (
              <div className="px-2.5 py-1.5 border border-amber-500/70 bg-amber-500/10 text-[11px] text-metro-ink rounded-[2px] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Duplicate key binding</span>
              </div>
            )}

            {/* Keyboard Shortcuts for active tier */}
            {SHORTCUT_GROUPS_BY_TIER[shortcutTier].map((group) => {
              const items = SHORTCUT_ACTION_META.filter(
                (a) => a.tier === shortcutTier && a.group === group
              );
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-metro-muted uppercase tracking-wide">
                    {group}
                  </div>
                  <div className="border border-metro-border rounded-[2px] divide-y divide-metro-border bg-metro-surface">
                    {items.map((item) => {
                      const binding = shortcuts[item.id] ?? '';
                      const isRecording = recordingId === item.id;
                      const isConflict =
                        binding.trim().length > 0 &&
                        conflictBindings.has(binding.trim().toLowerCase());
                      return (
                        <div
                          key={item.id}
                          className="px-3 py-1.5 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs text-metro-ink truncate">{item.label}</span>
                          <button
                            type="button"
                            data-ui-id={`shortcut-${item.id}`}
                            onClick={() => setRecordingId(isRecording ? null : item.id)}
                            aria-label={`Rebind ${item.label}. Current shortcut: ${formatShortcutBinding(binding)}`}
                            className={`h-6 min-w-[78px] px-2 border text-[11px] font-mono font-semibold rounded-[2px] shrink-0 cursor-pointer transition-colors ${
                              isRecording
                                ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                                : isConflict
                                ? 'border-amber-500 bg-amber-500/15 text-metro-ink'
                                : binding
                                ? 'border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent'
                                : 'border-dashed border-metro-border bg-metro-bg text-metro-muted hover:border-metro-accent'
                            }`}
                          >
                            {isRecording ? 'Press key…' : formatShortcutBinding(binding)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Mouse & Trackpad Shortcuts for active tier */}
            <div className="space-y-1.5 pt-2 border-t border-metro-border">
              <div className="text-[11px] font-semibold text-metro-muted uppercase tracking-wide">
                Mouse & Trackpad
              </div>
              <div className="border border-metro-border rounded-[2px] divide-y divide-metro-border bg-metro-surface">
                {MOUSE_SHORTCUT_META.filter((m) => m.tier === shortcutTier).map((m) => (
                  <div
                    key={m.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs text-metro-ink truncate">{m.action}</span>
                    <span className="text-[10px] font-mono text-metro-muted border border-metro-border bg-metro-bg px-1.5 py-0.5 rounded-[2px] whitespace-nowrap shrink-0">
                      {m.gesture}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
