import {
  getAllPageTexts,
  getPageTextsByDoc,
  getStudyPageInfo,
  type LexiconDocument,
  type NormalizedRect,
  type PageParagraph,
  type PageTextRecord,
} from '../db/schema';

export type DocumentSearchScope = 'current' | 'open' | 'all';

export interface DocumentSearchOptions {
  query: string;
  scope: DocumentSearchScope;
  activeDocId: string | null;
  openDocIds?: string[];
  documents: LexiconDocument[];
  caseSensitive?: boolean;
  wholeWord?: boolean;
  maxResults?: number;
}

export interface DocumentSearchResult {
  id: string;
  docId: string;
  docTitle: string;
  page: number; // 1-based physical PDF page
  studyPageLabel: string;
  snippet: string;
  matchRanges: Array<{ start: number; end: number }>;
  matchCount: number;
  bbox?: NormalizedRect;
  isHeading?: boolean;
  score: number;
}

export interface DocumentSearchResponse {
  results: DocumentSearchResult[];
  totalMatches: number;
  totalPagesSearched: number;
  truncated: boolean;
}

interface SearchablePage {
  docId: string;
  doc: LexiconDocument;
  page: number;
  fullText: string;
  paragraphs: PageParagraph[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(
  terms: string[],
  caseSensitive: boolean,
  wholeWord: boolean
): RegExp | null {
  const cleaned = terms
    .map((t) => t.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (cleaned.length === 0) return null;

  const pattern = cleaned
    .map((t) => {
      const esc = escapeRegExp(t);
      if (!wholeWord) return esc;
      const startWord = /^\w/.test(t) ? '\\b' : '';
      const endWord = /\w$/.test(t) ? '\\b' : '';
      return `${startWord}${esc}${endWord}`;
    })
    .join('|');

  return new RegExp(pattern, caseSensitive ? 'g' : 'gi');
}

function countAndLocateMatches(
  text: string,
  regex: RegExp,
  limit = 40
): { count: number; ranges: Array<{ start: number; end: number }> } {
  regex.lastIndex = 0;
  let count = 0;
  const ranges: Array<{ start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    count += 1;
    if (ranges.length < limit) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  return { count, ranges };
}

function buildSnippet(
  text: string,
  regex: RegExp,
  radius = 68
): { snippet: string; matchRanges: Array<{ start: number; end: number }> } {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return { snippet: '', matchRanges: [] };

  regex.lastIndex = 0;
  const first = regex.exec(normalized);
  if (!first) {
    return {
      snippet: normalized.slice(0, radius * 2),
      matchRanges: [],
    };
  }

  let start = Math.max(0, first.index - radius);
  let end = Math.min(normalized.length, first.index + first[0].length + radius);

  // Snap outward slightly to avoid ugly mid-word cuts when nearby whitespace exists
  if (start > 0) {
    const prevSpace = normalized.lastIndexOf(' ', start);
    if (prevSpace >= 0 && start - prevSpace < 18) start = prevSpace + 1;
  }
  if (end < normalized.length) {
    const nextSpace = normalized.indexOf(' ', end);
    if (nextSpace >= 0 && nextSpace - end < 18) end = nextSpace;
  }

  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  const slice = normalized.slice(start, end);
  const snippet = `${prefix}${slice}${suffix}`;

  const { ranges } = countAndLocateMatches(slice, regex, 20);
  const offset = prefix.length;
  return {
    snippet,
    matchRanges: ranges.map((r) => ({ start: r.start + offset, end: r.end + offset })),
  };
}

// Cache IndexedDB pageTexts briefly per session so repeated keystrokes are instantaneous
let cachedAllPages: { key: string; records: PageTextRecord[]; ts: number } | null = null;
const cachedDocPages = new Map<string, { key: string; records: PageTextRecord[]; ts: number }>();

export function invalidateDocumentSearchCache(): void {
  cachedAllPages = null;
  cachedDocPages.clear();
}

async function loadIndexedPages(
  scope: DocumentSearchScope,
  activeDocId: string | null,
  docs: LexiconDocument[]
): Promise<PageTextRecord[]> {
  const now = Date.now();
  const docsKey = docs
    .map((d) => `${d.id}:${d.indexedPageCount ?? d.pages.length}`)
    .sort()
    .join('|');

  if (scope === 'current' && activeDocId) {
    const active = docs.find((d) => d.id === activeDocId);
    const key = `${activeDocId}:${active?.indexedPageCount ?? active?.pages.length ?? 0}`;
    const hit = cachedDocPages.get(activeDocId);
    if (hit && hit.key === key && now - hit.ts < 8000) {
      return hit.records;
    }
    const records = await getPageTextsByDoc(activeDocId);
    cachedDocPages.set(activeDocId, { key, records, ts: now });
    return records;
  }

  if (cachedAllPages && cachedAllPages.key === docsKey && now - cachedAllPages.ts < 8000) {
    return cachedAllPages.records;
  }
  const records = await getAllPageTexts();
  cachedAllPages = { key: docsKey, records, ts: now };
  return records;
}

export async function searchDocuments(
  options: DocumentSearchOptions
): Promise<DocumentSearchResponse> {
  const rawQuery = options.query.trim();
  if (!rawQuery) {
    return { results: [], totalMatches: 0, totalPagesSearched: 0, truncated: false };
  }

  const caseSensitive = Boolean(options.caseSensitive);
  const wholeWord = Boolean(options.wholeWord);
  const maxResults = options.maxResults ?? 120;

  const openSet = new Set(options.openDocIds ?? (options.activeDocId ? [options.activeDocId] : []));
  const targetDocs =
    options.scope === 'current' && options.activeDocId
      ? options.documents.filter((d) => d.id === options.activeDocId)
      : options.scope === 'open' && openSet.size > 0
      ? options.documents.filter((d) => openSet.has(d.id))
      : options.documents;

  if (targetDocs.length === 0) {
    return { results: [], totalMatches: 0, totalPagesSearched: 0, truncated: false };
  }

  const docMap = new Map<string, LexiconDocument>();
  for (const d of targetDocs) docMap.set(d.id, d);

  // Merge in-memory doc.pages with IndexedDB pageTexts so both small & offloaded large PDFs are searched
  const pageMap = new Map<string, SearchablePage>();
  for (const doc of targetDocs) {
    for (const p of doc.pages) {
      pageMap.set(`${doc.id}:${p.page}`, {
        docId: doc.id,
        doc,
        page: p.page,
        fullText: p.fullText || p.paragraphs.map((x) => x.text).join(' '),
        paragraphs: p.paragraphs,
      });
    }
  }

  try {
    const dbRecords = await loadIndexedPages(options.scope, options.activeDocId, targetDocs);
    for (const rec of dbRecords) {
      const doc = docMap.get(rec.docId);
      if (!doc) continue;
      const key = `${rec.docId}:${rec.page}`;
      const existing = pageMap.get(key);
      const fullText = rec.fullText || rec.paragraphs.map((x) => x.text).join(' ');
      if (
        !existing ||
        rec.paragraphs.length > existing.paragraphs.length ||
        fullText.length > existing.fullText.length
      ) {
        pageMap.set(key, {
          docId: rec.docId,
          doc,
          page: rec.page,
          fullText,
          paragraphs: rec.paragraphs,
        });
      }
    }
  } catch {
    // Fall back to in-memory doc.pages if IndexedDB read fails
  }

  // Exact phrase match plus multi-word token match
  const terms = rawQuery
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 1);

  const phraseRegex = buildSearchRegex([rawQuery], caseSensitive, wholeWord);
  const termsRegex =
    terms.length > 1 ? buildSearchRegex(terms, caseSensitive, wholeWord) : phraseRegex;

  if (!phraseRegex || !termsRegex) {
    return { results: [], totalMatches: 0, totalPagesSearched: pageMap.size, truncated: false };
  }

  const allMatches: DocumentSearchResult[] = [];
  let totalMatches = 0;

  for (const entry of pageMap.values()) {
    const pageHay = entry.fullText;
    if (!pageHay) continue;

    // Require all terms to appear somewhere on the page when multi-word query is entered
    const exactPage = countAndLocateMatches(pageHay, phraseRegex, 100);
    let pageMatchCount = exactPage.count;
    let isExactPhrase = exactPage.count > 0;
    let activeRegex = phraseRegex;

    if (!isExactPhrase && terms.length > 1) {
      const allTermsPresent = terms.every((t) => {
        const single = buildSearchRegex([t], caseSensitive, wholeWord);
        if (!single) return false;
        single.lastIndex = 0;
        return single.test(pageHay);
      });
      if (!allTermsPresent) continue;
      const termHits = countAndLocateMatches(pageHay, termsRegex, 100);
      pageMatchCount = termHits.count;
      activeRegex = termsRegex;
    }

    if (pageMatchCount === 0) continue;

    totalMatches += pageMatchCount;
    const studyPageLabel = getStudyPageInfo(entry.doc, entry.page).label;

    // Prefer paragraph-level hits so we can jump directly & flash the exact bbox
    const paraHits: DocumentSearchResult[] = [];
    for (const para of entry.paragraphs) {
      if (!para.text) continue;
      const pCheck = countAndLocateMatches(para.text, activeRegex, 30);
      if (pCheck.count === 0) continue;

      const { snippet, matchRanges } = buildSnippet(para.text, activeRegex);
      if (!snippet) continue;

      const exactBonus = isExactPhrase && countAndLocateMatches(para.text, phraseRegex, 1).count > 0 ? 50 : 0;
      const headingBonus = para.isHeading ? 12 : 0;
      paraHits.push({
        id: `${entry.docId}:${entry.page}:${para.id}`,
        docId: entry.docId,
        docTitle: entry.doc.title,
        page: entry.page,
        studyPageLabel,
        snippet,
        matchRanges,
        matchCount: pCheck.count,
        bbox: para.bbox,
        isHeading: para.isHeading,
        score: exactBonus + headingBonus + Math.min(25, pCheck.count * 4),
      });
    }

    if (paraHits.length > 0) {
      // Limit hits per page to keep huge repetitive pages readable while keeping top matches
      paraHits.sort((a, b) => b.score - a.score);
      for (const hit of paraHits.slice(0, 6)) {
        allMatches.push(hit);
      }
    } else {
      const { snippet, matchRanges } = buildSnippet(pageHay, activeRegex);
      if (!snippet) continue;
      allMatches.push({
        id: `${entry.docId}:${entry.page}:page`,
        docId: entry.docId,
        docTitle: entry.doc.title,
        page: entry.page,
        studyPageLabel,
        snippet,
        matchRanges,
        matchCount: pageMatchCount,
        score: (isExactPhrase ? 40 : 10) + Math.min(20, pageMatchCount * 2),
      });
    }
  }

  // Sort: current doc slightly preferred in "all" scope when score ties, then score desc, then page asc
  allMatches.sort((a, b) => {
    if (options.scope === 'all' && options.activeDocId) {
      const aActive = a.docId === options.activeDocId ? 1 : 0;
      const bActive = b.docId === options.activeDocId ? 1 : 0;
      if (Math.abs(a.score - b.score) <= 10 && aActive !== bActive) {
        return bActive - aActive;
      }
    }
    if (b.score !== a.score) return b.score - a.score;
    if (a.docTitle !== b.docTitle) return a.docTitle.localeCompare(b.docTitle);
    return a.page - b.page;
  });

  const truncated = allMatches.length > maxResults;
  return {
    results: allMatches.slice(0, maxResults),
    totalMatches,
    totalPagesSearched: pageMap.size,
    truncated,
  };
}
