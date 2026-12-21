export interface CustomAppearancePrefs {
  accentHex: string; // '' means default theme accent
  fontScalePct: number; // 90..120
  lineHeight: number; // 1.2..2.0
  letterSpacingEm: number; // -0.02..0.1
}

const STORAGE_KEY = 'lexicon-custom-appearance-v1';

export const DEFAULT_APPEARANCE: CustomAppearancePrefs = {
  accentHex: '',
  fontScalePct: 100,
  lineHeight: 1.5,
  letterSpacingEm: 0,
};

export function loadCustomAppearance(): CustomAppearancePrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE };
    const parsed = JSON.parse(raw) as Partial<CustomAppearancePrefs>;
    return {
      accentHex: typeof parsed.accentHex === 'string' ? parsed.accentHex : '',
      fontScalePct: Math.min(120, Math.max(90, Number(parsed.fontScalePct ?? 100))),
      lineHeight: Math.min(2.0, Math.max(1.2, Number(parsed.lineHeight ?? 1.5))),
      letterSpacingEm: Math.min(0.1, Math.max(-0.02, Number(parsed.letterSpacingEm ?? 0))),
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function applyCustomAppearance(prefs: CustomAppearancePrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (prefs.accentHex && /^#[0-9a-fA-F]{6}$/.test(prefs.accentHex)) {
    root.style.setProperty('--metro-accent', prefs.accentHex);
    root.style.setProperty('--metro-accent-soft', `${prefs.accentHex}1F`);
  } else {
    root.style.removeProperty('--metro-accent');
    root.style.removeProperty('--metro-accent-soft');
  }
  if (prefs.fontScalePct !== 100) {
    root.style.fontSize = `${prefs.fontScalePct}%`;
  } else {
    root.style.removeProperty('font-size');
  }
  if (prefs.lineHeight !== 1.5) {
    root.style.lineHeight = String(prefs.lineHeight);
  } else {
    root.style.removeProperty('line-height');
  }
  if (prefs.letterSpacingEm !== 0) {
    root.style.letterSpacing = `${prefs.letterSpacingEm}em`;
  } else {
    root.style.removeProperty('letter-spacing');
  }
}

export function saveCustomAppearance(prefs: CustomAppearancePrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  applyCustomAppearance(prefs);
}
