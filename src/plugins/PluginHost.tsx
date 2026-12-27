import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getPluginManifest, PLUGIN_MANIFESTS } from './registry';
import { loadCustomPlugins } from './custom/storage';
import { CustomPluginRunner } from './custom/CustomPluginRunner';
import type { AnyPluginId, PluginComponentProps, PluginHostContext, PluginId } from './types';

interface PluginHostProps {
  activePluginId: AnyPluginId | null;
  enabledPlugins: Record<PluginId, boolean>;
  ctx: PluginHostContext;
  suppressDrawerRight?: boolean;
  onClose: () => void;
}

// Cache lazy wrappers once per plugin ID so re-opening doesn't remount the Suspense boundary
const lazyCache = new Map<PluginId, React.LazyExoticComponent<React.ComponentType<PluginComponentProps>>>();

function getLazyPlugin(id: PluginId) {
  const existing = lazyCache.get(id);
  if (existing) return existing;
  const manifest = getPluginManifest(id);
  if (!manifest) return null;
  const LazyComp = React.lazy(manifest.load);
  lazyCache.set(id, LazyComp);
  return LazyComp;
}

/**
 * Thin lazy host that mounts ONLY the currently active plugin.
 * Split View uses a docked right overlay; popovers float near top-right; modals center cleanly.
 */
export const PluginHost: React.FC<PluginHostProps> = ({
  activePluginId,
  enabledPlugins,
  ctx,
  suppressDrawerRight = false,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  const customPlugin = useMemo(() => {
    if (!activePluginId || !activePluginId.startsWith('custom:')) return null;
    const rawId = activePluginId.slice('custom:'.length);
    return loadCustomPlugins().find((p) => p.id === rawId && p.enabled) ?? null;
  }, [activePluginId]);

  const manifest = useMemo(() => {
    if (!activePluginId || activePluginId.startsWith('custom:')) return null;
    if (!enabledPlugins[activePluginId as PluginId]) return null;
    return PLUGIN_MANIFESTS.find((m) => m.id === activePluginId) ?? null;
  }, [activePluginId, enabledPlugins]);

  const ActiveComponent = useMemo(() => {
    if (!manifest) return null;
    return getLazyPlugin(manifest.id);
  }, [manifest]);

  // Escape closes popovers/modals cleanly (docked split-view stays open so Escape can dismiss reader popovers)
  useEffect(() => {
    if (!manifest && !customPlugin) return;
    if (!customPlugin && manifest?.presentation === 'drawer-right' && suppressDrawerRight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [manifest, customPlugin, suppressDrawerRight, onClose]);

  // Outside click closes popover presentation only (split-view & modals handle their own chrome)
  useEffect(() => {
    const pres = customPlugin?.presentation ?? manifest?.presentation;
    if (pres !== 'popover') return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-id^="pinned-plugin-"]')) return;
      if (target?.closest('[data-ui-id="study-buddy-widget"]')) return;
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [manifest, customPlugin, onClose]);

  if (customPlugin) {
    if (customPlugin.presentation === 'popover') {
      return (
        <div
          ref={panelRef}
          data-ui-id={`plugin-host-custom-${customPlugin.id}`}
          className="fixed top-12 right-3 z-50 w-[min(360px,calc(100vw-1.5rem))] border border-metro-border bg-metro-surface rounded-[2px] shadow-xl overflow-hidden"
        >
          <CustomPluginRunner plugin={customPlugin} ctx={ctx} onClose={onClose} />
        </div>
      );
    }
    return (
      <div
        data-ui-id={`plugin-host-custom-${customPlugin.id}`}
        className="fixed inset-0 z-50 bg-black/35 flex items-start justify-center pt-14 px-3 pb-6"
        onClick={onClose}
      >
        <div
          className="w-full max-w-xl border border-metro-border bg-metro-surface rounded-[2px] shadow-2xl overflow-hidden max-h-[calc(100dvh-5rem)] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <CustomPluginRunner plugin={customPlugin} ctx={ctx} onClose={onClose} />
        </div>
      </div>
    );
  }

  if (!manifest || !ActiveComponent) return null;

  const fallback = (
    <div className="p-6 flex items-center justify-center text-metro-muted">
      <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
    </div>
  );

  if (manifest.presentation === 'drawer-right') {
    if (suppressDrawerRight) return null;
    return (
      <div
        data-ui-id={`plugin-host-${manifest.id}`}
        className="fixed top-10 bottom-0 right-0 z-40 w-[min(46vw,640px)] min-w-[300px] border-l border-metro-border bg-metro-bg shadow-2xl flex flex-col"
      >
        <Suspense fallback={fallback}>
          <ActiveComponent ctx={ctx} onClose={onClose} />
        </Suspense>
      </div>
    );
  }

  if (manifest.presentation === 'popover') {
    return (
      <div
        ref={panelRef}
        data-ui-id={`plugin-host-${manifest.id}`}
        className="fixed top-12 right-3 z-[70] w-[min(340px,calc(100vw-1.5rem))] border border-metro-border bg-metro-surface rounded-[2px] shadow-xl overflow-hidden max-h-[calc(100dvh-4rem)] overflow-y-auto"
      >
        <Suspense fallback={fallback}>
          <ActiveComponent ctx={ctx} onClose={onClose} />
        </Suspense>
      </div>
    );
  }

  // Modal presentation
  return (
    <div
      data-ui-id={`plugin-host-${manifest.id}`}
      className="fixed inset-0 z-50 bg-black/35 flex items-start justify-center pt-14 px-3 pb-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-metro-border bg-metro-surface rounded-[2px] shadow-2xl overflow-hidden max-h-[calc(100dvh-5rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <Suspense fallback={fallback}>
          <ActiveComponent ctx={ctx} onClose={onClose} />
        </Suspense>
      </div>
    </div>
  );
};

interface PluginLauncherProps {
  enabledPlugins: Record<PluginId, boolean>;
  activePluginId: PluginId | null;
  onSelectPlugin: (id: PluginId) => void;
  onClose: () => void;
}

/** Tiny flat dropdown listing enabled plugins */
export const PluginLauncherMenu: React.FC<PluginLauncherProps> = ({
  enabledPlugins,
  activePluginId,
  onSelectPlugin,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [mountedAt] = useState(() => Date.now());

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (Date.now() - mountedAt < 60) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-id="plugin-launcher-trigger"]')) return;
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [mountedAt, onClose]);

  const items = PLUGIN_MANIFESTS.filter(
    (p) => p.showInLauncher !== false && enabledPlugins[p.id]
  );

  return (
    <div
      ref={ref}
      role="menu"
      data-ui-id="plugin-launcher-menu"
      className="fixed top-11 right-2 z-50 w-56 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border border-metro-border bg-metro-surface rounded-[2px] shadow-xl py-1"
    >
      {items.length === 0 ? (
        <div className="px-3 py-3 text-[11px] text-metro-muted text-center">
          No tools enabled
        </div>
      ) : (
        items.map((plugin) => {
          const Icon = plugin.icon;
          const isActive = activePluginId === plugin.id;
          return (
            <button
              key={plugin.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onSelectPlugin(plugin.id);
                onClose();
              }}
              className={`w-full h-8 px-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer ${
                isActive
                  ? 'bg-metro-accent-soft text-metro-accent font-semibold'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon className="w-3.5 h-3.5 shrink-0 text-metro-accent" />
                <span className="truncate">{plugin.label}</span>
              </span>
              {plugin.shortcut && (
                <kbd className="text-[10px] font-mono text-metro-muted shrink-0">
                  {plugin.shortcut.replace('Ctrl/Cmd+', '⌘/⌃')}
                </kbd>
              )}
            </button>
          );
        })
      )}
    </div>
  );
};
