import {
  getStudyPageInfo,
  type LexiconDocument,
  type NormalizedRect,
  type PageTextData,
  type PageTextRecord,
  type TocItem,
} from '../../db/schema';

export interface DetectedHeading {
  id: string;
  title: string;
  page: number;
  printedPage?: number;
  level: 1 | 2 | 3;
  bbox?: NormalizedRect;
  reason: 'chapter' | 'numbered' | 'caps' | 'heading';
}

const MAJOR_RE = /^(?:part|chapter|ch\.|unit|module|section|appendix|references|bibliography|glossary|index|preface|foreword|introduction|conclusion)\b[\s:.\-–—IVXLCDM0-9]*.*$/i;
const NUMBERED_RE = /^(\d{1,2}(?:\.\d{1,2}){0,3})\s+([A-Z][^\n]{2,88})$/;
const IGNORE_RE = /^(?:table|tab\.|figure|fig\.|box|algorithm|page|p\.)\s+\d/i;

function normalizeHeading(raw: string): string {
  return raw
    .replace(/-\s+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[•·]+$/g, '')
    .trim();
}

function isLikelyAllCapsHeading(text: string): boolean {
  if (text.length < 4 || text.length > 72) return false;
  if (/[.!?]$/.test(text) || /[,;]$/.test(text)) return false;
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4) return false;
  const upper = text.replace(/[^A-Z]/g, '').length;
  const words = text.split(/\s+/).length;
  return words <= 9 && upper / letters.length >= 0.85;
}

function isLikelyTitleLine(text: string): boolean {
  if (text.length < 4 || text.length > 68) return false;
  if (/[.!?;,]$/.test(text)) return false;
  if (/^\d+$/.test(text)) return false;
  if (/http|www\.|@/i.test(text)) return false;
  const words = text.split(/\s+/);
  if (words.length < 1 || words.length > 8) return false;
  const alphaStart = /^[A-Z]/.test(text);
  if (!alphaStart) return false;
  // Require at least half of non-tiny words to be capitalized
  const substantial = words.filter((w) => w.length > 2);
  if (substantial.length === 0) return false;
  const caps = substantial.filter((w) => /^[A-Z]/.test(w)).length;
  return caps / substantial.length >= 0.65;
}

/**
 * Pure local heuristic heading detector for PDFs missing a built-in outline.
 * Filters running headers/footers that repeat verbatim across 3+ pages.
 */
export function detectHeadingsFromPages(
  doc: LexiconDocument,
  pages: Array<PageTextRecord | PageTextData>
): DetectedHeading[] {
  const sorted = [...pages].sort((a, b) => a.page - b.page);

  // 1. Identify running headers/footers repeating across multiple pages
  const freq = new Map<string, Set<number>>();
  for (const page of sorted) {
    for (const para of page.paragraphs ?? []) {
      const clean = normalizeHeading(para.text || '').toLowerCase();
      if (!clean || clean.length > 90) continue;
      let set = freq.get(clean);
      if (!set) {
        set = new Set();
        freq.set(clean, set);
      }
      set.add(page.page);
    }
  }

  const repeatedHeaders = new Set<string>();
  for (const [line, pageSet] of freq.entries()) {
    if (pageSet.size >= 3) repeatedHeaders.add(line);
  }

  const results: DetectedHeading[] = [];
  const seenKey = new Set<string>();

  for (const page of sorted) {
    for (const para of page.paragraphs ?? []) {
      const text = normalizeHeading(para.text || '');
      if (text.length < 3 || text.length > 92) continue;
      if (repeatedHeaders.has(text.toLowerCase())) continue;
      if (IGNORE_RE.test(text)) continue;

      let level: 1 | 2 | 3 | null = null;
      let reason: DetectedHeading['reason'] | null = null;

      if (MAJOR_RE.test(text) && text.length <= 80 && !/[.!?]$/.test(text)) {
        level = /^(?:section|unit|module)/i.test(text) ? 2 : 1;
        reason = 'chapter';
      } else {
        const nm = text.match(NUMBERED_RE);
        if (nm && !/[.!?]$/.test(nm[2])) {
          const dots = (nm[1].match(/\./g) ?? []).length;
          const numFirst = parseInt(nm[1].split('.')[0], 10);
          if (numFirst >= 1 && numFirst <= 40) {
            level = dots === 0 ? 1 : dots === 1 ? 2 : 3;
            reason = 'numbered';
          }
        } else if (para.isHeading && isLikelyTitleLine(text)) {
          level = para.bbox.y < 0.25 ? 1 : 2;
          reason = 'heading';
        } else if (isLikelyAllCapsHeading(text)) {
          level = 1;
          reason = 'caps';
        }
      }

      if (!level || !reason) continue;

      // Avoid duplicates on the same page
      const dedupeKey = `${page.page}:${text.toLowerCase()}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      const pInfo = getStudyPageInfo(doc, page.page);
      results.push({
        id: `auto-toc-${page.page}-${results.length}`,
        title: text,
        page: page.page,
        printedPage: pInfo.studyNum ?? undefined,
        level,
        bbox: para.bbox,
        reason,
      });
    }
  }

  return results;
}

export function headingsToTocItems(headings: DetectedHeading[]): TocItem[] {
  return headings.map((h) => ({
    id: `toc-auto-${h.page}-${Math.random().toString(36).slice(2, 8)}`,
    title: h.title,
    page: h.page,
    printedPage: h.printedPage,
    matchedByText: true,
    level: h.level,
    source: 'toc-page',
    bbox: h.bbox,
  }));
}

export function headingsToMarkdown(docTitle: string, headings: DetectedHeading[]): string {
  const lines = [`# Table of Contents — ${docTitle}`, ''];
  for (const h of headings) {
    const indent = '  '.repeat(h.level - 1);
    lines.push(`${indent}- ${h.title} (p. ${h.printedPage ?? h.page})`);
  }
  return lines.join('\n').trim();
}
