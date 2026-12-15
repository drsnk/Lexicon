import type { NormalizedRect, PageParagraph } from '../db/schema';

export type ComposerCardType = 'qa' | 'cloze' | 'image' | 'image-occlusion';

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
  };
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

/**
 * Wraps the selected range inside a textarea into a {{cN::...}} cloze deletion.
 */
export function wrapSelectionAsCloze(
  text: string,
  selStart: number,
  selEnd: number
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

  // Determine next cloze index (defaults to c1, or increments if user wants distinct blanks)
  const existingMatches = Array.from(text.matchAll(/\{\{c(\d+)::/g));
  const nextIdx =
    existingMatches.length > 0
      ? Math.max(...existingMatches.map((m) => parseInt(m[1], 10) || 1)) + 1
      : 1;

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
    const clozeMatch = part.match(/^\{\{c\d+::([^}]+)\}\}$/);
    if (clozeMatch) {
      return { raw: part, display: clozeMatch[1], isCloze: true, isWord: true };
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

export function toggleTokenClozeAt(text: string, tokenIndex: number): string {
  const tokens = tokenizeForTapCloze(text);
  const target = tokens[tokenIndex];
  if (!target || !target.isWord) return text;

  if (target.isCloze) {
    tokens[tokenIndex] = {
      ...target,
      raw: target.display,
      isCloze: false,
    };
  } else {
    // Preserve outer punctuation cleanly (e.g. "hippocampus," -> "{{c1::hippocampus}},")
    const punctMatch = target.raw.match(/^([^A-Za-z0-9]*)([A-Za-z0-9][^A-Za-z0-9]*[A-Za-z0-9]|[A-Za-z0-9])([^A-Za-z0-9]*)$/);
    if (punctMatch) {
      const [, lead, core, trail] = punctMatch;
      tokens[tokenIndex] = {
        ...target,
        raw: `${lead}{{c1::${core}}}${trail}`,
        isCloze: true,
      };
    } else {
      tokens[tokenIndex] = {
        ...target,
        raw: `{{c1::${target.raw}}}`,
        isCloze: true,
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
