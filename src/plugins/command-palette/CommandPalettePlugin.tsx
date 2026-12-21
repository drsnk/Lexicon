import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Command,
  FileText,
  GraduationCap,
  Layers,
  Library,
  ListTree,
  Moon,
  Search,
  Settings,
  Sun,
  BookOpen,
  BookOpenText,
  ScrollText,
  ArrowRight,
  Code2,
  Tag,
  X,
} from 'lucide-react';
import { getStudyPageInfo } from '../../db/schema';
import { loadEnabledPlugins, PLUGIN_MANIFESTS } from '../registry';
import { loadCustomPlugins } from '../custom/storage';
import type { PluginComponentProps } from '../types';

interface PaletteItem {
  id: string;
  label: string;
  meta?: string;
  group: string;
  icon: React.FC<{ className?: string }>;
  run: () => void;
}

const CommandPalettePlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const enabled = useMemo(() => loadEnabledPlugins(), []);

  const baseItems = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];

    // Core actions
    out.push(
      {
        id: 'act-search',
        label: 'Search Documents',
        meta: 'Ctrl+F',
        group: 'Actions',
        icon: Search,
        run: () => {
          onClose();
          ctx.openSearch();
        },
      },
      {
        id: 'act-study',
        label: 'Open Study Mode',
        group: 'Actions',
        icon: GraduationCap,
        run: () => {
          onClose();
          ctx.openStudyMode();
        },
      },
      {
        id: 'act-library',
        label: 'Open PDF Library',
        group: 'Actions',
        icon: Library,
        run: () => {
          onClose();
          ctx.openLibrary();
        },
      },
      {
        id: 'act-left',
        label: ctx.leftPaneOpen ? 'Hide Flashcards Panel' : 'Show Flashcards Panel',
        group: 'Actions',
        icon: Layers,
        run: () => {
          ctx.toggleLeftPane();
          onClose();
        },
      },
      {
        id: 'act-right',
        label: ctx.rightPaneOpen ? 'Hide Study Drawer' : 'Show Study Drawer',
        group: 'Actions',
        icon: BookOpenText,
        run: () => {
          ctx.toggleRightPane();
          onClose();
        },
      },
      {
        id: 'act-flow',
        label:
          ctx.readerMode === 'continuous'
            ? 'Switch to Single Page Mode'
            : 'Switch to Continuous Scroll',
        group: 'Actions',
        icon: ScrollText,
        run: () => {
          ctx.setReaderMode(ctx.readerMode === 'continuous' ? 'single' : 'continuous');
          onClose();
        },
      },
      {
        id: 'act-tags',
        label: 'Manage Tags',
        group: 'Actions',
        icon: Tag,
        run: () => {
          onClose();
          ctx.openTagManager?.();
        },
      },
      {
        id: 'act-settings',
        label: 'Open Workspace Settings',
        group: 'Actions',
        icon: Settings,
        run: () => {
          onClose();
          ctx.openSettings();
        },
      }
    );

    // Theme quick toggles
    out.push(
      {
        id: 'theme-light',
        label: 'App Theme: Light',
        group: 'Themes',
        icon: Sun,
        run: () => {
          ctx.setTheme('high-contrast-light');
          onClose();
        },
      },
      {
        id: 'theme-warm',
        label: 'App Theme: Warm Paper',
        group: 'Themes',
        icon: BookOpen,
        run: () => {
          ctx.setTheme('warm-paper');
          onClose();
        },
      },
      {
        id: 'theme-oled',
        label: 'App Theme: OLED Dark',
        group: 'Themes',
        icon: Moon,
        run: () => {
          ctx.setTheme('true-black-oled');
          onClose();
        },
      }
    );

    // Other enabled plugins
    for (const p of PLUGIN_MANIFESTS) {
      if (p.id === 'command-palette' || !enabled[p.id]) continue;
      out.push({
        id: `plugin-${p.id}`,
        label: p.label,
        meta: p.shortcut,
        group: 'Tools',
        icon: p.icon,
        run: () => ctx.openPlugin(p.id),
      });
    }

    // Enabled custom plugins
    for (const cp of loadCustomPlugins()) {
      if (!cp.enabled) continue;
      out.push({
        id: `custom-${cp.id}`,
        label: cp.name,
        meta: 'Custom',
        group: 'Tools',
        icon: Code2,
        run: () => ctx.openPlugin(`custom:${cp.id}`),
      });
    }

    // Documents
    for (const d of ctx.documents) {
      out.push({
        id: `doc-${d.id}`,
        label: d.title,
        meta: `${d.pageCount}p`,
        group: 'Documents',
        icon: FileText,
        run: () => {
          ctx.openDocument(d.id);
          onClose();
        },
      });
    }

    // Active document chapters / TOC
    if (ctx.activeDoc) {
      for (const item of ctx.activeDoc.toc.slice(0, 60)) {
        const pLabel = getStudyPageInfo(ctx.activeDoc, item.page).label;
        out.push({
          id: `toc-${item.id}`,
          label: item.title,
          meta: `p. ${pLabel}`,
          group: 'Chapters',
          icon: ListTree,
          run: () => {
            ctx.jumpToTarget({
              docId: ctx.activeDoc!.id,
              page: item.page,
              bbox: item.bbox,
              flash: Boolean(item.bbox),
            });
            onClose();
          },
        });
      }
    }

    return out;
  }, [ctx, enabled, onClose]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim();
    if (!q) return baseItems.slice(0, 20);

    // Direct page jump: ":12" or "p 12"
    const pageMatch = /^(?::|p\s*)(\d+)$/i.exec(q);
    if (pageMatch && ctx.activeDoc) {
      const target = Math.max(1, Math.min(ctx.activeDoc.pageCount, parseInt(pageMatch[1], 10)));
      const pLabel = getStudyPageInfo(ctx.activeDoc, target).label;
      return [
        {
          id: `jump-page-${target}`,
          label: `Jump to page ${pLabel}`,
          meta: ctx.activeDoc.title,
          group: 'Go to page',
          icon: ArrowRight,
          run: () => {
            ctx.jumpToTarget({ docId: ctx.activeDoc!.id, page: target, flash: false });
            onClose();
          },
        },
      ];
    }

    const lower = q.toLowerCase();
    return baseItems
      .filter(
        (it) =>
          it.label.toLowerCase().includes(lower) ||
          it.group.toLowerCase().includes(lower) ||
          (it.meta?.toLowerCase().includes(lower) ?? false)
      )
      .slice(0, 24);
  }, [baseItems, query, ctx, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-cmd-idx="${activeIdx}"]`);
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  return (
    <div
      className="flex flex-col max-h-[calc(100dvh-6rem)]"
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (items.length > 0) setActiveIdx((i) => (i + 1) % items.length);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (items.length > 0) setActiveIdx((i) => (i - 1 + items.length) % items.length);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          items[activeIdx]?.run();
        }
      }}
    >
      <div className="h-11 px-3 border-b border-metro-border bg-metro-bg flex items-center gap-2 shrink-0">
        <Command className="w-4 h-4 text-metro-accent shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump to doc, chapter, :page, or tool…"
          aria-label="Command palette search"
          className="flex-1 min-w-0 h-8 bg-transparent text-xs text-metro-ink placeholder:text-metro-muted/80 focus:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close command palette"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto divide-y divide-metro-border/60 bg-metro-bg">
        {items.length === 0 ? (
          <div className="py-8 text-center text-[11px] font-mono text-metro-muted">0</div>
        ) : (
          items.map((item, idx) => {
            const Icon = item.icon;
            const selected = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                data-cmd-idx={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={item.run}
                className={`w-full h-9 px-3 flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                  selected ? 'bg-metro-surface-alt text-metro-ink' : 'text-metro-ink hover:bg-metro-surface'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                  <span className="truncate font-medium">{item.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0 text-[10px] font-mono text-metro-muted">
                  {item.meta && <span>{item.meta}</span>}
                  <span className="opacity-70">{item.group}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CommandPalettePlugin;
