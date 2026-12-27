import type { FlashcardRecord } from '../db/schema';

export const DECKS_STORAGE_KEY = 'lexicon-decks-v1';
export const LAST_DECK_STORAGE_KEY = 'lexicon-last-deck-v1';
export const DEFAULT_DECK_FILTER = '__default__';

export interface DeckTreeNode {
  path: string; // full normalized path e.g. "Anatomy::Heart"
  name: string; // leaf segment e.g. "Heart"
  depth: number; // 0-based
  directCount: number;
  totalCount: number;
  dueCount: number;
  children: DeckTreeNode[];
}

export function normalizeDeckPath(raw?: string): string {
  if (!raw) return '';
  return raw
    .split('::')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('::');
}

export function splitDeckPath(deck: string): string[] {
  const clean = normalizeDeckPath(deck);
  return clean ? clean.split('::') : [];
}

export function getParentDeckPath(deck: string): string {
  const parts = splitDeckPath(deck);
  if (parts.length <= 1) return '';
  return parts.slice(0, -1).join('::');
}

export function getDeckLeafName(deck: string): string {
  const parts = splitDeckPath(deck);
  return parts[parts.length - 1] ?? 'Default';
}

/**
 * Returns true if a card belongs to `filterPath` (or any of its subdecks).
 */
export function cardMatchesDeckFilter(card: FlashcardRecord, filterPath: string): boolean {
  if (!filterPath || filterPath === 'all') return true;
  const cardDeck = normalizeDeckPath(card.deck);
  if (filterPath === DEFAULT_DECK_FILTER) return cardDeck === '';
  const target = normalizeDeckPath(filterPath);
  if (!target) return true;
  const cLower = cardDeck.toLowerCase();
  const tLower = target.toLowerCase();
  return cLower === tLower || cLower.startsWith(`${tLower}::`);
}

export function loadSavedDecks(): string[] {
  try {
    const raw = window.localStorage.getItem(DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const clean = normalizeDeckPath(item);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out.sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export function saveSavedDecks(decks: string[]): string[] {
  const seen = new Set<string>();
  const cleanList: string[] = [];
  for (const d of decks) {
    const clean = normalizeDeckPath(d);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleanList.push(clean);
    }
  }
  cleanList.sort((a, b) => a.localeCompare(b));
  try {
    window.localStorage.setItem(DECKS_STORAGE_KEY, JSON.stringify(cleanList));
  } catch {
    // ignore storage errors
  }
  return cleanList;
}

export function addSavedDeck(path: string): string[] {
  const clean = normalizeDeckPath(path);
  if (!clean) return loadSavedDecks();
  return saveSavedDecks([...loadSavedDecks(), clean]);
}

export function renameSavedDeck(oldPath: string, newPath: string): string[] {
  const from = normalizeDeckPath(oldPath);
  const to = normalizeDeckPath(newPath);
  if (!from || !to) return loadSavedDecks();
  const fromLower = from.toLowerCase();
  const next = loadSavedDecks().map((d) => {
    const lower = d.toLowerCase();
    if (lower === fromLower) return to;
    if (lower.startsWith(`${fromLower}::`)) {
      return `${to}${d.slice(from.length)}`;
    }
    return d;
  });
  return saveSavedDecks([...next, to]);
}

export function removeSavedDeck(deckPath: string): string[] {
  const target = normalizeDeckPath(deckPath);
  if (!target) return loadSavedDecks();
  const targetLower = target.toLowerCase();
  const next = loadSavedDecks().filter((d) => {
    const lower = d.toLowerCase();
    return lower !== targetLower && !lower.startsWith(`${targetLower}::`);
  });
  return saveSavedDecks(next);
}

/**
 * Returns a flat sorted list of every deck path (including implied parent paths)
 * combining saved empty decks and decks used by existing cards.
 */
export function collectAllDeckPaths(
  cards: FlashcardRecord[],
  savedDecks: string[]
): string[] {
  const canonical = new Map<string, string>();
  const register = (raw?: string) => {
    const parts = splitDeckPath(normalizeDeckPath(raw));
    let running = '';
    for (const part of parts) {
      running = running ? `${running}::${part}` : part;
      const key = running.toLowerCase();
      if (!canonical.has(key)) canonical.set(key, running);
    }
  };
  for (const d of savedDecks) register(d);
  for (const c of cards) register(c.deck);
  return Array.from(canonical.values()).sort((a, b) => a.localeCompare(b));
}

export function loadLastUsedDeck(): string {
  try {
    return normalizeDeckPath(window.localStorage.getItem(LAST_DECK_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

export function saveLastUsedDeck(path: string): string {
  const clean = normalizeDeckPath(path);
  try {
    if (clean) window.localStorage.setItem(LAST_DECK_STORAGE_KEY, clean);
    else window.localStorage.removeItem(LAST_DECK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return clean;
}

/**
 * Returns ranked autocomplete suggestions across all decks/subdecks (prefix matches first,
 * then substring matches, then leaf-name matches, then alphabetical).
 */
export function collectDeckSuggestions(
  cards: FlashcardRecord[],
  savedDecks: string[],
  query: string
): string[] {
  const all = collectAllDeckPaths(cards, savedDecks);
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return all;

  const scored: Array<{ path: string; score: number }> = [];
  for (const path of all) {
    const pLower = path.toLowerCase();
    const leafLower = getDeckLeafName(path).toLowerCase();
    if (pLower === cleanQuery) {
      scored.push({ path, score: 0 });
    } else if (pLower.startsWith(cleanQuery)) {
      scored.push({ path, score: 1 });
    } else if (leafLower.startsWith(cleanQuery)) {
      scored.push({ path, score: 2 });
    } else if (pLower.includes(cleanQuery)) {
      scored.push({ path, score: 3 });
    }
  }
  scored.sort((a, b) => a.score - b.score || a.path.localeCompare(b.path));
  return scored.map((s) => s.path);
}

/**
 * Builds a nested collapsible tree of decks & subdecks with direct, rolled-up total,
 * and due card counts.
 */
export function buildDeckTree(
  cards: FlashcardRecord[],
  savedDecks: string[],
  now = Date.now()
): DeckTreeNode[] {
  const nodeMap = new Map<string, DeckTreeNode>();
  const allPaths = collectAllDeckPaths(cards, savedDecks);

  for (const path of allPaths) {
    const parts = splitDeckPath(path);
    nodeMap.set(path.toLowerCase(), {
      path,
      name: parts[parts.length - 1],
      depth: parts.length - 1,
      directCount: 0,
      totalCount: 0,
      dueCount: 0,
      children: [],
    });
  }

  for (const c of cards) {
    const clean = normalizeDeckPath(c.deck);
    if (!clean) continue;
    const isDue = c.dueDate <= now;
    const parts = splitDeckPath(clean);
    let running = '';
    parts.forEach((part, idx) => {
      running = running ? `${running}::${part}` : part;
      const node = nodeMap.get(running.toLowerCase());
      if (!node) return;
      node.totalCount += 1;
      if (isDue) node.dueCount += 1;
      if (idx === parts.length - 1) node.directCount += 1;
    });
  }

  const roots: DeckTreeNode[] = [];
  for (const node of nodeMap.values()) {
    const parentPath = getParentDeckPath(node.path);
    if (!parentPath) {
      roots.push(node);
    } else {
      const parent = nodeMap.get(parentPath.toLowerCase());
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
  }

  const sortRecursive = (list: DeckTreeNode[]) => {
    list.sort((a, b) => a.name.localeCompare(b.name));
    for (const n of list) sortRecursive(n.children);
  };
  sortRecursive(roots);
  return roots;
}
