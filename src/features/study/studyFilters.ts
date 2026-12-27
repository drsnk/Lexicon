import type { FlashcardRecord } from '../../db/schema';
import {
  buildDeckTree,
  cardMatchesDeckFilter,
  DEFAULT_DECK_FILTER,
  normalizeDeckPath,
  type DeckTreeNode,
} from '../../utils/deckUtils';
import {
  filterCardsByPageRange,
  isCardHiddenFromStudy,
  type CardStatusStore,
} from './cardStatus';

export type StudyCardTypeFilter = 'all' | 'qa' | 'cloze' | 'image-occlusion';
export type StudyScope = 'due' | 'new' | 'all';
export type TagMatchMode = 'any' | 'all';

export const UNTAGGED_FILTER = '__untagged__';

export interface StudyFilterState {
  selectedDocIds: Set<string>;
  selectedDecks: Set<string>; // empty = all decks; entries may be DEFAULT_DECK_FILTER or 'Parent::Subdeck'
  selectedTags: Set<string>; // empty = all tags; entries may be UNTAGGED_FILTER or exact tag name
  tagMatchMode: TagMatchMode;
  selectedTypes: Set<StudyCardTypeFilter>;
  scope: StudyScope;
  pageFrom: string;
  pageTo: string;
  includeHidden: boolean;
}

export interface StudyDocStat {
  id: string;
  title: string;
  total: number;
  due: number;
  fresh: number;
}

export interface StudyDeckTreeNode extends DeckTreeNode {
  scopeDue: number;
  scopeFresh: number;
  scopeTotal: number;
  children: StudyDeckTreeNode[];
}

export interface StudyTagStat {
  tag: string;
  key: string;
  total: number;
  due: number;
  fresh: number;
}

export function createInitialStudyFilterState(): StudyFilterState {
  return {
    selectedDocIds: new Set(),
    selectedDecks: new Set(),
    selectedTags: new Set(),
    tagMatchMode: 'any',
    selectedTypes: new Set(['all']),
    scope: 'all',
    pageFrom: '',
    pageTo: '',
    includeHidden: false,
  };
}

export function countForScope(
  stats: { total: number; due: number; fresh: number },
  scope: StudyScope
): number {
  if (scope === 'due') return stats.due;
  if (scope === 'new') return stats.fresh;
  return stats.total;
}

export function normalizeCardTypeForFilter(type: FlashcardRecord['type']): StudyCardTypeFilter {
  if (type === 'table' || type === 'image') return 'qa';
  return type;
}

/**
 * Returns true if the card belongs to any selected deck/subdeck (or General).
 * Empty `selectedDecks` means "All decks & subdecks".
 */
export function cardMatchesSelectedDecks(
  card: FlashcardRecord,
  selectedDecks: Set<string>
): boolean {
  if (selectedDecks.size === 0) return true;
  for (const path of selectedDecks) {
    if (cardMatchesDeckFilter(card, path)) return true;
  }
  return false;
}

/**
 * Returns true if a deck path is covered by an already-selected ancestor deck.
 */
export function isDeckCoveredByAncestor(path: string, selectedDecks: Set<string>): boolean {
  if (selectedDecks.size === 0 || path === DEFAULT_DECK_FILTER) return false;
  const targetLower = normalizeDeckPath(path).toLowerCase();
  for (const sel of selectedDecks) {
    if (sel === DEFAULT_DECK_FILTER) continue;
    const selLower = normalizeDeckPath(sel).toLowerCase();
    if (selLower && targetLower.startsWith(`${selLower}::`)) return true;
  }
  return false;
}

/**
 * Returns true if the exact deck path is selected (case-insensitive).
 */
export function isDeckSelected(path: string, selectedDecks: Set<string>): boolean {
  if (path === DEFAULT_DECK_FILTER) return selectedDecks.has(DEFAULT_DECK_FILTER);
  const targetLower = normalizeDeckPath(path).toLowerCase();
  for (const sel of selectedDecks) {
    if (sel === DEFAULT_DECK_FILTER) continue;
    if (normalizeDeckPath(sel).toLowerCase() === targetLower) return true;
  }
  return false;
}

/**
 * Toggle a deck or subdeck in a multi-select set.
 * Selecting a parent removes any redundant child selections underneath it.
 */
export function toggleDeckSelection(prev: Set<string>, path: string): Set<string> {
  const next = new Set(prev);
  if (path === DEFAULT_DECK_FILTER) {
    if (next.has(DEFAULT_DECK_FILTER)) next.delete(DEFAULT_DECK_FILTER);
    else next.add(DEFAULT_DECK_FILTER);
    return next;
  }
  const clean = normalizeDeckPath(path);
  if (!clean) return next;
  const targetLower = clean.toLowerCase();

  let matchedKey: string | null = null;
  for (const sel of next) {
    if (sel !== DEFAULT_DECK_FILTER && normalizeDeckPath(sel).toLowerCase() === targetLower) {
      matchedKey = sel;
      break;
    }
  }

  if (matchedKey) {
    next.delete(matchedKey);
    return next;
  }

  // Remove any explicitly selected descendant decks so parent subsumes them cleanly
  for (const sel of Array.from(next)) {
    if (sel === DEFAULT_DECK_FILTER) continue;
    const selLower = normalizeDeckPath(sel).toLowerCase();
    if (selLower.startsWith(`${targetLower}::`)) {
      next.delete(sel);
    }
  }
  next.add(clean);
  return next;
}

/**
 * Returns true if the card matches the selected tag set under the chosen match mode.
 * Empty `selectedTags` means "All tags".
 */
export function cardMatchesSelectedTags(
  card: FlashcardRecord,
  selectedTags: Set<string>,
  matchMode: TagMatchMode = 'any'
): boolean {
  if (selectedTags.size === 0) return true;

  const cardTagKeys = new Set(
    (card.tags ?? [])
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
  );
  const isUntagged = cardTagKeys.size === 0;
  const wantsUntagged = selectedTags.has(UNTAGGED_FILTER);

  const requiredTagKeys: string[] = [];
  for (const t of selectedTags) {
    if (t !== UNTAGGED_FILTER) {
      const k = t.trim().toLowerCase();
      if (k) requiredTagKeys.push(k);
    }
  }

  if (matchMode === 'all') {
    if (wantsUntagged) {
      // Only untagged cards match if no real tags are also required
      return requiredTagKeys.length === 0 && isUntagged;
    }
    return requiredTagKeys.every((k) => cardTagKeys.has(k));
  }

  // 'any' (OR) mode
  if (wantsUntagged && isUntagged) return true;
  return requiredTagKeys.some((k) => cardTagKeys.has(k));
}

export function isTagSelected(tag: string, selectedTags: Set<string>): boolean {
  if (tag === UNTAGGED_FILTER) return selectedTags.has(UNTAGGED_FILTER);
  const targetKey = tag.trim().toLowerCase();
  for (const sel of selectedTags) {
    if (sel !== UNTAGGED_FILTER && sel.trim().toLowerCase() === targetKey) return true;
  }
  return false;
}

export function toggleTagSelection(prev: Set<string>, tag: string): Set<string> {
  const next = new Set(prev);
  if (tag === UNTAGGED_FILTER) {
    if (next.has(UNTAGGED_FILTER)) next.delete(UNTAGGED_FILTER);
    else next.add(UNTAGGED_FILTER);
    return next;
  }
  const clean = tag.trim();
  if (!clean) return next;
  const targetKey = clean.toLowerCase();
  for (const sel of Array.from(next)) {
    if (sel !== UNTAGGED_FILTER && sel.trim().toLowerCase() === targetKey) {
      next.delete(sel);
      return next;
    }
  }
  next.add(clean);
  return next;
}

/**
 * Filter study cards using the unified StudyFilterState.
 * Returns matched cards plus counts of hidden (suspended/buried) cards that would otherwise match.
 */
export function filterStudyCards(
  cards: FlashcardRecord[],
  state: StudyFilterState,
  cardStatusStore: CardStatusStore,
  now = Date.now()
): { matched: FlashcardRecord[]; hiddenCount: number } {
  const minP = parseInt(state.pageFrom, 10);
  const maxP = parseInt(state.pageTo, 10);
  const minPage = Number.isFinite(minP) && minP > 0 ? minP : null;
  const maxPage = Number.isFinite(maxP) && maxP > 0 ? maxP : null;

  const baseMatched: FlashcardRecord[] = [];
  for (const c of cards) {
    if (state.selectedDocIds.size === 0 || !state.selectedDocIds.has(c.docId)) continue;
    if (!cardMatchesSelectedDecks(c, state.selectedDecks)) continue;
    if (!state.selectedTypes.has('all')) {
      const normalized = normalizeCardTypeForFilter(c.type);
      if (!state.selectedTypes.has(normalized)) continue;
    }
    if (!cardMatchesSelectedTags(c, state.selectedTags, state.tagMatchMode)) continue;
    if (state.scope === 'due' && c.dueDate > now) continue;
    if (state.scope === 'new' && c.repetitions > 0) continue;
    baseMatched.push(c);
  }

  const pageFiltered = filterCardsByPageRange(baseMatched, minPage, maxPage);
  if (state.includeHidden) {
    return { matched: pageFiltered, hiddenCount: 0 };
  }

  let hiddenCount = 0;
  const matched: FlashcardRecord[] = [];
  for (const c of pageFiltered) {
    if (isCardHiddenFromStudy(c.id, cardStatusStore)) {
      hiddenCount += 1;
    } else {
      matched.push(c);
    }
  }
  return { matched, hiddenCount };
}

/**
 * Builds the deck & subdeck tree scoped to the currently visible cards (selected documents + hidden rule)
 * so every node displays accurate Due / New / Total roll-up counts.
 */
export function buildScopedDeckTree(
  cards: FlashcardRecord[],
  savedDecks: string[],
  selectedDocIds: Set<string>,
  cardStatusStore: CardStatusStore,
  includeHidden: boolean,
  now = Date.now()
): {
  tree: StudyDeckTreeNode[];
  general: { total: number; due: number; fresh: number };
  all: { total: number; due: number; fresh: number };
} {
  const scopedCards = cards.filter((c) => {
    if (selectedDocIds.size > 0 && !selectedDocIds.has(c.docId)) return false;
    if (!includeHidden && isCardHiddenFromStudy(c.id, cardStatusStore)) return false;
    return true;
  });

  const baseTree = buildDeckTree(scopedCards, savedDecks, now);
  const general = { total: 0, due: 0, fresh: 0 };
  const all = { total: 0, due: 0, fresh: 0 };

  const freshMap = new Map<string, number>();
  for (const c of scopedCards) {
    const isDue = c.dueDate <= now;
    const isFresh = c.repetitions === 0;
    all.total += 1;
    if (isDue) all.due += 1;
    if (isFresh) all.fresh += 1;

    const cleanDeck = normalizeDeckPath(c.deck);
    if (!cleanDeck) {
      general.total += 1;
      if (isDue) general.due += 1;
      if (isFresh) general.fresh += 1;
      continue;
    }

    if (isFresh) {
      const parts = cleanDeck.split('::');
      let running = '';
      for (const part of parts) {
        running = running ? `${running}::${part}` : part;
        const key = running.toLowerCase();
        freshMap.set(key, (freshMap.get(key) ?? 0) + 1);
      }
    }
  }

  const enrich = (nodes: DeckTreeNode[]): StudyDeckTreeNode[] =>
    nodes.map((n) => ({
      ...n,
      scopeTotal: n.totalCount,
      scopeDue: n.dueCount,
      scopeFresh: freshMap.get(n.path.toLowerCase()) ?? 0,
      children: enrich(n.children),
    }));

  return { tree: enrich(baseTree), general, all };
}

/**
 * Computes tag counts across scoped cards, merging `workspaceTags` so users can always
 * see available tags even if a tag has 0 matching cards right now.
 */
export function buildScopedTagStats(
  cards: FlashcardRecord[],
  workspaceTags: string[],
  selectedDocIds: Set<string>,
  selectedDecks: Set<string>,
  cardStatusStore: CardStatusStore,
  includeHidden: boolean,
  now = Date.now()
): {
  tags: StudyTagStat[];
  untagged: { total: number; due: number; fresh: number };
} {
  const map = new Map<string, StudyTagStat>();
  const ensure = (raw: string): StudyTagStat | null => {
    const clean = raw.trim();
    if (!clean) return null;
    const key = clean.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = { tag: clean, key, total: 0, due: 0, fresh: 0 };
      map.set(key, entry);
    }
    return entry;
  };

  for (const t of workspaceTags) ensure(t);

  const untagged = { total: 0, due: 0, fresh: 0 };

  for (const c of cards) {
    if (selectedDocIds.size > 0 && !selectedDocIds.has(c.docId)) continue;
    if (!cardMatchesSelectedDecks(c, selectedDecks)) continue;
    if (!includeHidden && isCardHiddenFromStudy(c.id, cardStatusStore)) continue;

    const isDue = c.dueDate <= now;
    const isFresh = c.repetitions === 0;
    const uniqueKeys = new Set<string>();

    for (const rawTag of c.tags ?? []) {
      const entry = ensure(rawTag);
      if (!entry || uniqueKeys.has(entry.key)) continue;
      uniqueKeys.add(entry.key);
      entry.total += 1;
      if (isDue) entry.due += 1;
      if (isFresh) entry.fresh += 1;
    }

    if (uniqueKeys.size === 0) {
      untagged.total += 1;
      if (isDue) untagged.due += 1;
      if (isFresh) untagged.fresh += 1;
    }
  }

  const tags = Array.from(map.values()).sort(
    (a, b) => b.total - a.total || a.tag.localeCompare(b.tag)
  );
  return { tags, untagged };
}

/**
 * Counts how many non-default filter refinements are currently active.
 */
export function countActiveStudyFilters(
  state: StudyFilterState,
  totalDocCount: number
): number {
  let count = 0;
  if (totalDocCount > 0 && state.selectedDocIds.size < totalDocCount) count += 1;
  if (state.selectedDecks.size > 0) count += 1;
  if (state.selectedTags.size > 0) count += 1;
  if (!state.selectedTypes.has('all')) count += 1;
  if (state.scope !== 'all') count += 1;
  if (state.pageFrom.trim() || state.pageTo.trim()) count += 1;
  if (state.includeHidden) count += 1;
  return count;
}

/**
 * Compact human-readable chips summarizing active filters when the panel is collapsed.
 */
export function buildActiveFilterSummary(
  state: StudyFilterState,
  totalDocCount: number
): string[] {
  const parts: string[] = [];
  if (totalDocCount > 0 && state.selectedDocIds.size < totalDocCount) {
    parts.push(`${state.selectedDocIds.size}/${totalDocCount} sources`);
  }
  if (state.selectedDecks.size > 0) {
    if (state.selectedDecks.size === 1) {
      const only = Array.from(state.selectedDecks)[0];
      parts.push(
        only === DEFAULT_DECK_FILTER ? 'General' : only.split('::').join(' ▸ ')
      );
    } else {
      parts.push(`${state.selectedDecks.size} decks`);
    }
  }
  if (state.selectedTags.size > 0) {
    if (state.selectedTags.size === 1) {
      const only = Array.from(state.selectedTags)[0];
      parts.push(only === UNTAGGED_FILTER ? 'Untagged' : `#${only}`);
    } else {
      const joinWord = state.tagMatchMode === 'all' ? 'AND' : 'OR';
      parts.push(`${state.selectedTags.size} tags (${joinWord})`);
    }
  }
  if (!state.selectedTypes.has('all')) {
    parts.push(Array.from(state.selectedTypes).join(', '));
  }
  if (state.scope !== 'all') {
    parts.push(state.scope === 'due' ? 'Due' : 'New');
  }
  if (state.pageFrom.trim() || state.pageTo.trim()) {
    parts.push(`p.${state.pageFrom || '1'}–${state.pageTo || '∞'}`);
  }
  if (state.includeHidden) {
    parts.push('+Hidden');
  }
  return parts;
}
