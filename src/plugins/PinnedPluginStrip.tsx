import React from 'react';
import { PLUGIN_MANIFESTS } from './registry';
import type { CustomPluginDefinition } from './custom/storage';
import type { AnyPluginId, PluginId, PluginPlacement, PluginPlacementMap } from './types';

interface PinnedPluginStripProps {
  placement: PluginPlacement;
  placements: PluginPlacementMap;
  enabledPlugins: Record<PluginId, boolean>;
  customPlugins: CustomPluginDefinition[];
  activePluginId: AnyPluginId | null;
  onOpenPlugin: (id: AnyPluginId) => void;
  compact?: boolean;
}

/**
 * Renders only the plugins the user explicitly pinned to this bar ('tabbar' or 'toolbar').
 * Renders nothing when no plugins are pinned here so bars stay clean by default.
 */
export const PinnedPluginStrip: React.FC<PinnedPluginStripProps> = ({
  placement,
  placements,
  enabledPlugins,
  customPlugins,
  activePluginId,
  onOpenPlugin,
  compact = false,
}) => {
  const builtIns = PLUGIN_MANIFESTS.filter(
    (m) =>
      m.showInLauncher !== false &&
      enabledPlugins[m.id] !== false &&
      (placements[m.id] ?? []).includes(placement)
  );

  const customs = customPlugins.filter(
    (cp) => cp.enabled && (placements[`custom:${cp.id}`] ?? []).includes(placement)
  );

  if (builtIns.length === 0 && customs.length === 0) return null;

  const btnClass = compact
    ? 'h-7 w-7 border rounded-[2px] flex items-center justify-center shrink-0 cursor-pointer'
    : 'h-7 w-7 rounded-[2px] flex items-center justify-center shrink-0 cursor-pointer';

  return (
    <div className="flex items-center gap-1 shrink-0">
      {builtIns.map((m) => {
        const Icon = m.icon;
        const active = activePluginId === m.id;
        return (
          <button
            key={m.id}
            type="button"
            data-ui-id={`pinned-plugin-${placement}-${m.id}`}
            onClick={() => onOpenPlugin(m.id)}
            title={m.shortcut ? `${m.label} (${m.shortcut})` : m.label}
            aria-label={m.label}
            aria-pressed={active}
            className={`${btnClass} ${
              active
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : compact
                ? 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink hover:border-metro-accent'
                : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
          </button>
        );
      })}
      {customs.map((cp) => {
        const fullId: AnyPluginId = `custom:${cp.id}`;
        const active = activePluginId === fullId;
        return (
          <button
            key={fullId}
            type="button"
            data-ui-id={`pinned-plugin-${placement}-custom-${cp.id}`}
            onClick={() => onOpenPlugin(fullId)}
            title={`${cp.name} (Custom Plugin)`}
            aria-label={cp.name}
            aria-pressed={active}
            className={`${btnClass} text-[10px] font-mono font-bold ${
              active
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : compact
                ? 'bg-metro-bg text-metro-accent border-metro-border hover:border-metro-accent'
                : 'text-metro-accent hover:bg-metro-surface-alt'
            }`}
          >
            {cp.iconText}
          </button>
        );
      })}
    </div>
  );
};
