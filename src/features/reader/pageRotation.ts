export type PageRotationDeg = 0 | 90 | 180 | 270;

const STORAGE_KEY = 'lexicon-page-rotations-v1';

function readAll(): Record<string, PageRotationDeg> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PageRotationDeg>) : {};
  } catch {
    return {};
  }
}

export function getPageRotation(docId: string | undefined, page: number): PageRotationDeg {
  if (!docId || page < 1) return 0;
  const val = readAll()[`${docId}:${page}`];
  return val === 90 || val === 180 || val === 270 ? val : 0;
}

export function rotatePageClockwise(docId: string, page: number): PageRotationDeg {
  const all = readAll();
  const key = `${docId}:${page}`;
  const current = all[key] ?? 0;
  const next = (((current + 90) % 360) as PageRotationDeg);
  if (next === 0) {
    delete all[key];
  } else {
    all[key] = next;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
  return next;
}
