import type { FlashcardRecord, NormalizedRect, OcclusionMode, PageParagraph } from '../db/schema';

export type ComposerCardType = 'qa' | 'cloze' | 'image' | 'image-occlusion';
export type CaptureMode = 'excerpt' | 'annotate' | ComposerCardType;

export const OCCLUSION_MODE_OPTIONS: Array<{
  id: OcclusionMode;
  label: string;
  short: string;
  hint: string;
}> = [
  {
    id: 'hide-one-guess-one',
    label: 'Hide 1, Guess 1',
    short: 'Hide 1',
    hint: '1 card per mask · each card keeps only its own mask',
  },
  {
    id: 'hide-all-guess-one',
    label: 'Hide All, Guess 1',
    short: 'Hide All',
    hint: '1 card per mask · sibling masks stay hidden as cover',
  },
  {
    id: 'all-at-once',
    label: 'All at Once',
    short: 'All',
    hint: '1 single card · recall every mask together',
  },
];

export interface FlashcardDraft {
  editingCardId?: string;
  type: ComposerCardType;
  front: string;
  back: string;
  sourceQuote: string;
  page: number;
  bbox?: NormalizedRect;
  imageDataUrl?: string;
  imageSide: 'front' | 'back';
  backImageDataUrl?: string;
  occlusionRects: NormalizedRect[];
  occlusionLabels: string[];
  occlusionGroups: number[];
  occlusionMode: OcclusionMode;
  occlusionTargetIndex?: number;
  occlusionTargetIndices?: number[];
  deck?: string;
  tags: string[];
}

export function createEmptyDraft(
  page = 1,
  type: ComposerCardType = 'qa'
): FlashcardDraft {
  return {
    type,
    front: '',
    back: '',
    sourceQuote: '',
    page,
    imageSide: 'front',
    occlusionRects: [],
    occlusionLabels: [],
    occlusionGroups: [],
    occlusionMode: 'hide-one-guess-one',
    deck: '',
    tags: [],
  };
}

/**
 * Returns normalized 1-based group ids aligned with `count` masks.
 * Defaults to unique sequential groups (1, 2, 3...) = 1 card per mask.
 */
export function normalizeOcclusionGroups(
  count: number,
  groups?: number[]
): number[] {
  return Array.from({ length: count }, (_, i) => {
    const val = groups?.[i];
    return typeof val === 'number' && Number.isFinite(val) && val >= 1
      ? Math.floor(val)
      : i + 1;
  });
}

/**
 * Returns ordered array of distinct mask index buckets grouped by group number.
 */
export function getOcclusionBuckets(
  count: number,
  groups?: number[]
): number[][] {
  const norm = normalizeOcclusionGroups(count, groups);
  const map = new Map<number, number[]>();
  norm.forEach((g, idx) => {
    const list = map.get(g);
    if (list) list.push(idx);
    else map.set(g, [idx]);
  });
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map((entry) => entry[1]);
}

/**
 * Resolves the target mask indices for an existing card (supports legacy single-index cards).
 */
export function getCardTargetIndices(card: FlashcardRecord): number[] {
  const len = card.occlusionRects?.length ?? 0;
  if (len === 0) return [];
  if (Array.isArray(card.occlusionTargetIndices) && card.occlusionTargetIndices.length > 0) {
    return Array.from(
      new Set(card.occlusionTargetIndices.filter((i) => i >= 0 && i < len))
    ).sort((a, b) => a - b);
  }
  if (
    typeof card.occlusionTargetIndex === 'number' &&
    card.occlusionTargetIndex >= 0 &&
    card.occlusionTargetIndex < len
  ) {
    return [card.occlusionTargetIndex];
  }
  return [];
}

/**
 * Builds clean occlusion flashcards from a set of masks, labels, and groups.
 * - `hide-one-guess-one`: each card stores ONLY its own group's mask(s) (no unrelated boxes!)
 * - `hide-all-guess-one`: each card keeps sibling covers muted and marks its group as target(s)
 * - `all-at-once`: single card containing all masks together
 */
export function buildOcclusionCards(params: {
  docId: string;
  page: number;
  title: string;
  generalNote: string;
  sourceQuote: string;
  bbox?: NormalizedRect;
  imageDataUrl?: string;
  rects: NormalizedRect[];
  labels?: string[];
  groups?: number[];
  mode: OcclusionMode;
  sourcePinId?: string;
  deck?: string;
  tags?: string[];
  now?: number;
}): FlashcardRecord[] {
  const now = params.now ?? Date.now();
  const labels = params.rects.map((_, i) => params.labels?.[i]?.trim() ?? '');
  const groupId = `occ-grp-${now}-${Math.random().toString(36).slice(2, 5)}`;

  if (params.mode === 'all-at-once' || params.rects.length === 0) {
    const labelledLines = labels
      .map((lbl, idx) => (lbl ? `#${idx + 1}: ${lbl}` : ''))
      .filter(Boolean)
      .join('\n');
    const backText =
      [labelledLines, params.generalNote].filter(Boolean).join('\n\n') || params.title;
    return [
      {
        id: `fc-occ-${now}-${Math.random().toString(36).slice(2, 5)}`,
        docId: params.docId,
        page: params.page,
        type: 'image-occlusion',
        front: params.title,
        back: backText,
        sourceQuote: params.sourceQuote || params.generalNote || params.title,
        bbox: params.bbox,
        imageDataUrl: params.imageDataUrl,
        occlusionRects: params.rects,
        occlusionMode: 'all-at-once',
        occlusionLabels: labels,
        occlusionGroups: normalizeOcclusionGroups(params.rects.length, params.groups),
        occlusionGroupId: groupId,
        sourcePinId: params.sourcePinId,
        deck: params.deck || undefined,
        tags: params.tags ? [...params.tags] : [],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000,
        lastReviewedAt: null,
        createdAt: now,
      },
    ];
  }

  const buckets = getOcclusionBuckets(params.rects.length, params.groups);
  const created: FlashcardRecord[] = [];

  buckets.forEach((indices, bucketOrder) => {
    const bucketLabels = indices.map((i) => labels[i]).filter(Boolean);
    const labelSummary = bucketLabels.join(' · ');
    const fallbackLabel =
      indices.length === 1
        ? `Mask #${indices[0] + 1}`
        : `Masks ${indices.map((i) => `#${i + 1}`).join(', ')}`;
    const backText = labelSummary
      ? params.generalNote && params.generalNote !== labelSummary
        ? `${labelSummary}\n\n${params.generalNote}`
        : labelSummary
      : params.generalNote || fallbackLabel;

    if (params.mode === 'hide-one-guess-one') {
      // Truly isolated card: stores ONLY its own target mask(s), zero unrelated boxes.
      const ownRects = indices.map((i) => params.rects[i]);
      const ownLabels = indices.map((i) => labels[i]);
      const ownTargets = ownRects.map((_, i) => i);
      created.push({
        id: `fc-occ-${now}-${bucketOrder}-${Math.random().toString(36).slice(2, 5)}`,
        docId: params.docId,
        page: params.page,
        type: 'image-occlusion',
        front: params.title,
        back: backText,
        sourceQuote: params.sourceQuote || params.generalNote || params.title,
        bbox: params.bbox,
        imageDataUrl: params.imageDataUrl,
        occlusionRects: ownRects,
        occlusionMode: 'hide-one-guess-one',
        occlusionTargetIndex: 0,
        occlusionTargetIndices: ownTargets,
        occlusionLabels: ownLabels,
        occlusionGroups: ownRects.map(() => 1),
        occlusionGroupId: groupId,
        sourcePinId: params.sourcePinId,
        deck: params.deck || undefined,
        tags: params.tags ? [...params.tags] : [],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000 - (buckets.length - bucketOrder),
        lastReviewedAt: null,
        createdAt: now + bucketOrder,
      });
    } else {
      // Hide All, Guess 1: retains sibling masks as muted context covers
      created.push({
        id: `fc-occ-${now}-${bucketOrder}-${Math.random().toString(36).slice(2, 5)}`,
        docId: params.docId,
        page: params.page,
        type: 'image-occlusion',
        front: params.title,
        back: backText,
        sourceQuote: params.sourceQuote || params.generalNote || params.title,
        bbox: params.bbox,
        imageDataUrl: params.imageDataUrl,
        occlusionRects: params.rects,
        occlusionMode: 'hide-all-guess-one',
        occlusionTargetIndex: indices[0],
        occlusionTargetIndices: indices,
        occlusionLabels: labels,
        occlusionGroups: normalizeOcclusionGroups(params.rects.length, params.groups),
        occlusionGroupId: groupId,
        sourcePinId: params.sourcePinId,
        deck: params.deck || undefined,
        tags: params.tags ? [...params.tags] : [],
        interval: 1,
        repetitions: 0,
        easeFactor: 2.5,
        dueDate: now - 1000 - (buckets.length - bucketOrder),
        lastReviewedAt: null,
        createdAt: now + bucketOrder,
      });
    }
  });

  return created;
}

/**
 * Strips distracting sibling masks from a Hide All card so it only retains its own target mask(s).
 */
export function isolateOcclusionCard(card: FlashcardRecord): FlashcardRecord | null {
  const rects = card.occlusionRects ?? [];
  const targets = getCardTargetIndices(card);
  if (rects.length <= 1 || targets.length === 0 || targets.length >= rects.length) {
    return null;
  }
  const ownRects = targets.map((i) => rects[i]);
  const ownLabels = targets.map((i) => card.occlusionLabels?.[i] ?? '');
  return {
    ...card,
    occlusionRects: ownRects,
    occlusionLabels: ownLabels,
    occlusionGroups: ownRects.map(() => 1),
    occlusionMode: 'hide-one-guess-one',
    occlusionTargetIndex: 0,
    occlusionTargetIndices: ownRects.map((_, i) => i),
  };
}

/**
 * Splits a multi-mask card into clean individual Hide 1 cards (one per group or mask).
 */
export function splitOcclusionCard(card: FlashcardRecord): FlashcardRecord[] {
  const rects = card.occlusionRects ?? [];
  if (rects.length <= 1) return [];
  const buckets = getOcclusionBuckets(rects.length, card.occlusionGroups);
  // If every mask was assigned the same group, fall back to splitting 1 card per mask
  const effectiveGroups =
    buckets.length <= 1 ? rects.map((_, i) => i + 1) : card.occlusionGroups;
  return buildOcclusionCards({
    docId: card.docId,
    page: card.page,
    title: card.front,
    generalNote: card.type === 'image-occlusion' && card.occlusionMode === 'all-at-once' ? '' : card.back,
    sourceQuote: card.sourceQuote,
    bbox: card.bbox,
    imageDataUrl: card.imageDataUrl,
    rects,
    labels: card.occlusionLabels,
    groups: effectiveGroups,
    mode: 'hide-one-guess-one',
    sourcePinId: card.sourcePinId,
    tags: card.tags ? [...card.tags] : [],
  });
}

/**
 * Extracts all cloze answers from {{c1::...}} syntax in order.
 */
export function extractClozeAnswers(front: string): string[] {
  const answers: string[] = [];
  const regex = /\{\{c\d+::([^}]+)\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(front)) !== null) {
    if (match[1]?.trim()) {
      answers.push(match[1].trim());
    }
  }
  return answers;
}

export function getNextClozeIndex(text: string): number {
  const existingMatches = Array.from(text.matchAll(/\{\{c(\d+)::/g));
  return existingMatches.length > 0
    ? Math.max(...existingMatches.map((m) => parseInt(m[1], 10) || 1)) + 1
    : 1;
}

export function stripClozeMarkup(text: string): string {
  return text.replace(/\{\{c\d+::([^}]+)\}\}/g, '$1');
}

/**
 * Wraps the selected range inside a textarea into a {{cN::...}} cloze deletion.
 */
export function wrapSelectionAsCloze(
  text: string,
  selStart: number,
  selEnd: number,
  forcedIndex?: number
): { nextText: string; clozeIndex: number } | null {
  if (selEnd <= selStart) return null;
  const selected = text.slice(selStart, selEnd).trim();
  if (!selected) return null;

  // Trim leading/trailing spaces out of the wrapped token
  const rawSlice = text.slice(selStart, selEnd);
  const leadSpaces = rawSlice.length - rawSlice.trimStart().length;
  const trailSpaces = rawSlice.length - rawSlice.trimEnd().length;
  const actualStart = selStart + leadSpaces;
  const actualEnd = selEnd - trailSpaces;

  const nextIdx =
    typeof forcedIndex === 'number' && forcedIndex >= 1
      ? Math.floor(forcedIndex)
      : getNextClozeIndex(text);

  const before = text.slice(0, actualStart);
  const after = text.slice(actualEnd);
  return {
    nextText: `${before}{{c${nextIdx}::${selected}}}${after}`,
    clozeIndex: nextIdx,
  };
}

export interface ClozeInteractiveToken {
  raw: string;
  display: string;
  isCloze: boolean;
  clozeIndex?: number;
  isWord: boolean;
}

/**
 * Splits a cloze sentence into tappable word/cloze tokens so users on desktop or iPad
 * can simply tap any word to hide/unhide it without typing braces.
 */
export function tokenizeForTapCloze(text: string): ClozeInteractiveToken[] {
  const regex = /(\{\{c\d+::[^}]+\}\}|\S+|\s+)/g;
  const matches = text.match(regex) ?? [];
  return matches.map((part) => {
    const clozeMatch = part.match(/^\{\{c(\d+)::([^}]+)\}\}$/);
    if (clozeMatch) {
      return {
        raw: part,
        display: clozeMatch[2],
        isCloze: true,
        clozeIndex: parseInt(clozeMatch[1], 10) || 1,
        isWord: true,
      };
    }
    const isWhitespace = /^\s+$/.test(part);
    return {
      raw: part,
      display: part,
      isCloze: false,
      isWord: !isWhitespace && /[A-Za-z0-9]/.test(part),
    };
  });
}

export function toggleTokenClozeAt(
  text: string,
  tokenIndex: number,
  clozeIndex = 1
): string {
  const tokens = tokenizeForTapCloze(text);
  const target = tokens[tokenIndex];
  if (!target || !target.isWord) return text;

  if (target.isCloze) {
    tokens[tokenIndex] = {
      ...target,
      raw: target.display,
      isCloze: false,
      clozeIndex: undefined,
    };
  } else {
    const safeIdx = Math.max(1, Math.floor(clozeIndex));
    // Preserve outer punctuation cleanly (e.g. "hippocampus," -> "{{c1::hippocampus}},")
    const punctMatch = target.raw.match(
      /^([^A-Za-z0-9]*)([A-Za-z0-9][^A-Za-z0-9]*[A-Za-z0-9]|[A-Za-z0-9])([^A-Za-z0-9]*)$/
    );
    if (punctMatch) {
      const [, lead, core, trail] = punctMatch;
      tokens[tokenIndex] = {
        ...target,
        raw: `${lead}{{c${safeIdx}::${core}}}${trail}`,
        isCloze: true,
        clozeIndex: safeIdx,
      };
    } else {
      tokens[tokenIndex] = {
        ...target,
        raw: `{{c${safeIdx}::${target.raw}}}`,
        isCloze: true,
        clozeIndex: safeIdx,
      };
    }
  }
  return tokens.map((t) => t.raw).join('');
}

/**
 * Builds a high-quality Cloze flashcard directly from selected PDF text.
 * If the user selects a specific term/phrase (<= 7 words) inside a longer sentence on the page,
 * automatically captures the surrounding sentence and hides the exact selected phrase!
 */
export function buildSmartClozeFromSelection(
  selectedText: string,
  pageParagraphs: PageParagraph[]
): { front: string; back: string; sourceQuote: string } {
  const cleanSelected = selectedText.replace(/\s+/g, ' ').trim();
  const words = cleanSelected.split(/\s+/).filter(Boolean);

  if (words.length <= 7 && cleanSelected.length <= 72 && pageParagraphs.length > 0) {
    const needle = cleanSelected.toLowerCase();
    for (const para of pageParagraphs) {
      const normalizedPara = para.text.replace(/\s+/g, ' ').trim();
      const idx = normalizedPara.toLowerCase().indexOf(needle);
      if (idx === -1) continue;

      // Split paragraph into sentences and find the one containing the selected phrase
      const sentences = normalizedPara.split(/(?<=[.!?])\s+/);
      const matchedSentence = sentences.find((s) => s.toLowerCase().includes(needle));
      if (
        matchedSentence &&
        matchedSentence.length > cleanSelected.length + 12 &&
        matchedSentence.length <= 360
      ) {
        const sIdx = matchedSentence.toLowerCase().indexOf(needle);
        const exactMatch = matchedSentence.slice(sIdx, sIdx + cleanSelected.length);
        const front =
          matchedSentence.slice(0, sIdx) +
          `{{c1::${exactMatch}}}` +
          matchedSentence.slice(sIdx + cleanSelected.length);
        return {
          front,
          back: exactMatch,
          sourceQuote: matchedSentence,
        };
      }
    }
  }

  // Otherwise user selected a full sentence/passage: hide the strongest key term
  const stopWords = new Set([
    'because',
    'through',
    'between',
    'without',
    'however',
    'therefore',
    'although',
    'during',
    'within',
    'following',
    'whereas',
    'against',
    'another',
    'several',
    'different',
    'important',
  ]);
  const cleanWord = (w: string) => w.replace(/^[^A-Za-z0-9-]+|[^A-Za-z0-9-]+$/g, '');
  const candidates = words
    .map((w) => cleanWord(w))
    .filter((w) => w.length >= 6 && /^[A-Za-z0-9-]+$/.test(w) && !stopWords.has(w.toLowerCase()))
    .sort((a, b) => b.length - a.length);

  const target =
    candidates[0] ??
    cleanWord(words[Math.floor(words.length / 2)] ?? '') ??
    cleanSelected;

  if (target && cleanSelected.includes(target) && cleanSelected.length > target.length + 4) {
    const pos = cleanSelected.indexOf(target);
    const front =
      cleanSelected.slice(0, pos) +
      `{{c1::${target}}}` +
      cleanSelected.slice(pos + target.length);
    return {
      front,
      back: target,
      sourceQuote: cleanSelected,
    };
  }

  return {
    front: `{{c1::${cleanSelected}}}`,
    back: cleanSelected,
    sourceQuote: cleanSelected,
  };
}
