import type { FlashcardRecord } from '../../db/schema';

export interface CardStatusStore {
  suspended: string[];
  buried: Record<string, string>; // cardId -> YYYY-MM-DD local date
}

const STORAGE_KEY = 'lexicon-card-status-v1';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadCardStatusStore(): CardStatusStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { suspended: [], buried: {} };
    const parsed = JSON.parse(raw) as Partial<CardStatusStore>;
    return {
      suspended: Array.isArray(parsed.suspended) ? parsed.suspended : [],
      buried: parsed.buried && typeof parsed.buried === 'object' ? parsed.buried : {},
    };
  } catch {
    return { suspended: [], buried: {} };
  }
}

export function saveCardStatusStore(store: CardStatusStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function isCardSuspended(cardId: string, store = loadCardStatusStore()): boolean {
  return store.suspended.includes(cardId);
}

export function isCardBuriedToday(cardId: string, store = loadCardStatusStore()): boolean {
  return store.buried[cardId] === todayKey();
}

export function isCardHiddenFromStudy(cardId: string, store = loadCardStatusStore()): boolean {
  return isCardSuspended(cardId, store) || isCardBuriedToday(cardId, store);
}

export function toggleSuspendCard(cardId: string): CardStatusStore {
  const store = loadCardStatusStore();
  const suspended = store.suspended.includes(cardId)
    ? store.suspended.filter((id) => id !== cardId)
    : [...store.suspended, cardId];
  const next = { ...store, suspended };
  saveCardStatusStore(next);
  return next;
}

export function buryCardForToday(cardId: string): CardStatusStore {
  const store = loadCardStatusStore();
  const next = {
    ...store,
    buried: { ...store.buried, [cardId]: todayKey() },
  };
  saveCardStatusStore(next);
  return next;
}

export function clearBuriedCards(): CardStatusStore {
  const store = loadCardStatusStore();
  const next = { ...store, buried: {} };
  saveCardStatusStore(next);
  return next;
}

/** Optional chapter/page-range cram filter for focused review runs. */
export function filterCardsByPageRange(
  cards: FlashcardRecord[],
  minPage: number | null,
  maxPage: number | null
): FlashcardRecord[] {
  return cards.filter((c) => {
    if (minPage !== null && Number.isFinite(minPage) && c.page < minPage) return false;
    if (maxPage !== null && Number.isFinite(maxPage) && c.page > maxPage) return false;
    return true;
  });
}
