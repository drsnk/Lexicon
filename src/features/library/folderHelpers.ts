import type { LexiconDocument } from '../../db/schema';

export type LibraryStatusFilter = 'all' | 'unread' | 'in-progress' | 'due-cards' | 'annotated';

const SAVED_FOLDERS_KEY = 'lexicon-library-folders-v1';

export function normalizeFolderName(raw?: string): string {
  const clean = (raw ?? '').trim().replace(/\s+/g, ' ');
  return clean || 'Library';
}

export function loadSavedFolders(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>(['library']);
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const clean = normalizeFolderName(item);
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveSavedFolders(folders: string[]): string[] {
  const seen = new Set<string>(['library']);
  const out: string[] = [];
  for (const item of folders) {
    const clean = normalizeFolderName(item);
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  try {
    window.localStorage.setItem(SAVED_FOLDERS_KEY, JSON.stringify(out));
  } catch {
    // ignore storage errors
  }
  return out;
}

export function addSavedFolder(rawName: string): string[] {
  const clean = normalizeFolderName(rawName);
  if (clean.toLowerCase() === 'library') return loadSavedFolders();
  return saveSavedFolders([...loadSavedFolders(), clean]);
}

export function renameSavedFolder(oldName: string, newRawName: string): string[] {
  const oldKey = normalizeFolderName(oldName).toLowerCase();
  const nextClean = normalizeFolderName(newRawName);
  if (oldKey === 'library') return loadSavedFolders();
  const current = loadSavedFolders();
  const mapped =
    nextClean.toLowerCase() === 'library'
      ? current.filter((f) => f.toLowerCase() !== oldKey)
      : current.map((f) => (f.toLowerCase() === oldKey ? nextClean : f));
  if (
    nextClean.toLowerCase() !== 'library' &&
    !mapped.some((f) => f.toLowerCase() === nextClean.toLowerCase())
  ) {
    mapped.push(nextClean);
  }
  return saveSavedFolders(mapped);
}

export function removeSavedFolder(name: string): string[] {
  const targetKey = normalizeFolderName(name).toLowerCase();
  return saveSavedFolders(loadSavedFolders().filter((f) => f.toLowerCase() !== targetKey));
}

export function listUniqueFolders(
  documents: LexiconDocument[],
  savedFolders: string[] = []
): string[] {
  const byKey = new Map<string, string>();
  byKey.set('library', 'Library');
  for (const f of savedFolders) {
    const clean = normalizeFolderName(f);
    const key = clean.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, clean);
  }
  for (const d of documents) {
    const clean = normalizeFolderName(d.folder);
    const key = clean.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, clean);
  }
  return Array.from(byKey.values()).sort((a, b) =>
    a === 'Library' ? -1 : b === 'Library' ? 1 : a.localeCompare(b)
  );
}

export function matchesStatusFilter(
  doc: LexiconDocument,
  filter: LibraryStatusFilter,
  stats: { highlights: number; cards: number; dueCards: number }
): boolean {
  if (filter === 'all') return true;
  const total = Math.max(1, doc.pageCount || doc.studyPageCount || 1);
  const current = Math.max(1, Math.min(total, doc.lastPage || 1));
  const started = !(current <= 1 && doc.lastOpenedAt <= doc.addedAt);

  if (filter === 'unread') return !started;
  if (filter === 'in-progress') return started && current < total;
  if (filter === 'due-cards') return stats.dueCards > 0;
  if (filter === 'annotated') return stats.highlights > 0 || stats.cards > 0;
  return true;
}
