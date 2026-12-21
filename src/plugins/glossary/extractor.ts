import type { PageTextRecord } from '../../db/schema';

export interface GlossaryEntry {
  key: string;
  kind: 'acronym' | 'definition';
  term: string;
  detail: string;
  count: number;
  firstPage: number;
  pages: number[];
}

const STOP_ACRONYMS = new Set([
  'THE', 'AND', 'FOR', 'NOT', 'BUT', 'ALL', 'ANY', 'ARE', 'CAN', 'HAS', 'HER',
  'HIS', 'HOW', 'ITS', 'LET', 'MAY', 'NEW', 'NOW', 'OLD', 'ONE', 'OUR', 'OUT',
  'OWN', 'SAY', 'SEE', 'SHE', 'TWO', 'USE', 'WAY', 'WHO', 'YOU', 'YES', 'NO',
  'ON', 'OR', 'IN', 'IS', 'IT', 'OF', 'TO', 'AT', 'BY', 'AS', 'AN', 'BE', 'DO',
  'GO', 'IF', 'SO', 'UP', 'US', 'WE', 'II', 'III', 'IV', 'VI', 'VII', 'VIII',
  'IX', 'XI', 'XII', 'FIG', 'TAB', 'EQ', 'REF', 'SEC', 'CH', 'PP', 'VS', 'ET',
  'AL', 'EG', 'IE', 'CF', 'ST', 'ND', 'RD', 'TH', 'AM', 'PM',
]);

function normalizeSpace(s: string): string {
  return s.replace(/-\s+/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Lightweight local extractor scanning already-indexed document pages.
 * Detects uppercase acronyms (plus inline expansions) and explicit definition sentences.
 */
export function extractGlossaryFromPages(pages: PageTextRecord[]): GlossaryEntry[] {
  const acronyms = new Map<string, GlossaryEntry>();
  const definitions = new Map<string, GlossaryEntry>();

  const sorted = [...pages].sort((a, b) => a.page - b.page);

  for (const page of sorted) {
    const text = normalizeSpace(page.fullText || '');
    if (!text) continue;

    // 1. Detect "Full Phrase (ACR)" expansions
    const expRe = /([A-Za-z][A-Za-z\-]+(?:\s+[A-Za-z][A-Za-z\-]+){1,6})\s*\(([A-Z][A-Z0-9\-]{1,7})\)/g;
    let em: RegExpExecArray | null;
    while ((em = expRe.exec(text)) !== null) {
      const phrase = em[1].trim();
      const acr = em[2].trim();
      if (STOP_ACRONYMS.has(acr) || /^\d+$/.test(acr)) continue;
      const existing = acronyms.get(acr);
      if (existing) {
        if (!existing.detail) existing.detail = phrase;
      } else {
        acronyms.set(acr, {
          key: `acr:${acr}`,
          kind: 'acronym',
          term: acr,
          detail: phrase,
          count: 0,
          firstPage: page.page,
          pages: [page.page],
        });
      }
    }

    // 2. Count all standalone acronyms
    const acrRe = /\b([A-Z][A-Z0-9\-]{1,7})\b/g;
    let am: RegExpExecArray | null;
    while ((am = acrRe.exec(text)) !== null) {
      const acr = am[1].trim();
      if (STOP_ACRONYMS.has(acr)) continue;
      if (/^[IVXLCDM]+$/.test(acr) && acr.length <= 4) continue;
      if (!/[A-Z]{2,}/.test(acr)) continue;
      const existing = acronyms.get(acr);
      if (existing) {
        existing.count += 1;
        if (existing.pages.length < 12 && !existing.pages.includes(page.page)) {
          existing.pages.push(page.page);
        }
      } else {
        acronyms.set(acr, {
          key: `acr:${acr}`,
          kind: 'acronym',
          term: acr,
          detail: '',
          count: 1,
          firstPage: page.page,
          pages: [page.page],
        });
      }
    }

    // 3. Detect explicit definition patterns
    const sentences = text.split(/(?<=[.!?])\s+/);
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (sentence.length < 24 || sentence.length > 260) continue;
      const dm = sentence.match(
        /^([A-Z][A-Za-z0-9\-\s]{2,42}?)\s+(?:is defined as|refers to|is the process of|is a type of|is known as|means)\s+(.+)$/i
      );
      if (!dm) continue;
      const term = dm[1].trim();
      const termKey = term.toLowerCase();
      if (term.split(/\s+/).length > 6 || definitions.has(termKey)) continue;
      definitions.set(termKey, {
        key: `def:${termKey}`,
        kind: 'definition',
        term,
        detail: sentence,
        count: 1,
        firstPage: page.page,
        pages: [page.page],
      });
    }
  }

  // Keep acronyms that either have an explicit expansion or appear >= 2 times
  const acrList = Array.from(acronyms.values())
    .filter((a) => a.detail.length > 0 || a.count >= 2)
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));

  const defList = Array.from(definitions.values()).sort((a, b) =>
    a.term.localeCompare(b.term)
  );

  return [...acrList, ...defList];
}

export function glossaryToMarkdown(docTitle: string, entries: GlossaryEntry[]): string {
  const lines = [`# Glossary — ${docTitle}`, ''];
  const acrs = entries.filter((e) => e.kind === 'acronym');
  const defs = entries.filter((e) => e.kind === 'definition');

  if (acrs.length > 0) {
    lines.push('## Acronyms', '');
    for (const a of acrs) {
      lines.push(
        `- **${a.term}**${a.detail ? ` — ${a.detail}` : ''} (p. ${a.firstPage}, ${a.count}×)`
      );
    }
    lines.push('');
  }
  if (defs.length > 0) {
    lines.push('## Definitions', '');
    for (const d of defs) {
      lines.push(`- **${d.term}**: ${d.detail} (p. ${d.firstPage})`);
    }
  }
  return lines.join('\n').trim();
}
