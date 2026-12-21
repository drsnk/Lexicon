const LAPSES_KEY = 'lexicon-card-lapses-v1';
const SUSPENDED_KEY = 'lexicon-suspended-cards-v1';

export function loadCardLapses(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(LAPSES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function recordCardLapse(cardId: string, rating: number): void {
  if (rating !== 0) return; // Only count "Again"
  const map = loadCardLapses();
  map[cardId] = (map[cardId] ?? 0) + 1;
  try {
    window.localStorage.setItem(LAPSES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearCardLapse(cardId: string): void {
  const map = loadCardLapses();
  if (!(cardId in map)) return;
  delete map[cardId];
  try {
    window.localStorage.setItem(LAPSES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadSuspendedCardIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SUSPENDED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function setCardSuspended(cardId: string, suspended: boolean): Set<string> {
  const set = loadSuspendedCardIds();
  if (suspended) set.add(cardId);
  else set.delete(cardId);
  try {
    window.localStorage.setItem(SUSPENDED_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
  return set;
}
