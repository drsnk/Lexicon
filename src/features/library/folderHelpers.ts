import type { LexiconDocument } from '../../db/schema';

export type LibraryStatusFilter = 'all' | 'unread' | 'in-progress' | 'due-cards' | 'annotated';

export function normalizeFolderName(raw?: string): string {
  const clean = (raw ?? '').trim().replace(/\s+/g, ' ');
  return clean || 'Library';
}

export function listUniqueFolders(documents: LexiconDocument[]): string[] {
  const set = new Set<string>(['Library']);
  for (const d of documents) {
    set.add(normalizeFolderName(d.folder));
  }
  return Array.from(set).sort((a, b) =>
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
