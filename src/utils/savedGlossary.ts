export interface SavedGlossaryItem {
  key: string;
  term: string;
  category: string;
  definition: string;
  keyFact?: string;
  docId?: string;
  page?: number;
  savedAt: number;
}

const SAVED_GLOSSARY_KEY = 'lexicon-saved-glossary-v1';
const GLOSSARY_EVENT = 'lexicon:glossary-changed';

function normalizeKey(term: string): string {
  return term.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getSavedGlossaryItems(): SavedGlossaryItem[] {
  try {
    const raw = window.localStorage.getItem(SAVED_GLOSSARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedGlossaryItem =>
        Boolean(item && typeof item.term === 'string' && typeof item.definition === 'string')
    );
  } catch {
    return [];
  }
}

export function isTermInGlossary(term: string): boolean {
  const key = normalizeKey(term);
  return getSavedGlossaryItems().some((i) => i.key === key);
}

export function toggleSavedGlossaryItem(
  payload: Omit<SavedGlossaryItem, 'key' | 'savedAt'>
): boolean {
  const key = normalizeKey(payload.term);
  if (!key) return false;
  const list = getSavedGlossaryItems();
  const idx = list.findIndex((i) => i.key === key);
  let saved = false;
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.unshift({
      ...payload,
      key,
      savedAt: Date.now(),
    });
    saved = true;
  }
  try {
    window.localStorage.setItem(SAVED_GLOSSARY_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(GLOSSARY_EVENT));
  } catch {
    // ignore storage errors
  }
  return saved;
}

export function removeSavedGlossaryItem(key: string): void {
  const list = getSavedGlossaryItems().filter((i) => i.key !== key);
  try {
    window.localStorage.setItem(SAVED_GLOSSARY_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(GLOSSARY_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function subscribeSavedGlossary(listener: () => void): () => void {
  window.addEventListener(GLOSSARY_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(GLOSSARY_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
