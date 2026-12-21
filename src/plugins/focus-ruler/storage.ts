import { emitPluginEvent } from '../registry';

export type RulerTint = 'neutral' | 'amber' | 'cobalt';

export interface FocusRulerState {
  enabled: boolean;
  yPct: number; // 0..100 center position
  heightPx: number; // 36..240
  opacity: number; // 0.15..0.85
  tint: RulerTint;
}

const STORAGE_KEY = 'lexicon-focus-ruler-v1';

export const DEFAULT_RULER_STATE: FocusRulerState = {
  enabled: false,
  yPct: 45,
  heightPx: 88,
  opacity: 0.45,
  tint: 'neutral',
};

export function loadFocusRulerState(): FocusRulerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RULER_STATE };
    const parsed = JSON.parse(raw) as Partial<FocusRulerState>;
    const tint: RulerTint =
      parsed.tint === 'amber' || parsed.tint === 'cobalt' ? parsed.tint : 'neutral';
    return {
      enabled: Boolean(parsed.enabled),
      yPct: Math.min(95, Math.max(5, Number(parsed.yPct ?? DEFAULT_RULER_STATE.yPct))),
      heightPx: Math.min(240, Math.max(36, Number(parsed.heightPx ?? DEFAULT_RULER_STATE.heightPx))),
      opacity: Math.min(0.85, Math.max(0.15, Number(parsed.opacity ?? DEFAULT_RULER_STATE.opacity))),
      tint,
    };
  } catch {
    return { ...DEFAULT_RULER_STATE };
  }
}

export function saveFocusRulerState(next: FocusRulerState): FocusRulerState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  emitPluginEvent('focus-ruler-changed', next);
  return next;
}
