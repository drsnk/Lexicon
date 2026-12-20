export interface BookmarkEntry {
  id: string;
  page: number;
  label: string;
  createdAt: number;
}

export interface DocBookmarkStore {
  bookmarks: BookmarkEntry[];
  maxPageVisited: number;
}

const STORAGE_KEY = 'lexicon-bookmarks-v1';

type AllStore = Record<string, DocBookmarkStore>;

function readAll(): AllStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AllStore;
  } catch {
    return {};
  }
}

function writeAll(data: AllStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getDocBookmarks(docId: string): DocBookmarkStore {
  const all = readAll();
  return all[docId] ?? { bookmarks: [], maxPageVisited: 0 };
}

export function recordMaxPageVisited(docId: string, page: number): void {
  const all = readAll();
  const prev = all[docId] ?? { bookmarks: [], maxPageVisited: 0 };
  if (page > prev.maxPageVisited) {
    all[docId] = { ...prev, maxPageVisited: page };
    writeAll(all);
  }
}

export function togglePageBookmark(
  docId: string,
  page: number,
  defaultLabel: string
): DocBookmarkStore {
  const all = readAll();
  const prev = all[docId] ?? { bookmarks: [], maxPageVisited: page };
  const exists = prev.bookmarks.some((b) => b.page === page);
  const nextBookmarks = exists
    ? prev.bookmarks.filter((b) => b.page !== page)
    : [
        ...prev.bookmarks,
        {
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          page,
          label: defaultLabel.trim(),
          createdAt: Date.now(),
        },
      ].sort((a, b) => a.page - b.page);

  const updated: DocBookmarkStore = {
    bookmarks: nextBookmarks,
    maxPageVisited: Math.max(prev.maxPageVisited, page),
  };
  all[docId] = updated;
  writeAll(all);
  return updated;
}

export function removeBookmark(docId: string, bookmarkId: string): DocBookmarkStore {
  const all = readAll();
  const prev = all[docId] ?? { bookmarks: [], maxPageVisited: 0 };
  const updated: DocBookmarkStore = {
    ...prev,
    bookmarks: prev.bookmarks.filter((b) => b.id !== bookmarkId),
  };
  all[docId] = updated;
  writeAll(all);
  return updated;
}

export function renameBookmark(
  docId: string,
  bookmarkId: string,
  label: string
): DocBookmarkStore {
  const all = readAll();
  const prev = all[docId] ?? { bookmarks: [], maxPageVisited: 0 };
  const updated: DocBookmarkStore = {
    ...prev,
    bookmarks: prev.bookmarks.map((b) =>
      b.id === bookmarkId ? { ...b, label: label.trim() } : b
    ),
  };
  all[docId] = updated;
  writeAll(all);
  return updated;
}

export function exportBookmarksStore(): AllStore {
  return readAll();
}

export function importBookmarksStore(incoming: AllStore): void {
  if (!incoming || typeof incoming !== 'object') return;
  const merged = { ...readAll(), ...incoming };
  writeAll(merged);
}
