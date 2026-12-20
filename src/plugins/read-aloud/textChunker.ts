/**
 * Cleans messy PDF-extracted text and splits it into natural sentence chunks.
 * - Rejoins hyphenated line breaks ("neuro-\nplasticity" -> "neuroplasticity")
 * - Normalizes whitespace and strips stray control chars
 * - Prevents Chrome's ~15s SpeechSynthesis cutoff on long passages
 * - Enables instant skip prev/next & seamless neural prefetching
 */
export function cleanPdfTextForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\u00ad/g, '') // soft hyphens
    .replace(/([A-Za-z])-\s*\r?\n\s*([A-Za-z])/g, '$1$2') // broken hyphenated words
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'vs',
  'etc',
  'fig',
  'eq',
  'ref',
  'no',
  'vol',
  'pp',
  'p',
  'ed',
  'al',
  'e.g',
  'i.e',
]);

export function splitIntoSentences(raw: string, maxChunkLen = 260): string[] {
  const clean = cleanPdfTextForSpeech(raw);
  if (!clean) return [];

  const tokens = clean.split(/(?<=[.!?])\s+/);
  const merged: string[] = [];

  for (const rawTok of tokens) {
    const tok = rawTok.trim();
    if (!tok) continue;

    if (merged.length > 0) {
      const prev = merged[merged.length - 1];
      const lastWordMatch = /([A-Za-z.]+)[.!?]$/.exec(prev);
      const lastWord = lastWordMatch ? lastWordMatch[1].toLowerCase() : '';
      if (ABBREVIATIONS.has(lastWord) || prev.length < 28) {
        if (prev.length + 1 + tok.length <= maxChunkLen) {
          merged[merged.length - 1] = `${prev} ${tok}`;
          continue;
        }
      }
    }

    if (tok.length <= maxChunkLen) {
      merged.push(tok);
    } else {
      // Split overly long sentences at clause boundaries (; : ,)
      const parts = tok.split(/(?<=[,;:])\s+/);
      let buf = '';
      for (const part of parts) {
        if (!buf) {
          buf = part;
        } else if (buf.length + 1 + part.length <= maxChunkLen) {
          buf = `${buf} ${part}`;
        } else {
          merged.push(buf);
          buf = part;
        }
      }
      if (buf) merged.push(buf);
    }
  }

  return merged;
}
