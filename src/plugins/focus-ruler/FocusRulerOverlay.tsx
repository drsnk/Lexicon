import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, X } from 'lucide-react';
import { onPluginEvent } from '../registry';
import {
  loadFocusRulerState,
  saveFocusRulerState,
  type FocusRulerState,
  type RulerTint,
} from './storage';

const TINT_MASK_RGB: Record<RulerTint, string> = {
  neutral: '10, 12, 16',
  amber: '42, 28, 8',
  cobalt: '6, 20, 48',
};

const TINT_BORDER_CLASS: Record<RulerTint, string> = {
  neutral: 'border-metro-accent/70',
  amber: 'border-amber-500/75',
  cobalt: 'border-blue-500/75',
};

/**
 * Lightweight reading ruler overlay.
 * Renders zero DOM when disabled; when enabled, top/bottom dim masks stay
 * pointer-events-none so PDF selection, scrolling, and ink continue working.
 */
export const FocusRulerOverlay: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const [state, setState] = useState<FocusRulerState>(() => loadFocusRulerState());
  const draggingRef = useRef(false);

  useEffect(() => {
    return onPluginEvent('focus-ruler-changed', (next) => {
      setState(next);
    });
  }, []);

  // Keyboard nudging when active and not typing in an input
  useEffect(() => {
    if (!enabled || !state.enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!e.altKey) return;
        e.preventDefault();
        const delta = (e.key === 'ArrowUp' ? -1 : 1) * (e.shiftKey ? 6 : 2);
        const cur = loadFocusRulerState();
        saveFocusRulerState({
          ...cur,
          yPct: Math.min(95, Math.max(5, cur.yPct + delta)),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, state.enabled]);

  if (!enabled || !state.enabled) return null;

  const rgb = TINT_MASK_RGB[state.tint];
  const maskBg = `rgba(${rgb}, ${state.opacity})`;
  const halfH = state.heightPx / 2;
  const topHeight = `max(0px, calc(${state.yPct}% - ${halfH}px))`;
  const bottomTop = `calc(${state.yPct}% + ${halfH}px)`;

  const updateFromClientY = (clientY: number) => {
    const vh = window.innerHeight || 1;
    const minY = 40;
    const maxY = Math.max(minY + 1, vh - 20);
    const pct = ((clientY - minY) / (maxY - minY)) * 100;
    const cur = loadFocusRulerState();
    saveFocusRulerState({
      ...cur,
      yPct: Math.min(95, Math.max(5, Math.round(pct * 10) / 10)),
    });
  };

  return (
    <div
      data-ui-id="focus-ruler-overlay"
      aria-hidden="true"
      className="fixed top-10 left-0 right-0 bottom-0 z-20 pointer-events-none select-none overflow-hidden"
    >
      {/* Top translucent mask */}
      <div
        className="absolute top-0 left-0 right-0"
        style={{ height: topHeight, backgroundColor: maskBg }}
      />

      {/* Reading window hairline guide + tiny side drag handle */}
      <div
        className={`absolute left-0 right-0 border-y ${TINT_BORDER_CLASS[state.tint]}`}
        style={{ top: topHeight, height: `${state.heightPx}px` }}
      >
        <div
          className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 bg-metro-surface/95 border border-metro-border rounded-[2px] shadow-sm px-0.5 py-0.5"
          title="Drag to move reading ruler (Alt+↑/↓)"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Drag reading ruler"
            onPointerDown={(e) => {
              draggingRef.current = true;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              updateFromClientY(e.clientY);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
            className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-accent cursor-ns-resize touch-none"
          >
            <GripHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Hide reading ruler"
            aria-label="Hide reading ruler"
            onClick={() => saveFocusRulerState({ ...state, enabled: false })}
            className="h-6 w-5 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Bottom translucent mask */}
      <div
        className="absolute left-0 right-0 bottom-0"
        style={{ top: bottomTop, backgroundColor: maskBg }}
      />
    </div>
  );
};
