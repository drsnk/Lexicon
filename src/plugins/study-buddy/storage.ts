import { emitPluginEvent } from '../registry';

export type BuddyCorner = 'bottom-right' | 'bottom-left';
export type BuddyFinish = 'porcelain' | 'sage' | 'cobalt';
export type BuddyAmbientSound = 'off' | 'brown' | 'rain';
export type BuddyCharacter =
  | 'owl'
  | 'cat'
  | 'fox'
  | 'penguin'
  | 'bunny'
  | 'frog'
  | 'robin'
  | 'duck'
  | 'panda'
  | 'bear'
  | 'shiba'
  | 'turtle';

export const BUDDY_CHARACTERS: Array<{ id: BuddyCharacter; label: string; kind: 'bird' | 'animal' }> = [
  { id: 'owl', label: 'Owl', kind: 'bird' },
  { id: 'penguin', label: 'Penguin', kind: 'bird' },
  { id: 'robin', label: 'Robin', kind: 'bird' },
  { id: 'duck', label: 'Duck', kind: 'bird' },
  { id: 'cat', label: 'Cat', kind: 'animal' },
  { id: 'fox', label: 'Fox', kind: 'animal' },
  { id: 'bunny', label: 'Bunny', kind: 'animal' },
  { id: 'frog', label: 'Frog', kind: 'animal' },
  { id: 'panda', label: 'Panda', kind: 'animal' },
  { id: 'bear', label: 'Bear', kind: 'animal' },
  { id: 'shiba', label: 'Shiba', kind: 'animal' },
  { id: 'turtle', label: 'Turtle', kind: 'animal' },
];

export interface BuddyCustomPos {
  xPct: number; // 0..100 viewport width anchor
  yPct: number; // 0..100 viewport height anchor
}

export interface StudyBuddyState {
  visible: boolean;
  minimized: boolean;
  corner: BuddyCorner;
  customPos: BuddyCustomPos | null;
  character: BuddyCharacter;
  petName: string;
  finish: BuddyFinish;
  breakIntervalMin: number; // 15 | 25 | 45 | 60
  breakDurationMin: number; // 3 | 5 | 10
  dailyGoal: number; // 0 | 10 | 20 | 30 | 50
  quietMode: boolean;
  syncTimer: boolean;
  idleNapEnabled: boolean;
  eyeRestEnabled: boolean;
  hydrationEnabled: boolean;
  autoTipsEnabled: boolean;
  tipIntervalMin: number; // 5 | 8 | 15
  soundEnabled: boolean;
  ambientSound: BuddyAmbientSound;
  ambientVolume: number; // 0.05..1
  customReminders: string[];
}

const STORAGE_KEY = 'lexicon-study-buddy-v1';
const GOAL_CELEBRATED_KEY = 'lexicon-study-buddy-goal-date-v1';

export const DEFAULT_STUDY_BUDDY_STATE: StudyBuddyState = {
  visible: true,
  minimized: false,
  corner: 'bottom-right',
  customPos: null,
  character: 'owl',
  petName: '',
  finish: 'porcelain',
  breakIntervalMin: 25,
  breakDurationMin: 5,
  dailyGoal: 20,
  quietMode: false,
  syncTimer: true,
  idleNapEnabled: true,
  eyeRestEnabled: true,
  hydrationEnabled: true,
  autoTipsEnabled: true,
  tipIntervalMin: 8,
  soundEnabled: false,
  ambientSound: 'off',
  ambientVolume: 0.3,
  customReminders: [],
};

const VALID_CHARACTERS = new Set<BuddyCharacter>(BUDDY_CHARACTERS.map((c) => c.id));

function clampInterval(val: unknown, allowed: number[], fallback: number): number {
  const num = Number(val);
  return allowed.includes(num) ? num : fallback;
}

export function loadStudyBuddyState(): StudyBuddyState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDY_BUDDY_STATE };
    const p = JSON.parse(raw) as Partial<StudyBuddyState>;
    const finish: BuddyFinish =
      p.finish === 'sage' || p.finish === 'cobalt' ? p.finish : 'porcelain';
    const corner: BuddyCorner = p.corner === 'bottom-left' ? 'bottom-left' : 'bottom-right';
    const character: BuddyCharacter =
      p.character && VALID_CHARACTERS.has(p.character)
        ? p.character
        : DEFAULT_STUDY_BUDDY_STATE.character;
    const ambientSound: BuddyAmbientSound =
      p.ambientSound === 'brown' || p.ambientSound === 'rain' ? p.ambientSound : 'off';

    let customPos: BuddyCustomPos | null = null;
    if (
      p.customPos &&
      typeof p.customPos.xPct === 'number' &&
      typeof p.customPos.yPct === 'number' &&
      Number.isFinite(p.customPos.xPct) &&
      Number.isFinite(p.customPos.yPct)
    ) {
      customPos = {
        xPct: Math.min(96, Math.max(4, p.customPos.xPct)),
        yPct: Math.min(96, Math.max(8, p.customPos.yPct)),
      };
    }

    const customReminders = Array.isArray(p.customReminders)
      ? p.customReminders
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 120))
          .slice(0, 12)
      : [];

    const ambientVolume =
      typeof p.ambientVolume === 'number' && Number.isFinite(p.ambientVolume)
        ? Math.min(1, Math.max(0.05, p.ambientVolume))
        : DEFAULT_STUDY_BUDDY_STATE.ambientVolume;

    return {
      visible: typeof p.visible === 'boolean' ? p.visible : DEFAULT_STUDY_BUDDY_STATE.visible,
      minimized: Boolean(p.minimized),
      corner,
      customPos,
      character,
      petName: typeof p.petName === 'string' ? p.petName.trim().slice(0, 20) : '',
      finish,
      breakIntervalMin: clampInterval(
        p.breakIntervalMin,
        [15, 25, 45, 60],
        DEFAULT_STUDY_BUDDY_STATE.breakIntervalMin
      ),
      breakDurationMin: clampInterval(
        p.breakDurationMin,
        [3, 5, 10],
        DEFAULT_STUDY_BUDDY_STATE.breakDurationMin
      ),
      dailyGoal: clampInterval(
        p.dailyGoal,
        [0, 10, 20, 30, 50],
        DEFAULT_STUDY_BUDDY_STATE.dailyGoal
      ),
      quietMode: Boolean(p.quietMode),
      syncTimer:
        typeof p.syncTimer === 'boolean' ? p.syncTimer : DEFAULT_STUDY_BUDDY_STATE.syncTimer,
      idleNapEnabled:
        typeof p.idleNapEnabled === 'boolean'
          ? p.idleNapEnabled
          : DEFAULT_STUDY_BUDDY_STATE.idleNapEnabled,
      eyeRestEnabled:
        typeof p.eyeRestEnabled === 'boolean'
          ? p.eyeRestEnabled
          : DEFAULT_STUDY_BUDDY_STATE.eyeRestEnabled,
      hydrationEnabled:
        typeof p.hydrationEnabled === 'boolean'
          ? p.hydrationEnabled
          : DEFAULT_STUDY_BUDDY_STATE.hydrationEnabled,
      autoTipsEnabled:
        typeof p.autoTipsEnabled === 'boolean'
          ? p.autoTipsEnabled
          : DEFAULT_STUDY_BUDDY_STATE.autoTipsEnabled,
      tipIntervalMin: clampInterval(
        p.tipIntervalMin,
        [5, 8, 15],
        DEFAULT_STUDY_BUDDY_STATE.tipIntervalMin
      ),
      soundEnabled: Boolean(p.soundEnabled),
      ambientSound,
      ambientVolume,
      customReminders,
    };
  } catch {
    return { ...DEFAULT_STUDY_BUDDY_STATE };
  }
}

export function saveStudyBuddyState(next: StudyBuddyState): StudyBuddyState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  emitPluginEvent('study-buddy-changed', next);
  return next;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function hasCelebratedGoalToday(): boolean {
  try {
    return window.localStorage.getItem(GOAL_CELEBRATED_KEY) === todayKey();
  } catch {
    return false;
  }
}

export function markGoalCelebratedToday(): void {
  try {
    window.localStorage.setItem(GOAL_CELEBRATED_KEY, todayKey());
  } catch {
    // ignore storage errors
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => undefined);
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Tiny procedural Web Audio chime for optional feedback (no external audio files).
 */
export function playBuddyChime(kind: 'chirp' | 'milestone' | 'break'): void {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    kind === 'break'
      ? [523.25, 659.25, 783.99]
      : kind === 'milestone'
      ? [587.33, 739.99, 880]
      : [660, 825];

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'break' ? 'sine' : 'triangle';
    const start = now + i * 0.085;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(kind === 'break' ? 0.055 : 0.04, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  });
}
