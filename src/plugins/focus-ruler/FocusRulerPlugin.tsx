import React, { useEffect, useState } from 'react';
import { RotateCcw, Ruler, X } from 'lucide-react';
import { onPluginEvent } from '../registry';
import type { PluginComponentProps } from '../types';
import {
  DEFAULT_RULER_STATE,
  loadFocusRulerState,
  saveFocusRulerState,
  type FocusRulerState,
  type RulerTint,
} from './storage';

const TINTS: Array<{ id: RulerTint; label: string; swatch: string }> = [
  { id: 'neutral', label: 'Neutral', swatch: '#0A0C10' },
  { id: 'amber', label: 'Warm', swatch: '#9A6B16' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#0047CC' },
];

const FocusRulerPlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [state, setState] = useState<FocusRulerState>(() => loadFocusRulerState());

  useEffect(() => {
    return onPluginEvent('focus-ruler-changed', (next) => setState(next));
  }, []);

  const update = (patch: Partial<FocusRulerState>) => {
    const next = saveFocusRulerState({ ...state, ...patch });
    setState(next);
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Ruler className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Focus Ruler</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close focus ruler settings"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-3 bg-metro-surface">
        <div className="flex items-center justify-between border border-metro-border bg-metro-bg px-2.5 py-2 rounded-[2px]">
          <div className="text-xs font-medium text-metro-ink">
            Line Guide
            <div className="text-[10px] text-metro-muted font-mono">
              Drag handle or Alt+↑/↓
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.enabled}
            onClick={() => update({ enabled: !state.enabled })}
            className={`h-6 px-2.5 border text-[10px] font-mono font-semibold rounded-[2px] cursor-pointer ${
              state.enabled
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
            }`}
          >
            {state.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-metro-ink">
            <span>Band Height</span>
            <span className="font-mono tabular-nums text-metro-muted">{state.heightPx}px</span>
          </div>
          <input
            type="range"
            min={36}
            max={240}
            step={4}
            value={state.heightPx}
            onChange={(e) => update({ heightPx: Number(e.target.value) })}
            className="w-full accent-metro-accent cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-metro-ink">
            <span>Mask Dimming</span>
            <span className="font-mono tabular-nums text-metro-muted">
              {Math.round(state.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={15}
            max={85}
            step={5}
            value={Math.round(state.opacity * 100)}
            onChange={(e) => update({ opacity: Number(e.target.value) / 100 })}
            className="w-full accent-metro-accent cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] text-metro-ink">Tint</div>
          <div className="grid grid-cols-3 gap-1.5">
            {TINTS.map((t) => {
              const active = state.tint === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ tint: t.id })}
                  className={`h-7 px-2 border rounded-[2px] flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                    active
                      ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                      : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-[1px] shrink-0"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end pt-1 border-t border-metro-border">
          <button
            type="button"
            onClick={() => update({ ...DEFAULT_RULER_STATE, enabled: state.enabled })}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink text-[11px] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FocusRulerPlugin;
