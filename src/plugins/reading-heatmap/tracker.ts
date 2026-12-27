const VISITS_KEY = 'lexicon-reading-visits-v1';

type VisitsStore = Record<string, Record<string, number>>;

function loadStore(): VisitsStore {
  try {
    const raw = window.localStorage.getItem(VISITS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as VisitsStore;
  } catch {
    return {};
  }
}

function saveStore(store: VisitsStore): void {
  try {
    window.localStorage.setItem(VISITS_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function recordPageVisit(docId: string, page: number): void {
  if (!docId || !Number.isFinite(page) || page < 1) return;
  const p = String(Math.floor(page));
  const store = loadStore();
  const docMap = store[docId] ?? {};
  docMap[p] = (docMap[p] ?? 0) + 1;
  store[docId] = docMap;
  saveStore(store);
}

export function getVisitedPages(docId: string): Record<number, number> {
  if (!docId) return {};
  const store = loadStore();
  const raw = store[docId];
  if (!raw) return {};
  const out: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const page = Number(k);
    if (Number.isFinite(page) && page >= 1 && typeof v === 'number' && v > 0) {
      out[page] = v;
    }
  }
  return out;
}

export function clearDocVisits(docId: string): void {
  if (!docId) return;
  const store = loadStore();
  if (!(docId in store)) return;
  delete store[docId];
  saveStore(store);
}
