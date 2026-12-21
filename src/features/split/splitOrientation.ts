export type SplitOrientation = 'horizontal' | 'vertical';

const STORAGE_KEY = 'lexicon-split-orientation-v1';

export function loadSplitOrientation(): SplitOrientation {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'vertical' ? 'vertical' : 'horizontal';
  } catch {
    return 'horizontal';
  }
}

export function saveSplitOrientation(orientation: SplitOrientation): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, orientation);
  } catch {
    // ignore storage errors
  }
}
