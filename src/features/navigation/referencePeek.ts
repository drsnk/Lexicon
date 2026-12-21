import type { PageTextData } from '../../db/schema';

export interface ReferencePeekHit {
  label: string;
  page: number;
  snippet: string;
}

const REF_PATTERN = /\b(?:fig(?:ure)?\.?\s*\d+(?:\.\d+)?|table\s*\d+(?:\.\d+)?|p{1,2}\.\s*\d+)\b/gi;

export function detectTextReferences(text: string): string[] {
  const seen = new Set<string>();
  const matches = text.match(REF_PATTERN) ?? [];
  for (const m of matches) {
    const clean = m.replace(/\s+/g, ' ').trim();
    if (clean) seen.add(clean);
  }
  return Array.from(seen).slice(0, 6);
}

/**
 * Find the best matching page snippet for an internal PDF reference such as
 * "Fig. 3.2", "Table 4", or "p. 120" using already-indexed local page data.
 */
export function resolveReferencePeek(
  refLabel: string,
  pages: PageTextData[]
): ReferencePeekHit | null {
  const clean = refLabel.trim().toLowerCase();
  if (!clean) return null;

  const pageMatch = clean.match(/^p{1,2}\.\s*(\d+)$/);
  if (pageMatch) {
    const targetNum = parseInt(pageMatch[1], 10);
    const pageObj = pages.find(
      (p) => p.studyPageNumber === targetNum || p.page === targetNum
    );
    if (pageObj) {
      return {
        label: refLabel,
        page: pageObj.page,
        snippet: (pageObj.fullText || '').slice(0, 180).trim(),
      };
    }
    return null;
  }

  const normalized = clean
    .replace(/^fig\.?\s*/, 'fig')
    .replace(/^figure\s*/, 'fig')
    .replace(/\s+/g, '');

  for (const page of pages) {
    const txt = page.fullText || '';
    const lower = txt.toLowerCase().replace(/figure\s+/g, 'fig').replace(/\s+/g, '');
    if (lower.includes(normalized)) {
      const idx = txt.toLowerCase().search(new RegExp(clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\s\+/g, '\\s+'), 'i'));
      const start = Math.max(0, (idx >= 0 ? idx : 0) - 40);
      return {
        label: refLabel,
        page: page.page,
        snippet: txt.slice(start, start + 190).replace(/\s+/g, ' ').trim(),
      };
    }
  }
  return null;
}
