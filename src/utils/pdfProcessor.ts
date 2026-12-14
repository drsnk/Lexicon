import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  computeSha256,
  type ConceptEdge,
  type ConceptGraphData,
  type ConceptNode,
  type LexiconDocument,
  type NormalizedRect,
  type PageParagraph,
  type PageTextData,
  type TocItem,
} from '../db/schema';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
  'had', 'not', 'but', 'they', 'their', 'which', 'when', 'where', 'what', 'who', 'why', 'how',
  'can', 'could', 'will', 'would', 'should', 'into', 'than', 'then', 'also', 'more', 'most',
  'such', 'each', 'other', 'some', 'only', 'both', 'over', 'after', 'before', 'between',
  'through', 'during', 'under', 'within', 'without', 'while', 'about', 'because', 'page',
  'lexicon', 'local', 'first', 'academic', 'corpus', 'section', 'chapter', 'figure', 'table',
  'studies', 'study', 'using', 'based', 'often', 'many', 'being', 'these', 'those', 'there',
  'here', 'across', 'rather', 'instead', 'however', 'whereas', 'thus', 'therefore', 'since',
  'every', 'single', 'multiple', 'recent', 'modern', 'initial', 'long', 'term', 'short',
  'contents', 'subject', 'index', 'department', 'monograph', 'series', 'lecture', 'seminar',
  'compendium', 'reference', 'reader', 'according', 'compared', 'shows', 'shown', 'reveals',
  'acknowledgements', 'acknowledgments', 'preface', 'copyright', 'edition', 'dedication',
]);

interface RawTextBox {
  str: string;
  x: number;
  y: number; // top-down normalized 0..1
  w: number;
  h: number;
  fontSize: number;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingNumbering(text: string): string {
  return text
    .replace(/^(?:chapter|section|part|unit|module)\s+[0-9ivxlcdm]+[\s.:–—-]*/i, '')
    .replace(/^\d+(?:\.\d+)*\.?\s+/, '')
    .trim();
}

function extractLinesFromItems(items: RawTextBox[]) {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 0.008) return a.y - b.y;
    return a.x - b.x;
  });

  const sizes = sorted
    .map((i) => i.fontSize)
    .filter((s) => s > 0)
    .sort((a, b) => a - b);
  const medianFont = sizes.length > 0 ? sizes[Math.floor(sizes.length / 2)] : 11;

  interface TextLine {
    text: string;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    fontSize: number;
  }

  const lines: TextLine[] = [];
  for (const item of sorted) {
    const trimmed = item.str.trim();
    if (!trimmed) continue;
    if (item.y < 0.055 || item.y > 0.935) continue;

    const last = lines[lines.length - 1];
    const sameLine =
      last && Math.abs(item.y - last.y0) <= Math.max(0.011, last.fontSize / 900);
    if (sameLine) {
      const needsSpace =
        last.text.length > 0 && !last.text.endsWith('-') && item.x - last.x1 > 0.003;
      last.text = `${last.text}${needsSpace ? ' ' : ''}${trimmed}`;
      last.x0 = Math.min(last.x0, item.x);
      last.y0 = Math.min(last.y0, item.y);
      last.x1 = Math.max(last.x1, item.x + item.w);
      last.y1 = Math.max(last.y1, item.y + item.h);
      last.fontSize = Math.max(last.fontSize, item.fontSize);
    } else {
      lines.push({
        text: trimmed,
        x0: item.x,
        y0: item.y,
        x1: item.x + item.w,
        y1: item.y + item.h,
        fontSize: item.fontSize,
      });
    }
  }

  return { lines, medianFont };
}

function normalizeParagraphsFromItems(items: RawTextBox[], pageNum: number): PageParagraph[] {
  if (items.length === 0) return [];
  const { lines, medianFont } = extractLinesFromItems(items);

  const paragraphs: PageParagraph[] = [];
  let currentLines: typeof lines = [];

  const flushParagraph = () => {
    if (currentLines.length === 0) return;
    const text = currentLines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim();
    if (text.length < 3) {
      currentLines = [];
      return;
    }
    const x0 = Math.min(...currentLines.map((l) => l.x0));
    const y0 = Math.min(...currentLines.map((l) => l.y0));
    const x1 = Math.max(...currentLines.map((l) => l.x1));
    const y1 = Math.max(...currentLines.map((l) => l.y1));
    const maxFont = Math.max(...currentLines.map((l) => l.fontSize));
    const isHeading =
      (maxFont >= medianFont * 1.14 && text.length < 130) ||
      (/^(\d+(\.\d+)*\.?\s+|Chapter\s+\d+|Section\s+\d+)/i.test(text) && text.length < 110);

    const padX = 0.012;
    const padY = 0.008;
    const bbox: NormalizedRect = {
      x: clamp01(x0 - padX),
      y: clamp01(y0 - padY),
      w: clamp01(x1 - x0 + padX * 2),
      h: clamp01(y1 - y0 + padY * 2),
    };

    paragraphs.push({
      id: `p${pageNum}-b${paragraphs.length + 1}`,
      page: pageNum,
      text,
      bbox,
      isHeading,
    });
    currentLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (currentLines.length === 0) {
      currentLines.push(line);
      continue;
    }
    const prev = currentLines[currentLines.length - 1];
    const verticalGap = line.y0 - prev.y1;
    const prevHeight = Math.max(0.012, prev.y1 - prev.y0);
    const fontChange = Math.abs(line.fontSize - prev.fontSize) > 1.5;
    const startsNumberedHeading = /^(\d+(\.\d+)*\.?\s+[A-Z]|Chapter\s+\d+)/.test(line.text);
    const looksLikeTocLine = /\.{3,}\s*\d+\s*$/.test(line.text) || /\.{3,}\s*\d+\s*$/.test(prev.text);

    if (
      verticalGap > prevHeight * 0.95 ||
      fontChange ||
      startsNumberedHeading ||
      looksLikeTocLine
    ) {
      flushParagraph();
    }
    currentLines.push(line);
  }
  flushParagraph();

  return paragraphs;
}

function isTocPage(pageData: PageTextData, numPages: number): boolean {
  const rawLines = pageData.paragraphs.flatMap((p) =>
    p.text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  );
  if (rawLines.length === 0) return false;
  if (
    rawLines.some((l) =>
      /^(table\s+of\s+contents|detailed\s+contents|brief\s+contents|contents)$/i.test(l.trim())
    )
  ) {
    return true;
  }
  const dottedLines = rawLines.filter((l) =>
    /(\.{2,}|\s{2,})\s*\d{1,4}(\s*,\s*\d{1,4})*\s*$/.test(l)
  );
  return (
    pageData.page <= Math.ceil(numPages * 0.35) &&
    dottedLines.length >= 4 &&
    dottedLines.length / Math.max(1, rawLines.length) >= 0.45
  );
}

function isIndexPage(pageData: PageTextData, numPages: number): boolean {
  const rawLines = pageData.paragraphs.flatMap((p) =>
    p.text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  );
  if (rawLines.length === 0) return false;
  if (
    rawLines.some((l) =>
      /^(subject\s+index|topic\s+index|general\s+index|index)$/i.test(l.trim())
    )
  ) {
    return true;
  }
  const dottedLines = rawLines.filter((l) =>
    /(\.{2,}|\s{2,})\s*\d{1,4}(\s*,\s*\d{1,4})*\s*$/.test(l)
  );
  return (
    pageData.page > Math.ceil(numPages * 0.65) &&
    dottedLines.length >= 4 &&
    dottedLines.length / Math.max(1, rawLines.length) >= 0.45
  );
}

/**
 * Heuristically identifies front-matter pages (Cover / Title page, Copyright,
 * Acknowledgements, Dedication, Preface, Foreword, Table of Contents) that
 * should not be counted as study pages.
 */
function isHeuristicFrontMatterPage(pageData: PageTextData, numPages: number): boolean {
  if (isTocPage(pageData, numPages)) return true;

  const text = pageData.fullText.trim();
  const lower = text.toLowerCase();
  const headings = pageData.paragraphs
    .filter((p) => p.isHeading || p.text.length < 95)
    .map((p) => p.text.trim());

  const hasFrontHeading = headings.some((h) =>
    /^(acknowledg(e)?ments?|dedication|preface|foreword|contributors?|about\s+the\s+authors?|copyright|colophon|title\s+page|list\s+of\s+(figures|tables|abbreviations)|front\s+matter|editorial\s+board|publisher'?s\s+note|note\s+to\s+the\s+reader)$/i.test(
      h
    )
  );
  if (hasFrontHeading) return true;

  // Copyright / publication notice page
  if (
    /(all rights reserved|isbn[\s:-]*\d|library of congress|published by|first edition|second edition|third edition|copyright\s*©|©\s*\d{4})/i.test(
      lower
    ) &&
    text.length < 1400
  ) {
    return true;
  }

  // Sparse cover / title / half-title page at the beginning of a PDF
  const hasNumberedChapter = pageData.paragraphs.some(
    (p) => p.isHeading && /^(?:chapter\s+1\b|1\.\s+[A-Z]|introduction\b)/i.test(p.text.trim())
  );
  if (pageData.page <= 2 && !hasNumberedChapter && text.length < 520) {
    return true;
  }

  return false;
}

function findMatchingHeadingBbox(
  pages: PageTextData[],
  targetPage: number,
  title: string
): NormalizedRect | undefined {
  const pageData = pages.find((p) => p.page === targetPage);
  if (!pageData) return undefined;
  const cleanedTitle = normalizeForMatch(title);
  const strippedTitle = normalizeForMatch(stripLeadingNumbering(title));
  if (!cleanedTitle) return pageData.paragraphs[0]?.bbox;

  const words = (strippedTitle || cleanedTitle).split(' ').filter((w) => w.length > 2);
  let bestPara: PageParagraph | undefined;
  let bestScore = 0;

  for (const para of pageData.paragraphs) {
    const normPara = normalizeForMatch(para.text);
    if (normPara.includes(cleanedTitle) || (strippedTitle.length >= 4 && normPara.includes(strippedTitle))) {
      return para.bbox;
    }
    let hits = 0;
    for (const w of words) {
      if (normPara.includes(w)) hits += 1;
    }
    const score = words.length > 0 ? hits / words.length + (para.isHeading ? 0.3 : 0) : 0;
    if (score > bestScore) {
      bestScore = score;
      bestPara = para;
    }
  }

  return bestScore >= 0.45 ? bestPara?.bbox : pageData.paragraphs[0]?.bbox;
}

/**
 * Matches an outline/index title directly against the text of body PDF pages
 * to find the actual physical PDF sheet and heading bounding box.
 */
function matchTitleToPdfPage(
  pages: PageTextData[],
  title: string,
  excludePages: Set<number>,
  expectedPdfPage?: number
): { page: number; bbox?: NormalizedRect; score: number } | null {
  const normTitle = normalizeForMatch(title);
  const strippedTitle = normalizeForMatch(stripLeadingNumbering(title));
  const targetQuery = strippedTitle.length >= 4 ? strippedTitle : normTitle;
  if (targetQuery.length < 3) return null;

  const tokens = targetQuery
    .split(' ')
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  const fallbackTokens = targetQuery.split(' ').filter((w) => w.length > 1);
  const activeTokens = tokens.length > 0 ? tokens : fallbackTokens;

  let best: { page: number; bbox?: NormalizedRect; score: number } | null = null;

  for (const page of pages) {
    if (excludePages.has(page.page)) continue;

    for (const para of page.paragraphs) {
      const normPara = normalizeForMatch(para.text);
      if (!normPara) continue;

      let score = 0;
      const paraStripped = normalizeForMatch(stripLeadingNumbering(para.text));

      if (para.isHeading && (normPara === normTitle || paraStripped === targetQuery)) {
        score = 6.0;
      } else if (para.isHeading && (normPara.includes(normTitle) || (strippedTitle.length >= 5 && normPara.includes(strippedTitle)))) {
        score = 5.2;
      } else if (normPara.includes(normTitle)) {
        score = 3.2;
      } else if (strippedTitle.length >= 6 && normPara.includes(strippedTitle)) {
        score = 2.8;
      } else if (activeTokens.length > 0) {
        let hitCount = 0;
        for (const tok of activeTokens) {
          if (normPara.includes(tok)) hitCount += 1;
        }
        const ratio = hitCount / activeTokens.length;
        if (ratio >= 0.72) {
          score = (para.isHeading ? 3.8 : 2.0) * ratio;
        }
      }

      if (score <= 0) continue;

      // Mild proximity bonus when disambiguating terms appearing on multiple pages
      if (expectedPdfPage !== undefined) {
        const dist = Math.abs(page.page - expectedPdfPage);
        if (dist === 0) score += 0.45;
        else if (dist <= 2) score += 0.2;
      }

      if (!best || score > best.score) {
        best = { page: page.page, bbox: para.bbox, score };
      }
    }
  }

  return best && best.score >= 2.0 ? best : null;
}

interface RawParsedEntry {
  title: string;
  rawPrintedPage: number;
  level: number;
  source: 'toc-page' | 'index-page';
  sourceSheet: number;
  baseTerm?: string;
  multiPageCount?: number;
}

function parseRawTocOrIndexEntries(
  pageData: PageTextData,
  numPages: number,
  forceKind?: 'toc-page' | 'index-page'
): { kind: 'toc-page' | 'index-page' | null; entries: RawParsedEntry[] } {
  const rawLines = pageData.paragraphs.flatMap((p) =>
    p.text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  );
  if (rawLines.length === 0) return { kind: null, entries: [] };

  let detectedKind: 'toc-page' | 'index-page' | null = forceKind ?? null;
  if (!detectedKind) {
    if (isTocPage(pageData, numPages)) detectedKind = 'toc-page';
    else if (isIndexPage(pageData, numPages)) detectedKind = 'index-page';
  }
  if (!detectedKind) return { kind: null, entries: [] };

  const entries: RawParsedEntry[] = [];
  const seenKeys = new Set<string>();

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (
      /^(table\s+of\s+contents|detailed\s+contents|brief\s+contents|contents|subject\s+index|topic\s+index|general\s+index|index)$/i.test(
        line
      )
    ) {
      continue;
    }

    if (detectedKind === 'toc-page') {
      // Skip Roman-numeral front-matter lines in TOC (e.g. "Acknowledgements ...... ii")
      if (/\.{2,}\s*[ivxlcdm]+\s*$/i.test(line)) continue;

      const m = line.match(/^(.+?)(?:\s*\.{2,}\s*|\s{2,}|\s+)(\d{1,4})\s*$/);
      if (!m) continue;
      const title = m[1].replace(/[.\s\-–—]+$/, '').trim();
      const rawPage = parseInt(m[2], 10);
      if (title.length < 2 || title.length > 130 || Number.isNaN(rawPage)) continue;
      if (rawPage < 1 || rawPage > numPages) continue;

      // Skip entries pointing to front matter itself
      if (/^(title\s+page|acknowledg(e)?ments?|preface|foreword|copyright|dedication|table\s+of\s+contents|contents)$/i.test(title)) {
        continue;
      }

      const level = /^\d+\.\d+/.test(title) ? 2 : 1;
      const key = `toc:${title.toLowerCase()}:${rawPage}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      entries.push({
        title,
        rawPrintedPage: rawPage,
        level,
        source: 'toc-page',
        sourceSheet: pageData.page,
      });
    } else {
      const m = line.match(
        /^([A-Za-z0-9][A-Za-z0-9\s\-()/&':]{1,70}?)(?:\s*\.{2,}\s*|,\s+|\s{2,})((?:\d{1,4})(?:\s*[,–\-]\s*\d{1,4})*)\s*$/
      );
      if (!m) continue;
      const term = m[1].replace(/[.,\s\-]+$/, '').trim();
      if (term.length < 2 || /^\d+$/.test(term)) continue;

      const pageNums = m[2]
        .split(/[,–\-]/)
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= numPages);

      const uniquePages = Array.from(new Set(pageNums));
      for (const pNum of uniquePages) {
        const key = `idx:${term.toLowerCase()}:${pNum}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        entries.push({
          title: uniquePages.length > 1 ? `${term} (p. ${pNum})` : term,
          baseTerm: term,
          multiPageCount: uniquePages.length,
          rawPrintedPage: pNum,
          level: 1,
          source: 'index-page',
          sourceSheet: pageData.page,
        });
      }
    }
  }

  return { kind: detectedKind, entries };
}

function computeConsensusOffset(deltas: number[]): number {
  if (deltas.length === 0) return 0;
  const freq = new Map<number, number>();
  for (const d of deltas) {
    freq.set(d, (freq.get(d) ?? 0) + 1);
  }
  const ranked = Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return Math.max(0, ranked[0][0]);
}

/**
 * Aligns TOC / Index / native outline items by matching entry titles directly
 * against actual page text, calculates front-matter offset (skipping title pages,
 * copyright, acknowledgements, preface, TOC), and assigns logical study page numbers.
 */
export function alignOutlineAndStudyPages(
  rawPages: PageTextData[],
  nativeOutline: TocItem[] = []
): {
  pages: PageTextData[];
  toc: TocItem[];
  pageOffset: number;
  studyPageCount: number;
} {
  const numPages = rawPages.length;
  if (numPages === 0) {
    return { pages: [], toc: [], pageOffset: 0, studyPageCount: 0 };
  }

  const tocSheetSet = new Set<number>();
  const indexSheetSet = new Set<number>();
  const heuristicFrontSet = new Set<number>();

  // 1. Identify TOC pages, Index pages, and contiguous leading front-matter sheets
  const parsedRaw: RawParsedEntry[] = [];
  for (const page of rawPages) {
    if (isTocPage(page, numPages)) tocSheetSet.add(page.page);
    if (isIndexPage(page, numPages)) indexSheetSet.add(page.page);

    const parsed = parseRawTocOrIndexEntries(page, numPages);
    if (parsed.entries.length > 0) {
      parsedRaw.push(...parsed.entries);
    }
  }

  // Detect contiguous leading front-matter pages (Cover, Title, Copyright, Acknowledgements, Preface, TOC)
  const maxFrontScan = Math.min(numPages - 1, Math.max(6, Math.floor(numPages * 0.45)));
  let contiguousFrontCount = 0;
  for (let i = 0; i < maxFrontScan; i++) {
    const p = rawPages[i];
    if (isHeuristicFrontMatterPage(p, numPages)) {
      heuristicFrontSet.add(p.page);
      contiguousFrontCount = p.page;
    } else {
      break;
    }
  }

  // Exclude TOC sheets and detected front-matter sheets when matching chapter headings to body pages
  const excludeForTocMatch = new Set<number>([...tocSheetSet, ...heuristicFrontSet]);

  // 2. Match every TOC entry title directly against body page text to compute exact pageOffset
  const tocEntries = parsedRaw.filter((e) => e.source === 'toc-page');
  const indexEntries = parsedRaw.filter((e) => e.source === 'index-page');
  const deltas: number[] = [];
  const prelimMatches = new Map<RawParsedEntry, { page: number; bbox?: NormalizedRect; score: number }>();

  for (const entry of tocEntries) {
    // Allow matching "Subject Index" onto index pages, otherwise skip TOC & index pages
    const isSelfIndex = /^(subject\s+index|topic\s+index|index)$/i.test(entry.title.trim());
    const exclusions = isSelfIndex
      ? new Set<number>([...tocSheetSet, ...heuristicFrontSet])
      : new Set<number>([...excludeForTocMatch, ...indexSheetSet]);

    const match = matchTitleToPdfPage(rawPages, entry.title, exclusions);
    if (match && match.score >= 2.2) {
      prelimMatches.set(entry, match);
      const delta = match.page - entry.rawPrintedPage;
      if (delta >= 0 && delta < numPages) {
        deltas.push(delta);
      }
    }
  }

  // Determine front-matter offset: prefer text-matched consensus offset; fall back to heuristic front-matter count
  let pageOffset =
    deltas.length > 0 ? computeConsensusOffset(deltas) : contiguousFrontCount;

  // Guard: never skip all pages of a short document
  if (pageOffset >= numPages) {
    pageOffset = Math.max(0, numPages - 1);
  }

  // 3. Assign logical study page numbers (skipping front matter 1..pageOffset)
  let studyCounter = 0;
  const pages: PageTextData[] = rawPages.map((p) => {
    const isFront = p.page <= pageOffset;
    if (isFront) {
      return {
        ...p,
        isFrontMatter: true,
        studyPageNumber: null,
      };
    }
    studyCounter += 1;
    return {
      ...p,
      isFrontMatter: false,
      studyPageNumber: studyCounter,
    };
  });
  const studyPageCount = Math.max(1, studyCounter);

  const studyNumForPdfPage = (pdfPage: number): number => {
    const found = pages.find((p) => p.page === pdfPage);
    if (found && found.studyPageNumber != null) return found.studyPageNumber;
    return Math.max(1, pdfPage - pageOffset);
  };

  // 4. Resolve final TOC & Index items with verified physical PDF target page + logical printed/study page
  const resolvedToc: TocItem[] = [];
  const nonTocPages = new Set<number>([...tocSheetSet]);

  if (nativeOutline.length > 0) {
    for (const item of nativeOutline) {
      // Skip front-matter native bookmarks (Title, Acknowledgements, TOC)
      if (
        item.page <= pageOffset &&
        /^(cover|title\s+page|acknowledg(e)?ments?|preface|foreword|copyright|dedication|table\s+of\s+contents|contents)$/i.test(
          item.title.trim()
        )
      ) {
        continue;
      }
      const textMatch = matchTitleToPdfPage(
        pages,
        item.title,
        new Set<number>([...tocSheetSet, ...indexSheetSet]),
        item.page
      );
      const finalPdfPage =
        textMatch && textMatch.score >= 3.5
          ? textMatch.page
          : Math.max(1, Math.min(numPages, item.page));
      resolvedToc.push({
        ...item,
        page: finalPdfPage,
        printedPage: studyNumForPdfPage(finalPdfPage),
        matchedByText: Boolean(textMatch && textMatch.score >= 3.5),
        bbox:
          textMatch?.bbox ??
          item.bbox ??
          findMatchingHeadingBbox(pages, finalPdfPage, item.title),
      });
    }
  } else {
    for (let i = 0; i < tocEntries.length; i++) {
      const entry = tocEntries[i];
      const expectedPdfPage = Math.max(
        1,
        Math.min(numPages, entry.rawPrintedPage + pageOffset)
      );
      const prelim = prelimMatches.get(entry);
      const isSelfIndex = /^(subject\s+index|topic\s+index|index)$/i.test(entry.title.trim());

      // Re-run with expectedPdfPage hint so duplicate chapter mentions pick the true heading sheet
      const refined =
        matchTitleToPdfPage(
          pages,
          entry.title,
          isSelfIndex
            ? nonTocPages
            : new Set<number>([...tocSheetSet, ...indexSheetSet]),
          expectedPdfPage
        ) ?? prelim;

      const useMatch =
        refined &&
        (refined.score >= 3.6 || Math.abs(refined.page - expectedPdfPage) <= 2);

      const actualPdfPage = useMatch ? refined.page : expectedPdfPage;
      const logicalStudyPage = studyNumForPdfPage(actualPdfPage);

      resolvedToc.push({
        id: `toc-p${entry.sourceSheet}-${i}`,
        title: entry.title,
        page: actualPdfPage,
        printedPage: logicalStudyPage,
        matchedByText: Boolean(useMatch),
        level: entry.level,
        source: 'toc-page',
        bbox:
          (useMatch ? refined?.bbox : undefined) ??
          findMatchingHeadingBbox(pages, actualPdfPage, entry.title),
      });
    }
  }

  // Resolve Index entries with offset + term text verification
  for (let i = 0; i < indexEntries.length; i++) {
    const entry = indexEntries[i];
    const searchTerm = entry.baseTerm ?? entry.title;
    const expectedPdfPage = Math.max(
      1,
      Math.min(numPages, entry.rawPrintedPage + pageOffset)
    );

    const expectedPageObj = pages.find((p) => p.page === expectedPdfPage);
    const termInExpected =
      expectedPageObj &&
      normalizeForMatch(expectedPageObj.fullText).includes(normalizeForMatch(searchTerm));

    let actualPdfPage = expectedPdfPage;
    let matchedByText = Boolean(termInExpected);
    let bbox = findMatchingHeadingBbox(pages, expectedPdfPage, searchTerm);

    if (!termInExpected) {
      const fallbackMatch = matchTitleToPdfPage(
        pages,
        searchTerm,
        new Set<number>([...tocSheetSet, ...indexSheetSet]),
        expectedPdfPage
      );
      if (fallbackMatch) {
        actualPdfPage = fallbackMatch.page;
        bbox = fallbackMatch.bbox;
        matchedByText = true;
      }
    }

    const logicalStudyPage = studyNumForPdfPage(actualPdfPage);
    resolvedToc.push({
      id: `idx-p${entry.sourceSheet}-${i}`,
      title:
        entry.multiPageCount && entry.multiPageCount > 1
          ? `${searchTerm} (p. ${logicalStudyPage})`
          : searchTerm,
      page: actualPdfPage,
      printedPage: logicalStudyPage,
      matchedByText,
      level: 1,
      source: 'index-page',
      bbox,
    });
  }

  return {
    pages,
    toc: resolvedToc,
    pageOffset,
    studyPageCount,
  };
}

/**
 * Parses Table of Contents or Index lines from a specific page (e.g. manual "Scan TOC/Index" action)
 * and resolves every entry by text-matching against the document's body pages.
 */
export function parseTocOrIndexFromPage(
  pageData: PageTextData,
  allPages: PageTextData[],
  numPages: number,
  forceKind?: 'toc-page' | 'index-page'
): TocItem[] {
  const { entries } = parseRawTocOrIndexEntries(pageData, numPages, forceKind);
  if (entries.length === 0) return [];

  const excludePages = new Set<number>([pageData.page]);
  const deltas: number[] = [];
  for (const e of entries) {
    const match = matchTitleToPdfPage(allPages, e.baseTerm ?? e.title, excludePages);
    if (match && match.score >= 2.2) {
      const d = match.page - e.rawPrintedPage;
      if (d >= 0 && d < numPages) deltas.push(d);
    }
  }
  const offset = computeConsensusOffset(deltas);

  return entries.map((entry, idx) => {
    const expectedPdfPage = Math.max(1, Math.min(numPages, entry.rawPrintedPage + offset));
    const match = matchTitleToPdfPage(
      allPages,
      entry.baseTerm ?? entry.title,
      excludePages,
      expectedPdfPage
    );
    const actualPdfPage = match && match.score >= 2.6 ? match.page : expectedPdfPage;
    const targetPageData = allPages.find((p) => p.page === actualPdfPage);
    const printedPage =
      targetPageData?.studyPageNumber ?? Math.max(1, actualPdfPage - offset);

    return {
      id: `${entry.source === 'toc-page' ? 'toc' : 'idx'}-manual-${pageData.page}-${idx}`,
      title: entry.title,
      page: actualPdfPage,
      printedPage,
      matchedByText: Boolean(match && match.score >= 2.6),
      level: entry.level,
      source: entry.source,
      bbox: match?.bbox ?? findMatchingHeadingBbox(allPages, actualPdfPage, entry.baseTerm ?? entry.title),
    };
  });
}

/**
 * Backwards-compatible outline extractor returning text-matched TOC/Index items.
 */
export function extractTocAndIndexOutline(
  pages: PageTextData[],
  nativeOutline: TocItem[]
): TocItem[] {
  return alignOutlineAndStudyPages(pages, nativeOutline).toc;
}

/**
 * Full-PDF concept graph extractor: scans EVERY study page and paragraph across
 * all supplied documents without dropping topics or co-occurrence links.
 */
export function buildConceptGraphFromDocs(
  docs: Array<{ id: string; title: string; pages: PageTextData[] }>
): ConceptGraphData {
  interface TermOcc {
    label: string;
    pages: Map<
      string,
      { docId: string; docTitle: string; page: number; paragraphId: string; bbox: NormalizedRect }
    >;
    count: number;
  }

  const termMap = new Map<string, TermOcc>();
  const paragraphRecords: Array<{
    docId: string;
    page: number;
    bbox: NormalizedRect;
    terms: string[];
  }> = [];
  const pageRecords = new Map<
    string,
    { docId: string; page: number; bbox: NormalizedRect; terms: Set<string> }
  >();

  const normalizeLabel = (raw: string) =>
    raw
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .map((w) => {
        if (w.length <= 4 && /[A-Z]{2,}/.test(w)) return w;
        if (/^[a-z]+[A-Z]/.test(w)) return w; // preserve dlPFC, mRNA, pH
        return w[0] ? w[0].toUpperCase() + w.slice(1) : w;
      })
      .join(' ');

  const registerTerm = (
    raw: string,
    docId: string,
    docTitle: string,
    page: number,
    paragraphId: string,
    bbox: NormalizedRect
  ): string | null => {
    const cleaned = raw
      .replace(/^[\d.\s\-–—]+/, '')
      .replace(/[^A-Za-z0-9\-\s()]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length < 3 || cleaned.length > 44) return null;
    const words = cleaned.split(' ').filter(Boolean);
    if (words.length === 0 || words.length > 4) return null;
    if (words.every((w) => STOP_WORDS.has(w.toLowerCase()) || w.length <= 2)) return null;
    if (STOP_WORDS.has(cleaned.toLowerCase())) return null;
    if (/^\d+$/.test(cleaned)) return null;
    if (
      /^(table of contents|subject index|page \d+|lexicon|active|during|when|after|before|because|effective|empirical|modern|crucially|repeated|passive|combining|across|unlike|within|providing|acknowledgements|preface|copyright|edition)$/i.test(
        cleaned
      )
    ) {
      return null;
    }

    const key = cleaned.toLowerCase();
    const occKey = `${docId}:${page}:${paragraphId}`;
    const existing = termMap.get(key);
    if (existing) {
      existing.count += 1;
      if (!existing.pages.has(occKey)) {
        existing.pages.set(occKey, { docId, docTitle, page, paragraphId, bbox });
      }
    } else {
      const pages = new Map<
        string,
        { docId: string; docTitle: string; page: number; paragraphId: string; bbox: NormalizedRect }
      >();
      pages.set(occKey, { docId, docTitle, page, paragraphId, bbox });
      termMap.set(key, {
        label: normalizeLabel(cleaned),
        pages,
        count: 1,
      });
    }
    return key;
  };

  for (const doc of docs) {
    for (const page of doc.pages) {
      // Skip front-matter cover/acknowledgements/TOC pages so the concept graph reflects study material
      if (page.isFrontMatter) continue;

      const pKey = `${doc.id}:${page.page}`;
      const pageEntry = {
        docId: doc.id,
        page: page.page,
        bbox: page.paragraphs[0]?.bbox ?? { x: 0.08, y: 0.12, w: 0.84, h: 0.2 },
        terms: new Set<string>(),
      };

      const isTocOrIdx = page.paragraphs.some((p) =>
        /^(table\s+of\s+contents|contents|subject\s+index|index)$/i.test(p.text.trim())
      );

      for (const para of page.paragraphs) {
        if (para.text.length < 16) continue;
        if (isTocOrIdx && /\.{3,}\s*\d+/.test(para.text)) continue;

        const foundKeys = new Set<string>();

        const acronymDefRegex =
          /\b([A-Z][a-zA-Z0-9\-]+(?:\s+[A-Z][a-zA-Z0-9\-]+){0,3})\s*\(([A-Za-z0-9\-]{2,8})\)/g;
        let match: RegExpExecArray | null;
        while ((match = acronymDefRegex.exec(para.text)) !== null) {
          const k = registerTerm(
            `${match[1]} (${match[2]})`,
            doc.id,
            doc.title,
            page.page,
            para.id,
            para.bbox
          );
          if (k) foundKeys.add(k);
        }

        const phraseRegex =
          /\b([A-Z][a-zA-Z0-9\-]+(?:\s+(?:of|and|for)?\s*[A-Z][a-zA-Z0-9\-]+){1,2})\b/g;
        while ((match = phraseRegex.exec(para.text)) !== null) {
          const phrase = match[1].replace(/\s+(?:of|and|for)\s+$/i, '').trim();
          const k = registerTerm(phrase, doc.id, doc.title, page.page, para.id, para.bbox);
          if (k) foundKeys.add(k);
        }

        const tokenRegex = /\b([A-Z]{2,}(?:-\d+)?|[a-z]{1,3}[A-Z]{2,}|[A-Z][a-z]{6,})\b/g;
        while ((match = tokenRegex.exec(para.text)) !== null) {
          const k = registerTerm(match[1], doc.id, doc.title, page.page, para.id, para.bbox);
          if (k) foundKeys.add(k);
        }

        if (para.isHeading && para.text.length <= 90) {
          const cleanHeading = para.text.replace(/^\d+(\.\d+)*\.?\s*/, '').trim();
          for (const part of cleanHeading.split(/\s+and\s+|:\s+/i)) {
            const k = registerTerm(part, doc.id, doc.title, page.page, para.id, para.bbox);
            if (k) foundKeys.add(k);
          }
        }

        if (foundKeys.size > 0) {
          const termArr = Array.from(foundKeys);
          paragraphRecords.push({
            docId: doc.id,
            page: page.page,
            bbox: para.bbox,
            terms: termArr,
          });
          for (const t of termArr) pageEntry.terms.add(t);
        }
      }

      if (pageEntry.terms.size > 0) {
        pageRecords.set(pKey, pageEntry);
      }
    }
  }

  const allEntries = Array.from(termMap.entries()).filter(([, data]) => {
    return data.label.includes(' ') || /[A-Z]{2,}/.test(data.label) || data.count >= 1;
  });

  allEntries.sort((a, b) => {
    const scoreA = a[1].pages.size * 3 + a[1].count;
    const scoreB = b[1].pages.size * 3 + b[1].count;
    return scoreB - scoreA || a[1].label.localeCompare(b[1].label);
  });

  const selectedIds = new Set(allEntries.map(([id]) => id));
  const nodes: ConceptNode[] = allEntries.map(([id, data]) => {
    const perPage = new Map<
      string,
      { docId: string; docTitle: string; page: number; paragraphId: string; bbox: NormalizedRect }
    >();
    for (const occ of data.pages.values()) {
      const pk = `${occ.docId}:${occ.page}`;
      if (!perPage.has(pk)) perPage.set(pk, occ);
    }
    return {
      id,
      label: data.label,
      weight: data.count,
      pages: Array.from(perPage.values()).sort(
        (a, b) => a.docTitle.localeCompare(b.docTitle) || a.page - b.page
      ),
    };
  });

  const edgeMap = new Map<string, ConceptEdge>();

  const addLink = (
    aRaw: string,
    bRaw: string,
    deltaWeight: number,
    docId: string,
    page: number,
    bbox: NormalizedRect
  ) => {
    if (aRaw === bRaw || !selectedIds.has(aRaw) || !selectedIds.has(bRaw)) return;
    const [a, b] = aRaw < bRaw ? [aRaw, bRaw] : [bRaw, aRaw];
    const key = `${a}__${b}`;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.weight += deltaWeight;
      if (!existing.sharedPages.some((p) => p.docId === docId && p.page === page)) {
        existing.sharedPages.push({ docId, page, bbox });
      }
    } else {
      edgeMap.set(key, {
        source: a,
        target: b,
        weight: deltaWeight,
        sharedPages: [{ docId, page, bbox }],
      });
    }
  };

  for (const pt of paragraphRecords) {
    const active = pt.terms.filter((t) => selectedIds.has(t));
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        addLink(active[i], active[j], 2, pt.docId, pt.page, pt.bbox);
      }
    }
  }

  for (const pRec of pageRecords.values()) {
    const active = Array.from(pRec.terms).filter((t) => selectedIds.has(t));
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        addLink(active[i], active[j], 1, pRec.docId, pRec.page, pRec.bbox);
      }
    }
  }

  const edges = Array.from(edgeMap.values()).sort((a, b) => b.weight - a.weight);

  return { nodes, edges };
}

export async function parsePdfDocument(
  buffer: ArrayBuffer,
  meta: { fileName: string; title?: string; folder?: string }
): Promise<LexiconDocument> {
  const id = await computeSha256(buffer);
  const dataCopy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdf = await loadingTask.promise;

  let docTitle =
    meta.title?.trim() || meta.fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
  try {
    const metadata = await pdf.getMetadata();
    const infoTitle = (metadata?.info as Record<string, unknown> | undefined)?.Title;
    if (typeof infoTitle === 'string' && infoTitle.trim().length > 2 && !meta.title) {
      docTitle = infoTitle.trim();
    }
  } catch {
    // fallback to file name
  }

  const rawPages: PageTextData[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    const rawItems: RawTextBox[] = [];
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const tx = item.transform;
      const fontSize = Math.hypot(tx[0], tx[1]) || Math.abs(tx[3]) || 11;
      const x = clamp01(tx[4] / viewport.width);
      const topY = viewport.height - tx[5] - fontSize;
      const y = clamp01(topY / viewport.height);
      const w = clamp01((item.width || item.str.length * fontSize * 0.5) / viewport.width);
      const h = clamp01((fontSize * 1.25) / viewport.height);
      rawItems.push({ str: item.str, x, y, w, h, fontSize });
    }

    const paragraphs = normalizeParagraphsFromItems(rawItems, pageNum);
    const fullText = paragraphs.map((p) => p.text).join('\n\n');

    rawPages.push({
      page: pageNum,
      width: viewport.width,
      height: viewport.height,
      fullText,
      paragraphs,
    });
  }

  // Extract native PDF bookmarks / outline if embedded
  const nativeOutline: TocItem[] = [];
  try {
    const outline = await pdf.getOutline();
    if (outline && outline.length > 0) {
      const walkOutline = async (
        items: Awaited<ReturnType<typeof pdf.getOutline>>,
        level: number
      ) => {
        if (!items) return;
        for (const item of items) {
          let pageNum = 1;
          try {
            if (typeof item.dest === 'string') {
              const dest = await pdf.getDestination(item.dest);
              if (dest && dest[0]) {
                pageNum = (await pdf.getPageIndex(dest[0])) + 1;
              }
            } else if (Array.isArray(item.dest) && item.dest[0]) {
              pageNum = (await pdf.getPageIndex(item.dest[0])) + 1;
            }
          } catch {
            pageNum = 1;
          }
          nativeOutline.push({
            id: `outline-${nativeOutline.length}`,
            title: item.title,
            page: Math.max(1, Math.min(pdf.numPages, pageNum)),
            level,
            source: 'pdf-outline',
          });
          if (item.items && item.items.length > 0) {
            await walkOutline(item.items, level + 1);
          }
        }
      };
      await walkOutline(outline, 1);
    }
  } catch {
    // ignore outline errors
  }

  // Align outline by matching text on body pages + skip front matter from study page numbering
  const aligned = alignOutlineAndStudyPages(rawPages, nativeOutline);

  // Full-PDF Concept Graph across all study pages without dropping topics or links
  const concepts = buildConceptGraphFromDocs([{ id, title: docTitle, pages: aligned.pages }]);
  await loadingTask.destroy();

  const firstStudySheet = aligned.pages.find((p) => !p.isFrontMatter)?.page ?? 1;

  return {
    id,
    title: docTitle,
    fileName: meta.fileName,
    folder: meta.folder?.trim() || 'Default Course',
    pageCount: aligned.pages.length,
    pageOffset: aligned.pageOffset,
    studyPageCount: aligned.studyPageCount,
    sizeBytes: buffer.byteLength,
    addedAt: Date.now(),
    lastOpenedAt: Date.now(),
    lastPage: firstStudySheet,
    pdfData: buffer,
    toc: aligned.toc,
    pages: aligned.pages,
    concepts,
  };
}
