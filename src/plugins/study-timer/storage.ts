export interface StudyStreakStats {
  lastActiveDate: string; // YYYY-MM-DD
  streakDays: number;
  todayReviewed: number;
  totalReviewed: number;
  sessionsCompletedToday: number;
}

const STATS_KEY = 'lexicon-study-streak-v1';

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadStudyStats(): StudyStreakStats {
  const today = todayKey();
  const empty: StudyStreakStats = {
    lastActiveDate: '',
    streakDays: 0,
    todayReviewed: 0,
    totalReviewed: 0,
    sessionsCompletedToday: 0,
  };
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StudyStreakStats>;
    const sameDay = parsed.lastActiveDate === today;
    const alive = sameDay || parsed.lastActiveDate === yesterdayKey();
    return {
      lastActiveDate: parsed.lastActiveDate ?? '',
      streakDays: alive ? parsed.streakDays ?? 0 : 0,
      todayReviewed: sameDay ? parsed.todayReviewed ?? 0 : 0,
      totalReviewed: parsed.totalReviewed ?? 0,
      sessionsCompletedToday: sameDay ? parsed.sessionsCompletedToday ?? 0 : 0,
    };
  } catch {
    return empty;
  }
}

function saveStudyStats(stats: StudyStreakStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export function recordCardReview(): StudyStreakStats {
  const today = todayKey();
  const prev = loadStudyStats();
  const nextStreak =
    prev.lastActiveDate === today
      ? Math.max(1, prev.streakDays)
      : prev.lastActiveDate === yesterdayKey()
      ? prev.streakDays + 1
      : 1;
  const next: StudyStreakStats = {
    lastActiveDate: today,
    streakDays: nextStreak,
    todayReviewed: prev.todayReviewed + 1,
    totalReviewed: prev.totalReviewed + 1,
    sessionsCompletedToday: prev.sessionsCompletedToday,
  };
  saveStudyStats(next);
  return next;
}

export function recordFocusSessionComplete(): StudyStreakStats {
  const today = todayKey();
  const prev = loadStudyStats();
  const nextStreak =
    prev.lastActiveDate === today
      ? Math.max(1, prev.streakDays)
      : prev.lastActiveDate === yesterdayKey()
      ? prev.streakDays + 1
      : 1;
  const next: StudyStreakStats = {
    ...prev,
    lastActiveDate: today,
    streakDays: nextStreak,
    sessionsCompletedToday: prev.sessionsCompletedToday + 1,
  };
  saveStudyStats(next);
  return next;
}
