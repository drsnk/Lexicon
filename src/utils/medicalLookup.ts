import bundledDictionary from '../data/medicalDictionary.json';

export interface MedicalDictionaryEntry {
  term: string;
  aliases?: string[];
  category: string;
  definition: string;
  keyFact?: string;
  etymology?: string;
  related?: string[];
}

export interface MorphemePart {
  affix: string;
  meaning: string;
  kind: 'prefix' | 'root' | 'suffix';
}

export interface MedicalLookupResult {
  query: string;
  matchType: 'exact' | 'alias' | 'phrase' | 'morpheme' | 'fuzzy';
  matchedToken: string;
  entry: MedicalDictionaryEntry;
  morphemeParts?: MorphemePart[];
}

const CUSTOM_DICT_KEY = 'lexicon-custom-med-dict-v1';

const PREFIXES: Array<[string, string]> = [
  ['hyper', 'excessive / high'],
  ['hypo', 'deficient / low'],
  ['brady', 'slow'],
  ['tachy', 'fast'],
  ['poly', 'many / excessive'],
  ['oligo', 'scanty / few'],
  ['peri', 'around'],
  ['endo', 'within / inner'],
  ['epi', 'upon / outer'],
  ['para', 'beside / abnormal'],
  ['meta', 'change / beyond'],
  ['pseudo', 'false'],
  ['auto', 'self'],
  ['macro', 'large'],
  ['micro', 'small'],
  ['normo', 'normal'],
  ['pan', 'all / entire'],
  ['dys', 'difficult / abnormal'],
  ['sub', 'under / below'],
  ['trans', 'across'],
  ['intra', 'inside'],
  ['inter', 'between'],
  ['anti', 'against'],
  ['neo', 'new'],
  ['an', 'without / lack of'],
];

const SUFFIXES: Array<[string, string]> = [
  ['sclerosis', 'hardening'],
  ['stenosis', 'narrowing'],
  ['malacia', 'softening'],
  ['cytosis', 'increase in cells'],
  ['megaly', 'enlargement'],
  ['ectomy', 'surgical removal'],
  ['ostomy', 'surgical opening'],
  ['otomy', 'surgical incision'],
  ['plasty', 'surgical repair'],
  ['scopy', 'visual examination'],
  ['pathy', 'disease / disorder'],
  ['penia', 'deficiency / low count'],
  ['plasia', 'formation / growth'],
  ['trophy', 'nourishment / growth'],
  ['genesis', 'origin / production'],
  ['lysis', 'breakdown / destruction'],
  ['rrhage', 'excessive bleeding'],
  ['rrhea', 'excessive flow / discharge'],
  ['algia', 'pain'],
  ['itis', 'inflammation'],
  ['emia', 'blood condition'],
  ['uria', 'urine condition'],
  ['osis', 'abnormal condition / increase'],
  ['oma', 'tumor / mass'],
  ['ia', 'condition / state'],
];

const ROOTS: Array<[string, string]> = [
  ['encephal', 'brain'],
  ['cholecyst', 'gallbladder'],
  ['pancreat', 'pancreas'],
  ['cardi', 'heart'],
  ['hepat', 'liver'],
  ['nephr', 'kidney'],
  ['pneumon', 'lung'],
  ['pneum', 'lung / air'],
  ['hemat', 'blood'],
  ['hem', 'blood'],
  ['thromb', 'clot / platelet'],
  ['leuk', 'white blood cell'],
  ['erythr', 'red blood cell'],
  ['lymph', 'lymph'],
  ['oste', 'bone'],
  ['arthr', 'joint'],
  ['myo', 'muscle'],
  ['gastr', 'stomach'],
  ['enter', 'intestine'],
  ['colon', 'colon'],
  ['splen', 'spleen'],
  ['mening', 'meninges'],
  ['neur', 'nerve'],
  ['dermat', 'skin'],
  ['vascul', 'blood vessel'],
  ['angi', 'vessel'],
  ['aden', 'gland'],
  ['lip', 'lipid / fat'],
  ['glyc', 'glucose / sugar'],
  ['kal', 'potassium'],
  ['natr', 'sodium'],
  ['calc', 'calcium'],
  ['capn', 'carbon dioxide'],
  ['pnea', 'breathing'],
  ['ox', 'oxygen'],
  ['ur', 'urea / urine'],
  ['py', 'pus'],
  ['cyt', 'cell'],
  ['fibr', 'fiber'],
  ['coagul', 'clotting'],
  ['chole', 'bile'],
  ['cyst', 'bladder / sac'],
  ['kines', 'movement'],
  ['phag', 'eating / engulfing'],
  ['pleg', 'paralysis'],
  ['pares', 'weakness'],
];

interface LookupIndex {
  exactMap: Map<string, { entry: MedicalDictionaryEntry; matchType: 'exact' | 'alias' }>;
  allKeysSorted: Array<{ key: string; entry: MedicalDictionaryEntry; matchType: 'exact' | 'alias' }>;
  entries: MedicalDictionaryEntry[];
}

let cachedIndex: LookupIndex | null = null;

export function normalizeMedicalQuery(raw: string): string {
  return raw
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    .replace(/\u00AD/g, '')
    .replace(/-\s+/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d]/g, "'")
    .replace(/'s\b/g, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadCustomEntries(): MedicalDictionaryEntry[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DICT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is MedicalDictionaryEntry =>
        Boolean(e && typeof e.term === 'string' && typeof e.definition === 'string')
    );
  } catch {
    return [];
  }
}

function buildIndex(): LookupIndex {
  const exactMap = new Map<string, { entry: MedicalDictionaryEntry; matchType: 'exact' | 'alias' }>();
  const combined: MedicalDictionaryEntry[] = [
    ...(bundledDictionary as MedicalDictionaryEntry[]),
    ...loadCustomEntries(),
  ];

  for (const entry of combined) {
    const termKey = normalizeMedicalQuery(entry.term);
    if (termKey) {
      exactMap.set(termKey, { entry, matchType: 'exact' });
    }
    for (const alias of entry.aliases ?? []) {
      const aliasKey = normalizeMedicalQuery(alias);
      if (aliasKey && !exactMap.has(aliasKey)) {
        exactMap.set(aliasKey, { entry, matchType: 'alias' });
      }
    }
  }

  const allKeysSorted = Array.from(exactMap.entries())
    .map(([key, val]) => ({ key, ...val }))
    // Match longer, more specific phrases first during in-selection scanning
    .sort((a, b) => b.key.length - a.key.length);

  return { exactMap, allKeysSorted, entries: combined };
}

function getIndex(): LookupIndex {
  if (!cachedIndex) {
    cachedIndex = buildIndex();
  }
  return cachedIndex;
}

export function getMedicalDictionarySize(): number {
  return getIndex().entries.length;
}

export function invalidateMedicalLookupCache(): void {
  cachedIndex = null;
}

export function getCustomMedicalEntries(): MedicalDictionaryEntry[] {
  return loadCustomEntries();
}

export function isCustomMedicalTerm(term: string): boolean {
  const key = normalizeMedicalQuery(term);
  return loadCustomEntries().some((e) => normalizeMedicalQuery(e.term) === key);
}

export function saveCustomMedicalEntry(entry: MedicalDictionaryEntry): boolean {
  return importCustomMedicalEntries([entry]) > 0;
}

export function deleteCustomMedicalEntry(term: string): boolean {
  const targetKey = normalizeMedicalQuery(term);
  if (!targetKey) return false;
  try {
    const existing = loadCustomEntries();
    const filtered = existing.filter((e) => normalizeMedicalQuery(e.term) !== targetKey);
    if (filtered.length === existing.length) return false;
    window.localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify(filtered));
    invalidateMedicalLookupCache();
    return true;
  } catch {
    return false;
  }
}

export function importCustomMedicalEntries(entries: MedicalDictionaryEntry[]): number {
  const clean = entries.filter(
    (e) =>
      e &&
      typeof e.term === 'string' &&
      e.term.trim() &&
      typeof e.definition === 'string' &&
      e.definition.trim()
  );
  if (clean.length === 0) return 0;
  try {
    const existing = loadCustomEntries();
    const byTerm = new Map<string, MedicalDictionaryEntry>();
    for (const e of existing) byTerm.set(normalizeMedicalQuery(e.term), e);
    for (const e of clean) {
      byTerm.set(normalizeMedicalQuery(e.term), {
        term: e.term.trim(),
        aliases: Array.isArray(e.aliases) ? e.aliases.filter((a) => typeof a === 'string') : [],
        category: typeof e.category === 'string' && e.category.trim() ? e.category.trim() : 'Custom',
        definition: e.definition.trim(),
        keyFact: typeof e.keyFact === 'string' && e.keyFact.trim() ? e.keyFact.trim() : undefined,
        etymology: typeof e.etymology === 'string' && e.etymology.trim() ? e.etymology.trim() : undefined,
        related: Array.isArray(e.related) ? e.related.filter((r) => typeof r === 'string') : undefined,
      });
    }
    window.localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify(Array.from(byTerm.values())));
    invalidateMedicalLookupCache();
    return clean.length;
  } catch {
    return 0;
  }
}

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  const prev = new Array<number>(lenB + 1);
  const curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;
  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j++) prev[j] = curr[j];
  }
  return prev[lenB];
}

function tryStemVariants(word: string, index: LookupIndex) {
  const candidates: string[] = [];
  if (word.endsWith('es') && word.length > 4) candidates.push(word.slice(0, -2));
  if (word.endsWith('s') && word.length > 3) candidates.push(word.slice(0, -1));
  if (word.endsWith('ic') && word.length > 4) candidates.push(`${word.slice(0, -2)}ia`);
  if (word.endsWith('ae') && word.length > 4) candidates.push(`${word.slice(0, -2)}a`);
  for (const c of candidates) {
    const hit = index.exactMap.get(c);
    if (hit) return { key: c, ...hit };
  }
  return null;
}

function analyzeMedicalMorphemes(word: string): { parts: MorphemePart[]; summary: string } | null {
  if (!/^[a-z]{6,32}$/.test(word)) return null;
  let remaining = word;
  const parts: MorphemePart[] = [];

  for (const [prefix, meaning] of PREFIXES) {
    if (remaining.startsWith(prefix) && remaining.length - prefix.length >= 4) {
      parts.push({ affix: `${prefix}-`, meaning, kind: 'prefix' });
      remaining = remaining.slice(prefix.length);
      break;
    }
  }

  let matchedSuffix: MorphemePart | null = null;
  for (const [suffix, meaning] of SUFFIXES) {
    if (remaining.endsWith(suffix) && remaining.length - suffix.length >= 3) {
      matchedSuffix = { affix: `-${suffix}`, meaning, kind: 'suffix' };
      remaining = remaining.slice(0, -suffix.length);
      break;
    }
  }

  let matchedRoot = false;
  for (const [root, meaning] of ROOTS) {
    if (remaining.includes(root)) {
      parts.push({ affix: root, meaning, kind: 'root' });
      matchedRoot = true;
      break;
    }
  }

  if (matchedSuffix) parts.push(matchedSuffix);
  if (!matchedRoot || parts.length < 2) return null;

  const summary = parts
    .map((p) => p.meaning.split('/')[0].trim())
    .join(' · ');
  return { parts, summary };
}

/**
 * Synchronous, zero-network, zero-AI lookup against the bundled medical JSON dictionary
 * (with exact, alias, stem, short-phrase, and medical morpheme fallback).
 */
export function lookupMedicalTerm(rawSelection: string): MedicalLookupResult | null {
  const query = normalizeMedicalQuery(rawSelection);
  if (!query || query.length < 2) return null;

  const words = query.split(' ');
  // Keep lookups crisp and avoid scanning long paragraphs
  if (words.length > 8) return null;

  const index = getIndex();

  // 1. Exact term or alias hit (O(1))
  const direct = index.exactMap.get(query);
  if (direct) {
    return {
      query,
      matchType: direct.matchType,
      matchedToken: query,
      entry: direct.entry,
    };
  }

  // 2. Simple plural / adjective stem hit
  const stemmed = tryStemVariants(query, index);
  if (stemmed) {
    return {
      query,
      matchType: stemmed.matchType,
      matchedToken: stemmed.key,
      entry: stemmed.entry,
    };
  }

  // 3. Whole-word phrase hit inside short multi-word selection (e.g. "acute myocardial infarction")
  if (words.length >= 2) {
    const padded = ` ${query} `;
    for (const item of index.allKeysSorted) {
      if (item.key.length < 2) continue;
      if (padded.includes(` ${item.key} `)) {
        return {
          query,
          matchType: 'phrase',
          matchedToken: item.key,
          entry: item.entry,
        };
      }
    }
  }

  // 4. Offline medical morpheme breakdown for compound words (e.g. "gastroenteritis", "osteomalacia")
  const candidateWord = words.length === 1 ? query : words.find((w) => w.length >= 8);
  if (candidateWord) {
    const morph = analyzeMedicalMorphemes(candidateWord);
    if (morph) {
      const displayTerm = candidateWord.charAt(0).toUpperCase() + candidateWord.slice(1);
      return {
        query,
        matchType: 'morpheme',
        matchedToken: candidateWord,
        morphemeParts: morph.parts,
        entry: {
          term: displayTerm,
          category: 'Root Breakdown',
          definition: `Composed medical term meaning: ${morph.summary}.`,
          etymology: morph.parts.map((p) => `${p.affix} (${p.meaning})`).join(' + '),
        },
      };
    }
  }

  // 5. Fuzzy typo-tolerant fallback for single/short medical queries
  if (query.length >= 4 && words.length <= 3) {
    const maxDist = query.length >= 7 ? 2 : 1;
    let best: { key: string; entry: MedicalDictionaryEntry; dist: number } | null = null;
    for (const item of index.allKeysSorted) {
      if (item.key.length < 4) continue;
      const dist = boundedEditDistance(query, item.key, maxDist);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { key: item.key, entry: item.entry, dist };
        if (dist === 1) break;
      }
    }
    if (best) {
      return {
        query,
        matchType: 'fuzzy',
        matchedToken: best.key,
        entry: best.entry,
      };
    }
  }

  return null;
}

export function searchMedicalTerms(prefix: string, limit = 8): MedicalDictionaryEntry[] {
  const q = normalizeMedicalQuery(prefix);
  const index = getIndex();
  if (!q) return index.entries.slice(0, limit);

  const scored: Array<{ entry: MedicalDictionaryEntry; score: number }> = [];
  const allowFuzzy = q.length >= 4;
  const maxDist = q.length >= 7 ? 2 : 1;

  for (const entry of index.entries) {
    const termNorm = normalizeMedicalQuery(entry.term);
    const aliasesNorm = (entry.aliases ?? []).map(normalizeMedicalQuery);
    let score = 999;

    if (termNorm === q) {
      score = 0;
    } else if (aliasesNorm.includes(q)) {
      score = 1;
    } else if (termNorm.startsWith(q)) {
      score = 2;
    } else if (aliasesNorm.some((a) => a.startsWith(q))) {
      score = 3;
    } else if (termNorm.includes(q)) {
      score = 4;
    } else if (aliasesNorm.some((a) => a.includes(q))) {
      score = 5;
    } else if (allowFuzzy) {
      let bestDist = boundedEditDistance(q, termNorm, maxDist);
      for (const a of aliasesNorm) {
        const d = boundedEditDistance(q, a, maxDist);
        if (d < bestDist) bestDist = d;
      }
      if (bestDist <= maxDist) {
        score = 10 + bestDist;
      }
    }

    if (score < 999) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.entry.term.localeCompare(b.entry.term));
  return scored.slice(0, limit).map((s) => s.entry);
}
