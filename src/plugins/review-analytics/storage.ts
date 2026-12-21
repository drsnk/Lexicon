export interface DailyReviewBucket {
  total: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
}

export type ReviewHistoryMap = Record<string, DailyReviewBucket>; // keyed by YYYY-MM-DD

const HISTORY_KEY = 'lexicon-review-history-v1';
const MAX_DAYS_KEPT = 90;

export function dateKeyOffset(daysOffset: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadReviewHistory(): ReviewHistoryMap {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ReviewHistoryMap) : {};
  } catch {
    return {};
  }
}

export function recordReviewRating(rating: number): void {
  const key = dateKeyOffset(0);
  const history = loadReviewHistory();
  const cur: DailyReviewBucket = history[key] ?? {
    total: 0,
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  };
  cur.total += 1;
  if (rating === 0) cur.again += 1;
  else if (rating === 1) cur.hard += 1;
  else if (rating === 2) cur.good += 1;
  else cur.easy += 1;
  history[key] = cur;

  // Prune entries older than 90 days to keep localStorage tiny
  const keys = Object.keys(history).sort();
  if (keys.length > MAX_DAYS_KEPT) {
    for (const old of keys.slice(0, keys.length - MAX_DAYS_KEPT)) {
      delete history[old];
    }
  }

  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // ignore storage errors
  }
}
