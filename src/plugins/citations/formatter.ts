import type { HighlightRecord, LexiconDocument } from '../../db/schema';

export interface CitationMeta {
  author: string;
  year: string;
  title: string;
  journal: string;
  volume: string;
  pages: string;
  publisher: string;
  doi: string;
  url: string;
}

const STORAGE_KEY = 'lexicon-citations-v1';

export function cleanDocTitle(doc: LexiconDocument): string {
  return doc.title.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim() || doc.title;
}

export function defaultCitationMeta(doc: LexiconDocument): CitationMeta {
  return {
    author: '',
    year: String(new Date().getFullYear()),
    title: cleanDocTitle(doc),
    journal: '',
    volume: '',
    pages: doc.pageCount > 0 ? `1–${doc.pageCount}` : '',
    publisher: '',
    doi: '',
    url: '',
  };
}

export function loadCitationMeta(doc: LexiconDocument): CitationMeta {
  const base = defaultCitationMeta(doc);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const all = JSON.parse(raw) as Record<string, Partial<CitationMeta>>;
    const saved = all[doc.id];
    if (!saved) return base;
    return { ...base, ...saved };
  } catch {
    return base;
  }
}

export function saveCitationMeta(docId: string, meta: CitationMeta): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, CitationMeta>) : {};
    all[docId] = meta;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

function makeCiteKey(meta: CitationMeta): string {
  const last = (meta.author.split(/[,&;]/)[0] || 'anon')
    .trim()
    .split(/\s+/)
    .pop()
    ?.replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase() || 'ref';
  const yr = meta.year.replace(/[^0-9]/g, '') || 'nd';
  const word = (meta.title.split(/\s+/)[0] || 'doc').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return `${last}${yr}${word}`;
}

export function formatAPA(meta: CitationMeta): string {
  const author = meta.author.trim() || 'Author, A.';
  const year = meta.year.trim() || 'n.d.';
  const title = meta.title.trim() || 'Untitled Document';
  const parts: string[] = [`${author} (${year}).`];
  if (meta.journal.trim()) {
    parts.push(`${title}. ${meta.journal.trim()}${meta.volume.trim() ? `, ${meta.volume.trim()}` : ''}${meta.pages.trim() ? `, ${meta.pages.trim()}` : ''}.`);
  } else {
    parts.push(`${title}.${meta.publisher.trim() ? ` ${meta.publisher.trim()}.` : ''}`);
  }
  if (meta.doi.trim()) {
    const cleanDoi = meta.doi.replace(/^https?:\/\/doi\.org\//i, '').trim();
    parts.push(`https://doi.org/${cleanDoi}`);
  } else if (meta.url.trim()) {
    parts.push(meta.url.trim());
  }
  return parts.join(' ');
}

export function formatMLA(meta: CitationMeta): string {
  const author = meta.author.trim() || 'Author.';
  const title = meta.title.trim() || 'Untitled Document';
  const parts: string[] = [`${author.replace(/\.$/, '')}.`];
  if (meta.journal.trim()) {
    parts.push(`"${title}." ${meta.journal.trim()},`);
    if (meta.volume.trim()) parts.push(`vol. ${meta.volume.trim()},`);
    if (meta.year.trim()) parts.push(`${meta.year.trim()},`);
    if (meta.pages.trim()) parts.push(`pp. ${meta.pages.trim()}.`);
  } else {
    parts.push(`${title}.`);
    if (meta.publisher.trim()) parts.push(`${meta.publisher.trim()},`);
    if (meta.year.trim()) parts.push(`${meta.year.trim()}.`);
  }
  if (meta.doi.trim()) {
    const cleanDoi = meta.doi.replace(/^https?:\/\/doi\.org\//i, '').trim();
    parts.push(`https://doi.org/${cleanDoi}.`);
  } else if (meta.url.trim()) {
    parts.push(`${meta.url.trim()}.`);
  }
  return parts.join(' ');
}

export function formatBibTeX(meta: CitationMeta): string {
  const key = makeCiteKey(meta);
  const type = meta.journal.trim() ? 'article' : 'book';
  const fields: Array<[string, string]> = [
    ['title', meta.title.trim()],
    ['author', meta.author.trim()],
    ['year', meta.year.trim()],
    [type === 'article' ? 'journal' : 'publisher', type === 'article' ? meta.journal.trim() : meta.publisher.trim()],
    ['volume', meta.volume.trim()],
    ['pages', meta.pages.trim().replace(/–/g, '--')],
    ['doi', meta.doi.replace(/^https?:\/\/doi\.org\//i, '').trim()],
    ['url', meta.url.trim()],
  ];
  const lines = fields
    .filter(([, v]) => v.length > 0)
    .map(([k, v]) => `  ${k} = {${v}},`);
  return `@${type}{${key},\n${lines.join('\n')}\n}`;
}

export function formatCitedQuotes(
  highlights: HighlightRecord[],
  meta: CitationMeta,
  getPageLabel: (page: number) => string
): string {
  const shortAuthor =
    (meta.author.split(/[,&;]/)[0] || '').trim().split(/\s+/)[0] || meta.title.slice(0, 20);
  const year = meta.year.trim() || 'n.d.';
  return highlights
    .map((h) => {
      const p = getPageLabel(h.page);
      const quote = h.text.replace(/\s+/g, ' ').trim();
      const note = h.note.trim() ? `\n  Note: ${h.note.trim()}` : '';
      return `"${quote}" (${shortAuthor}, ${year}, p. ${p})${note}`;
    })
    .join('\n\n');
}
