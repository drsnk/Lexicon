export interface MarginNote {
  id: string;
  docId: string;
  page: number;
  text: string;
  updatedAt: number;
}

const STORAGE_KEY = 'lexicon-margin-notes-v1';

export function loadAllMarginNotes(): MarginNote[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MarginNote[]) : [];
  } catch {
    return [];
  }
}

export function getMarginNotesForDoc(docId: string): MarginNote[] {
  return loadAllMarginNotes().filter((n) => n.docId === docId);
}

export function saveMarginNote(docId: string, page: number, text: string): MarginNote | null {
  const clean = text.trim();
  const all = loadAllMarginNotes();
  const existingIdx = all.findIndex((n) => n.docId === docId && n.page === page);
  if (!clean) {
    if (existingIdx >= 0) {
      all.splice(existingIdx, 1);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      } catch {
        // ignore
      }
    }
    return null;
  }
  const entry: MarginNote = {
    id: existingIdx >= 0 ? all[existingIdx].id : `mn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docId,
    page,
    text: clean,
    updatedAt: Date.now(),
  };
  if (existingIdx >= 0) {
    all[existingIdx] = entry;
  } else {
    all.push(entry);
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return entry;
}

export function importMarginNotes(notes: MarginNote[]): void {
  if (!Array.isArray(notes) || notes.length === 0) return;
  const byKey = new Map<string, MarginNote>();
  for (const n of loadAllMarginNotes()) byKey.set(`${n.docId}:${n.page}`, n);
  for (const n of notes) {
    if (n?.docId && n?.page && typeof n.text === 'string') {
      byKey.set(`${n.docId}:${n.page}`, n);
    }
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(byKey.values())));
  } catch {
    // ignore
  }
}
