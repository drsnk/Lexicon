import React, { useState } from 'react';
import { Palette, RotateCcw, X } from 'lucide-react';
import type { PluginComponentProps } from '../types';
import {
  DEFAULT_APPEARANCE,
  loadCustomAppearance,
  saveCustomAppearance,
  type CustomAppearancePrefs,
} from './storage';

const ACCENT_PRESETS = ['#0047CC', '#0F766E', '#9A3412', '#6D28D9', '#BE123C', '#1D4ED8'];

const CustomThemePlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [prefs, setPrefs] = useState<CustomAppearancePrefs>(() => loadCustomAppearance());

  const update = (patch: Partial<CustomAppearancePrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveCustomAppearance(next);
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Palette className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Typography & Accent</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close typography settings"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-3 bg-metro-surface">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-metro-ink font-medium">Custom Accent</span>
            <input
              type="color"
              value={prefs.accentHex || '#0047CC'}
              onChange={(e) => update({ accentHex: e.target.value })}
              aria-label="Pick custom accent color"
              className="w-6 h-5 p-0 border border-metro-border bg-transparent cursor-pointer"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {ACCENT_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => update({ accentHex: hex })}
                aria-label={`Accent ${hex}`}
                className={`w-6 h-5 rounded-[2px] border cursor-pointer ${
                  prefs.accentHex.toLowerCase() === hex.toLowerCase()
                    ? 'border-metro-ink ring-1 ring-metro-ink'
                    : 'border-metro-border'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span>UI Font Scale</span>
            <span className="font-mono text-metro-muted tabular-nums">{prefs.fontScalePct}%</span>
          </div>
          <input
            type="range"
            min={90}
            max={120}
            step={2}
            value={prefs.fontScalePct}
            onChange={(e) => update({ fontScalePct: Number(e.target.value) })}
            className="w-full accent-metro-accent cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span>Line Height</span>
            <span className="font-mono text-metro-muted tabular-nums">{prefs.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.2}
            max={2.0}
            step={0.05}
            value={prefs.lineHeight}
            onChange={(e) => update({ lineHeight: Number(e.target.value) })}
            className="w-full accent-metro-accent cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span>Letter Spacing</span>
            <span className="font-mono text-metro-muted tabular-nums">
              {prefs.letterSpacingEm.toFixed(2)}em
            </span>
          </div>
          <input
            type="range"
            min={-0.02}
            max={0.1}
            step={0.01}
            value={prefs.letterSpacingEm}
            onChange={(e) => update({ letterSpacingEm: Number(e.target.value) })}
            className="w-full accent-metro-accent cursor-pointer"
          />
        </div>

        <div className="flex justify-end pt-1 border-t border-metro-border">
          <button
            type="button"
            onClick={() => update(DEFAULT_APPEARANCE)}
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

export default CustomThemePlugin;
