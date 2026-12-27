import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellOff,
  Coffee,
  Eye,
  Headphones,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { onPluginEvent } from '../registry';
import { loadStudyStats } from '../study-timer/storage';
import { ambientSoundEngine } from './ambientSound';
import {
  buildMilestoneMessage,
  pickBuddyMessage,
  type BuddyMessage,
  type BuddyTipCategory,
} from './messages';
import { StudyCharacter2D, type BuddyMode } from './StudyCharacter2D';
import {
  hasCelebratedGoalToday,
  loadStudyBuddyState,
  markGoalCelebratedToday,
  playBuddyChime,
  saveStudyBuddyState,
  type StudyBuddyState,
} from './storage';

export interface StudyBuddyWidgetProps {
  enabled: boolean;
  dueCount: number;
  currentPage: number;
  pageCount: number;
  activeDocTitle?: string;
  onOpenSettings: () => void;
}

const MILESTONES = new Set([1, 5, 10, 25, 50, 75, 100]);
const WHISPER_AUTO_HIDE_MS = 6500;
const IDLE_NAP_SEC = 5 * 60;
const READING_NUDGE_SEC = 12 * 60;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function getBreathingCue(breakElapsedSec: number): string {
  const cycle = breakElapsedSec % 12;
  if (cycle < 4) return 'Breathe in…';
  if (cycle < 8) return 'Hold…';
  return 'Exhale…';
}

function modeForCategory(category: BuddyTipCategory): BuddyMode {
  switch (category) {
    case 'eye':
      return 'eye';
    case 'hydration':
      return 'hydration';
    case 'posture':
      return 'posture';
    case 'recovery':
      return 'encourage';
    case 'milestone':
      return 'celebrate';
    case 'break':
      return 'sleepy';
    case 'retention':
      return 'tip';
    case 'motivation':
    default:
      return 'happy';
  }
}

type BubbleKind = 'closed' | 'whisper' | 'panel';

interface SyncedTimerState {
  running: boolean;
  label: string; // 'F' | 'B'
  remainingSec: number;
}

/**
 * Quiet, draggable, transparent-background 2D Study Companion.
 * Integrates Study Timer sync, daily goal tracking, context-aware nudges,
 * idle napping, Quiet/DND mode, offline ambient audio, pet naming, and custom reminders.
 */
export const StudyBuddyWidget: React.FC<StudyBuddyWidgetProps> = ({
  enabled,
  dueCount,
  currentPage,
  pageCount,
  activeDocTitle,
  onOpenSettings,
}) => {
  const [settings, setSettings] = useState<StudyBuddyState>(() => loadStudyBuddyState());
  const [bubbleKind, setBubbleKind] = useState<BubbleKind>('closed');
  const [bubbleHovered, setBubbleHovered] = useState(false);
  const [sessionPaused, setSessionPaused] = useState(false);
  const [activeSec, setActiveSec] = useState(0);
  const [sinceBreakSec, setSinceBreakSec] = useState(0);
  const [sinceEyeSec, setSinceEyeSec] = useState(0);
  const [sinceTipSec, setSinceTipSec] = useState(0);
  const [sinceReviewSec, setSinceReviewSec] = useState(0);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [todayReviewed, setTodayReviewed] = useState(() => loadStudyStats().todayReviewed);
  const [onBreak, setOnBreak] = useState(false);
  const [breakDue, setBreakDue] = useState(false);
  const [breakRemainingSec, setBreakRemainingSec] = useState(0);
  const [breakElapsedSec, setBreakElapsedSec] = useState(0);
  const [isIdleNapping, setIsIdleNapping] = useState(false);
  const [syncedTimer, setSyncedTimer] = useState<SyncedTimerState | null>(null);
  const [activeMode, setActiveMode] = useState<BuddyMode>('idle');
  const [look, setLook] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hopKey, setHopKey] = useState(0);
  const [whisperTick, setWhisperTick] = useState(0);
  const [dragging, setDragging] = useState(false);

  const [message, setMessage] = useState<BuddyMessage>(() =>
    pickBuddyMessage(['motivation', 'retention'])
  );

  const charBtnRef = useRef<HTMLButtonElement>(null);
  const modeTimerRef = useRef<number | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  const missStreakRef = useRef(0);
  const goodStreakRef = useRef(0);
  const cardMissCountsRef = useRef<Map<string, number>>(new Map());
  const prevDueCountRef = useRef(dueCount);
  const lastActivityRef = useRef(Date.now());
  const onBreakRef = useRef(onBreak);
  const breakDueRef = useRef(breakDue);
  const pausedRef = useRef(sessionPaused);
  const idleNapRef = useRef(isIdleNapping);
  const syncedTimerRef = useRef<SyncedTimerState | null>(null);
  const readingNudgeSentRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  settingsRef.current = settings;
  onBreakRef.current = onBreak;
  breakDueRef.current = breakDue;
  pausedRef.current = sessionPaused;
  idleNapRef.current = isIdleNapping;
  syncedTimerRef.current = syncedTimer;

  const getRestingMode = useCallback((): BuddyMode => {
    if (onBreakRef.current) return 'break';
    if (syncedTimerRef.current?.running && syncedTimerRef.current.label === 'B') return 'break';
    if (breakDueRef.current || idleNapRef.current) return 'sleepy';
    if (pausedRef.current) return 'paused';
    return 'idle';
  }, []);

  const flashMode = useCallback(
    (next: BuddyMode, durationMs = 3400) => {
      setActiveMode(next);
      if (next === 'happy' || next === 'celebrate') {
        setHopKey((k) => k + 1);
      }
      if (modeTimerRef.current !== null) {
        window.clearTimeout(modeTimerRef.current);
        modeTimerRef.current = null;
      }
      if (next !== 'idle' && next !== 'break' && next !== 'sleepy' && next !== 'paused') {
        modeTimerRef.current = window.setTimeout(() => {
          setActiveMode(getRestingMode());
          modeTimerRef.current = null;
        }, durationMs);
      }
    },
    [getRestingMode]
  );

  const showWhisper = useCallback(
    (nextMsg: BuddyMessage, nextMode: BuddyMode, durationMs = 3800, force = false) => {
      if (!force && settingsRef.current.quietMode) {
        flashMode(nextMode, durationMs);
        return;
      }
      setMessage(nextMsg);
      setBubbleKind((cur) => (cur === 'panel' ? 'panel' : 'whisper'));
      setWhisperTick((t) => t + 1);
      flashMode(nextMode, durationMs);
    },
    [flashMode]
  );

  const pickTipIncludingCustom = useCallback(
    (preferred?: BuddyTipCategory[], excludeId?: string): BuddyMessage => {
      const custom = settingsRef.current.customReminders;
      if (!preferred && custom.length > 0 && Math.random() < 0.35) {
        const idx = Math.floor(Math.random() * custom.length);
        const text = custom[idx];
        return {
          id: `custom-${idx}`,
          category: 'motivation',
          title: settingsRef.current.petName ? `${settingsRef.current.petName}’s note` : 'Your reminder',
          body: text,
        };
      }
      const cats: BuddyTipCategory[] =
        preferred ??
        (settingsRef.current.hydrationEnabled
          ? ['motivation', 'retention', 'hydration', 'posture']
          : ['motivation', 'retention']);
      return pickBuddyMessage(cats, excludeId);
    },
    []
  );

  // Sync offline ambient soundscape cleanly
  useEffect(() => {
    if (!enabled || !settings.visible) {
      ambientSoundEngine.stop();
      return;
    }
    ambientSoundEngine.apply(settings.ambientSound, settings.ambientVolume);
  }, [enabled, settings.visible, settings.ambientSound, settings.ambientVolume]);

  useEffect(() => {
    return () => {
      ambientSoundEngine.stop();
      if (modeTimerRef.current !== null) window.clearTimeout(modeTimerRef.current);
      if (whisperTimerRef.current !== null) window.clearTimeout(whisperTimerRef.current);
    };
  }, []);

  // Auto-hide brief whispers so they never linger
  useEffect(() => {
    if (bubbleKind !== 'whisper' || bubbleHovered || breakDue || onBreak) {
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
        whisperTimerRef.current = null;
      }
      return;
    }
    whisperTimerRef.current = window.setTimeout(() => {
      setBubbleKind((cur) => (cur === 'whisper' ? 'closed' : cur));
      whisperTimerRef.current = null;
    }, WHISPER_AUTO_HIDE_MS);
    return () => {
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
        whisperTimerRef.current = null;
      }
    };
  }, [bubbleKind, bubbleHovered, whisperTick, breakDue, onBreak]);

  // Listen to settings updates & preview triggers from Settings popover
  useEffect(() => {
    const offChanged = onPluginEvent('study-buddy-changed', (next) => {
      setSettings(next);
    });
    const offPreview = onPluginEvent('study-buddy-preview', ({ mode }) => {
      flashMode(mode, mode === 'idle' || mode === 'break' || mode === 'sleepy' || mode === 'paused' ? 0 : 2800);
    });
    return () => {
      offChanged();
      offPreview();
    };
  }, [flashMode]);

  // Sync with built-in Study Timer plugin (`timer-tick`)
  useEffect(() => {
    if (!enabled || !settings.syncTimer) {
      setSyncedTimer(null);
      return;
    }
    let prevLabel: string | null = null;
    return onPluginEvent('timer-tick', (payload) => {
      setSyncedTimer(payload);
      if (!payload || !payload.running) {
        if (prevLabel === 'B') {
          setActiveMode(getRestingMode());
        }
        prevLabel = null;
        return;
      }
      if (payload.label === 'B' && prevLabel !== 'B') {
        setActiveMode('break');
        showWhisper(pickBuddyMessage(['break']), 'break', 4000);
        if (settingsRef.current.soundEnabled) playBuddyChime('break');
      } else if (payload.label === 'F' && prevLabel === 'B') {
        showWhisper(
          {
            id: `pom-back-${Date.now()}`,
            category: 'motivation',
            title: 'Back to focus',
            body: 'Break wrapped up. Ready for the next round.',
          },
          'happy',
          2400
        );
      }
      prevLabel = payload.label;
    });
  }, [enabled, settings.syncTimer, getRestingMode, showWhisper]);

  // Idle activity tracking (wakes companion up smoothly from nap!)
  useEffect(() => {
    if (!enabled || !settings.visible || !settings.idleNapEnabled) {
      if (idleNapRef.current) {
        setIsIdleNapping(false);
        idleNapRef.current = false;
        setActiveMode(getRestingMode());
      }
      return;
    }

    const markActive = () => {
      lastActivityRef.current = Date.now();
      if (idleNapRef.current) {
        setIsIdleNapping(false);
        idleNapRef.current = false;
        if (!onBreakRef.current && !breakDueRef.current && !pausedRef.current) {
          flashMode('happy', 1300);
        }
      }
    };

    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('wheel', markActive, { passive: true });
    window.addEventListener('scroll', markActive, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('wheel', markActive);
      window.removeEventListener('scroll', markActive);
    };
  }, [enabled, settings.visible, settings.idleNapEnabled, flashMode, getRestingMode]);

  // Gentle pupil tracking toward pointer
  useEffect(() => {
    if (!enabled || !settings.visible || settings.minimized) return;
    let raf = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = charBtnRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 420));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
        setLook({ x: nx, y: ny });
      });
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [enabled, settings.visible, settings.minimized]);

  // Context-aware nudge: celebrate clearing the active deck's due queue!
  useEffect(() => {
    const prev = prevDueCountRef.current;
    prevDueCountRef.current = dueCount;
    if (enabled && prev > 0 && dueCount === 0 && reviewedCount > 0) {
      showWhisper(
        {
          id: `cleared-${Date.now()}`,
          category: 'milestone',
          title: 'Queue cleared',
          body: 'All due cards finished for this document. Nice work!',
        },
        'celebrate',
        3600
      );
      if (settingsRef.current.soundEnabled) playBuddyChime('milestone');
    }
  }, [dueCount, enabled, reviewedCount, showWhisper]);

  const startBreak = useCallback(() => {
    const dur = settingsRef.current.breakDurationMin * 60;
    setOnBreak(true);
    setBreakDue(false);
    setIsIdleNapping(false);
    idleNapRef.current = false;
    setBreakRemainingSec(dur);
    setBreakElapsedSec(0);
    setSinceBreakSec(0);
    setBubbleKind('panel');
    if (modeTimerRef.current !== null) {
      window.clearTimeout(modeTimerRef.current);
      modeTimerRef.current = null;
    }
    setActiveMode('break');
    setMessage(pickBuddyMessage(['break']));
    if (settingsRef.current.soundEnabled) playBuddyChime('break');
  }, []);

  const endBreak = useCallback(() => {
    setOnBreak(false);
    setBreakDue(false);
    setBreakRemainingSec(0);
    setBreakElapsedSec(0);
    setSinceBreakSec(0);
    setSinceEyeSec(0);
    setSinceTipSec(0);
    showWhisper(
      {
        id: `back-${Date.now()}`,
        category: 'motivation',
        title: 'Welcome back',
        body: 'Refreshed and ready for the next steady block.',
      },
      'happy',
      2400
    );
  }, [showWhisper]);

  const snoozeBreak = useCallback(() => {
    setBreakDue(false);
    setSinceBreakSec(Math.max(0, settingsRef.current.breakIntervalMin * 60 - 5 * 60));
    setBubbleKind('closed');
    flashMode('idle', 100);
  }, [flashMode]);

  const showFreshTip = useCallback(
    (preferred?: BuddyTipCategory[], openPanel = false, playChime = false) => {
      const nextMsg = pickTipIncludingCustom(preferred, message.id);
      setMessage(nextMsg);
      setSinceTipSec(0);
      setBubbleKind(openPanel ? 'panel' : 'whisper');
      setWhisperTick((t) => t + 1);
      flashMode(modeForCategory(nextMsg.category), 3600);
      if (playChime && settingsRef.current.soundEnabled) playBuddyChime('chirp');
    },
    [flashMode, message.id, pickTipIncludingCustom]
  );

  // React to live card reviews: milestones, daily goal, leech/miss hints
  useEffect(() => {
    if (!enabled) return;
    return onPluginEvent('card-reviewed', ({ cardId, rating }) => {
      lastActivityRef.current = Date.now();
      setSinceReviewSec(0);
      readingNudgeSentRef.current = false;
      if (idleNapRef.current) {
        setIsIdleNapping(false);
        idleNapRef.current = false;
      }

      const freshToday = loadStudyStats().todayReviewed;
      setTodayReviewed((prev) => Math.max(prev + 1, freshToday));

      // Check daily goal celebration once per calendar day
      const goal = settingsRef.current.dailyGoal;
      const latestToday = Math.max(freshToday, todayReviewed + 1);
      if (goal > 0 && latestToday >= goal && !hasCelebratedGoalToday()) {
        markGoalCelebratedToday();
        showWhisper(
          {
            id: `goal-${Date.now()}`,
            category: 'milestone',
            title: 'Daily goal reached',
            body: `${latestToday} cards reviewed today. Anything past this is a bonus.`,
          },
          'celebrate',
          4000
        );
        if (settingsRef.current.soundEnabled) playBuddyChime('milestone');
      }

      setReviewedCount((prevCount) => {
        const nextCount = prevCount + 1;

        if (rating <= 1) {
          missStreakRef.current += 1;
          goodStreakRef.current = 0;

          // Context-aware nudge for repeatedly missed card (3× in session)
          const cardMisses = (cardMissCountsRef.current.get(cardId) ?? 0) + 1;
          cardMissCountsRef.current.set(cardId, cardMisses);
          if (cardMisses === 3) {
            showWhisper(
              {
                id: `leech-${cardId}`,
                category: 'retention',
                title: 'Tricky card spotted',
                body: 'Consider splitting this prompt or adding a quick mnemonic.',
              },
              'thinking',
              4200
            );
            return nextCount;
          }

          if (missStreakRef.current >= 2) {
            showWhisper(pickBuddyMessage(['recovery']), 'encourage', 3200);
            missStreakRef.current = 0;
          } else {
            flashMode('thinking', 2000);
          }
          return nextCount;
        }

        missStreakRef.current = 0;
        goodStreakRef.current += 1;

        if (MILESTONES.has(nextCount)) {
          showWhisper(buildMilestoneMessage(nextCount), 'celebrate', 3200);
          if (settingsRef.current.soundEnabled) playBuddyChime('milestone');
          return nextCount;
        }

        if (goodStreakRef.current >= 3) {
          flashMode('happy', 2000);
          goodStreakRef.current = 0;
        } else {
          flashMode('happy', 900);
        }

        return nextCount;
      });
    });
  }, [enabled, flashMode, showWhisper, todayReviewed]);

  // 1-second session, break, eye rest, idle nap, and reading-stretch clock
  useEffect(() => {
    if (!enabled || !settings.visible) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;

      if (onBreakRef.current) {
        setBreakElapsedSec((e) => e + 1);
        setBreakRemainingSec((rem) => {
          if (rem <= 1) {
            endBreak();
            return 0;
          }
          return rem - 1;
        });
        return;
      }

      if (pausedRef.current) return;

      // Idle nap check
      if (settingsRef.current.idleNapEnabled && !breakDueRef.current) {
        const idleSec = (Date.now() - lastActivityRef.current) / 1000;
        if (idleSec >= IDLE_NAP_SEC && !idleNapRef.current) {
          setIsIdleNapping(true);
          idleNapRef.current = true;
          setActiveMode('sleepy');
        }
        if (idleNapRef.current) return;
      }

      setActiveSec((s) => s + 1);

      // Don't double-trigger break reminder while synced Pomodoro timer is handling breaks
      const usingPomBreak = Boolean(syncedTimerRef.current?.running && settingsRef.current.syncTimer);
      if (!usingPomBreak) {
        setSinceBreakSec((s) => {
          const next = s + 1;
          const limit = settingsRef.current.breakIntervalMin * 60;
          if (!breakDueRef.current && next >= limit) {
            setBreakDue(true);
            setBubbleKind('panel');
            setActiveMode('sleepy');
            setMessage(pickBuddyMessage(['break']));
            if (settingsRef.current.soundEnabled) playBuddyChime('break');
          }
          return next;
        });
      }

      // Context-aware reading stretch nudge (only when user has an open PDF and hasn't reviewed in 12m)
      if (pageCount > 0 && !breakDueRef.current && !readingNudgeSentRef.current) {
        setSinceReviewSec((s) => {
          const next = s + 1;
          if (next >= READING_NUDGE_SEC) {
            readingNudgeSentRef.current = true;
            showWhisper(
              {
                id: `read-check-${Date.now()}`,
                category: 'retention',
                title: 'Quick recall check',
                body: 'Been reading a while — try summarizing the main point in one line.',
              },
              'tip',
              4200
            );
          }
          return next;
        });
      }

      if (settingsRef.current.eyeRestEnabled && !breakDueRef.current) {
        setSinceEyeSec((s) => {
          const next = s + 1;
          if (next >= 20 * 60) {
            showWhisper(pickBuddyMessage(['eye']), 'eye', 4600);
            return 0;
          }
          return next;
        });
      }

      if (settingsRef.current.autoTipsEnabled && !breakDueRef.current) {
        setSinceTipSec((s) => {
          const next = s + 1;
          if (next >= settingsRef.current.tipIntervalMin * 60) {
            const nextMsg = pickTipIncludingCustom();
            showWhisper(nextMsg, modeForCategory(nextMsg.category), 3800);
            return 0;
          }
          return next;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [enabled, settings.visible, endBreak, showWhisper, pageCount, pickTipIncludingCustom]);

  void activeDocTitle;
  void sinceEyeSec;
  void sinceTipSec;
  void sinceReviewSec;

  if (!enabled || !settings.visible) return null;

  const isLeft = settings.customPos
    ? settings.customPos.xPct < 50
    : settings.corner === 'bottom-left';
  const isNearTop = settings.customPos ? settings.customPos.yPct < 36 : false;

  const positionStyle: React.CSSProperties | undefined = settings.customPos
    ? {
        left: `${settings.customPos.xPct}%`,
        top: `${settings.customPos.yPct}%`,
        transform: isLeft ? 'translate(0%, -100%)' : 'translate(-100%, -100%)',
      }
    : undefined;

  const anchorClasses = settings.customPos
    ? isLeft
      ? 'items-start'
      : 'items-end'
    : isLeft
    ? 'left-3 bottom-2 items-start'
    : 'right-3 bottom-2 items-end';

  const breakLimitSec = settings.breakIntervalMin * 60;
  const breakInMin = Math.max(0, Math.ceil((breakLimitSec - sinceBreakSec) / 60));
  const displayName =
    settings.petName || settings.character.charAt(0).toUpperCase() + settings.character.slice(1);

  const updateSettings = (patch: Partial<StudyBuddyState>) => {
    const next = saveStudyBuddyState({ ...settings, ...patch });
    setSettings(next);
  };

  // Drag handlers (cleanly distinguishes drag > 6px from click/tap)
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const rect = charBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: isLeft ? rect.left : rect.right,
      originY: rect.bottom,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    setDragging(true);

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const nextX = Math.min(vw - 8, Math.max(8, drag.originX + dx));
    const nextY = Math.min(vh - 6, Math.max(96, drag.originY + dy));
    setSettings((prev) => ({
      ...prev,
      customPos: {
        xPct: Math.round((nextX / vw) * 1000) / 10,
        yPct: Math.round((nextY / vh) * 1000) / 10,
      },
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!drag) return;
    if (drag.moved) {
      setDragging(false);
      // Persist dropped position
      saveStudyBuddyState(settingsRef.current);
      return;
    }

    // Regular tap!
    if (bubbleKind === 'panel' && !onBreak && !breakDue) {
      setBubbleKind('closed');
      return;
    }
    setBubbleKind('panel');
    if (onBreak) {
      setHopKey((k) => k + 1);
    } else if (sessionPaused) {
      setSessionPaused(false);
      pausedRef.current = false;
      flashMode('happy', 1500);
    } else {
      flashMode(modeForCategory(message.category), 2200);
    }
    if (settings.soundEnabled) playBuddyChime('chirp');
  };

  const cycleAmbient = () => {
    const order = ['off', 'brown', 'rain'] as const;
    const next = order[(order.indexOf(settings.ambientSound) + 1) % order.length];
    updateSettings({ ambientSound: next });
  };

  if (settings.minimized) {
    return (
      <button
        type="button"
        data-ui-id="study-buddy-minimized"
        onClick={() => updateSettings({ minimized: false })}
        title={`Show ${displayName}`}
        className={`fixed ${isLeft ? 'left-3 bottom-3' : 'right-3 bottom-3'} z-[60] h-8 px-2 border border-metro-border/80 bg-metro-surface/95 text-metro-muted hover:text-metro-ink rounded-[2px] shadow-sm flex items-center gap-1.5 text-[11px] font-mono cursor-pointer`}
      >
        <Coffee className="w-3 h-3 text-metro-accent shrink-0" />
        <span className="whitespace-nowrap tabular-nums">
          {onBreak
            ? formatDuration(breakRemainingSec)
            : breakDue
            ? 'break'
            : settings.dailyGoal > 0
            ? `${todayReviewed}/${settings.dailyGoal}`
            : formatDuration(activeSec)}
        </span>
      </button>
    );
  }

  const bubblePlacementClass = isNearTop ? 'flex-col-reverse' : 'flex-col';

  return (
    <div
      data-ui-id="study-buddy-widget"
      style={positionStyle}
      className={`fixed ${anchorClasses} z-[60] flex ${bubblePlacementClass} gap-1 pointer-events-none select-none`}
    >
      {/* Brief, quiet auto-hiding whisper */}
      {bubbleKind === 'whisper' && (
        <button
          type="button"
          onClick={() => setBubbleKind('closed')}
          onMouseEnter={() => setBubbleHovered(true)}
          onMouseLeave={() => setBubbleHovered(false)}
          role="status"
          aria-live="polite"
          title="Click to dismiss"
          className="relative pointer-events-auto max-w-[208px] text-left px-2.5 py-1.5 border border-metro-border/75 bg-metro-surface/95 text-metro-ink rounded-[2px] shadow-sm cursor-pointer"
        >
          <span className="block text-[10px] font-medium text-metro-muted leading-tight">
            {message.title}
          </span>
          <span className="block text-[11px] leading-snug text-metro-ink/90 mt-0.5">
            {message.body}
          </span>
          {!isNearTop && (
            <span
              aria-hidden="true"
              className={`absolute -bottom-[5px] ${
                isLeft ? 'left-9' : 'right-9'
              } w-2 h-2 rotate-45 bg-metro-surface border-r border-b border-metro-border/75`}
            />
          )}
        </button>
      )}

      {/* Compact panel shown on tap or break reminder */}
      {bubbleKind === 'panel' && (
        <div
          role="status"
          aria-live="polite"
          className="relative pointer-events-auto w-[232px] border border-metro-border/85 bg-metro-surface/95 text-metro-ink rounded-[2px] shadow-md"
        >
          <div className="px-2.5 py-1 border-b border-metro-border/70 flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold text-metro-ink truncate">
              {onBreak
                ? 'Short break'
                : sessionPaused
                ? `${displayName} · Paused`
                : settings.quietMode
                ? `${displayName} · Quiet`
                : `${displayName} · ${message.title}`}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => updateSettings({ quietMode: !settings.quietMode })}
                title={settings.quietMode ? 'Turn off Quiet mode' : 'Quiet mode (silent cues)'}
                aria-label={settings.quietMode ? 'Turn off Quiet mode' : 'Quiet mode'}
                className={`h-5 w-5 flex items-center justify-center rounded-[2px] cursor-pointer ${
                  settings.quietMode
                    ? 'text-metro-accent bg-metro-accent-soft'
                    : 'text-metro-muted hover:text-metro-ink'
                }`}
              >
                <BellOff className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={cycleAmbient}
                title={`Ambient sound: ${settings.ambientSound} (click to cycle)`}
                aria-label={`Cycle ambient sound (${settings.ambientSound})`}
                className={`h-5 w-5 flex items-center justify-center rounded-[2px] cursor-pointer ${
                  settings.ambientSound !== 'off'
                    ? 'text-metro-accent bg-metro-accent-soft'
                    : 'text-metro-muted hover:text-metro-ink'
                }`}
              >
                <Headphones className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                title={settings.soundEnabled ? 'Mute chimes' : 'Enable gentle chimes'}
                aria-label={settings.soundEnabled ? 'Mute chimes' : 'Enable gentle chimes'}
                className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-2.5 h-2.5" />
                ) : (
                  <VolumeX className="w-2.5 h-2.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                title="Study Buddy settings"
                aria-label="Study Buddy settings"
                className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <Settings className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={() => setBubbleKind('closed')}
                title="Hide"
                aria-label="Hide bubble"
                className="h-5 w-5 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>

          <div className="px-2.5 py-2 space-y-1.5">
            {onBreak ? (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-base font-semibold tabular-nums text-metro-accent">
                    {formatDuration(breakRemainingSec)}
                  </span>
                  <span className="text-[10.5px] text-metro-muted">
                    {getBreathingCue(breakElapsedSec)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={endBreak}
                  className="w-full h-6 border border-metro-border bg-metro-bg hover:border-metro-accent text-metro-ink text-[10.5px] font-medium rounded-[2px] cursor-pointer"
                >
                  Back to studying
                </button>
              </div>
            ) : (
              <>
                <p className="text-[11px] leading-snug text-metro-ink/90">{message.body}</p>

                <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[9.5px] font-mono text-metro-muted tabular-nums">
                  <span>{formatDuration(activeSec)}</span>
                  {settings.dailyGoal > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {todayReviewed}/{settings.dailyGoal} today
                      </span>
                    </>
                  )}
                  {dueCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{dueCount} due</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {syncedTimer?.running
                      ? `${syncedTimer.label === 'B' ? 'break' : 'timer'} ${formatDuration(syncedTimer.remainingSec)}`
                      : breakDue
                      ? 'break due'
                      : `${breakInMin}m`}
                  </span>
                  {pageCount > 0 && currentPage > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        p.{currentPage}/{pageCount}
                      </span>
                    </>
                  )}
                </div>

                {breakDue ? (
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={startBreak}
                      className="flex-1 h-6 bg-metro-accent text-metro-accent-ink text-[10.5px] font-semibold rounded-[2px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Coffee className="w-2.5 h-2.5" />
                      <span>{settings.breakDurationMin}m break</span>
                    </button>
                    <button
                      type="button"
                      onClick={snoozeBreak}
                      className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink text-[10.5px] rounded-[2px] cursor-pointer"
                    >
                      +5m
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-metro-border/60">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => showFreshTip(undefined, true, true)}
                        className="h-6 px-1.5 border border-metro-border/80 bg-metro-bg text-metro-ink hover:border-metro-accent text-[10px] rounded-[2px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>Tip</span>
                      </button>
                      <button
                        type="button"
                        onClick={startBreak}
                        className="h-6 px-1.5 border border-metro-border/80 bg-metro-bg text-metro-muted hover:text-metro-ink text-[10px] rounded-[2px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Coffee className="w-2.5 h-2.5" />
                        <span>Break</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSessionPaused((prev) => {
                            const next = !prev;
                            pausedRef.current = next;
                            if (!onBreakRef.current && !breakDueRef.current) {
                              setActiveMode(next ? 'paused' : 'idle');
                            }
                            return next;
                          });
                        }}
                        title={sessionPaused ? 'Resume' : 'Pause'}
                        aria-label={sessionPaused ? 'Resume timer' : 'Pause timer'}
                        className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink cursor-pointer"
                      >
                        {sessionPaused ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => showFreshTip(['eye'], true, false)}
                        title="Eye rest cue"
                        aria-label="Eye rest cue"
                        className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink cursor-pointer"
                      >
                        <Eye className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {!isNearTop && (
            <span
              aria-hidden="true"
              className={`absolute -bottom-[5px] ${
                isLeft ? 'left-9' : 'right-9'
              } w-2 h-2 rotate-45 bg-metro-surface border-r border-b border-metro-border/85`}
            />
          )}
        </div>
      )}

      {/* Draggable transparent companion silhouette */}
      <div
        className={`group pointer-events-auto flex items-end gap-0.5 ${
          isLeft ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div className="flex flex-col gap-0.5 pb-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={onOpenSettings}
            title="Study Buddy settings"
            aria-label="Study Buddy settings"
            className="h-5 w-5 border border-metro-border/80 bg-metro-surface/95 text-metro-muted hover:text-metro-ink rounded-[2px] shadow-sm flex items-center justify-center cursor-pointer"
          >
            <Settings className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ minimized: true })}
            title={`Minimize ${displayName}`}
            aria-label={`Minimize ${displayName}`}
            className="h-5 w-5 border border-metro-border/80 bg-metro-surface/95 text-metro-muted hover:text-metro-ink rounded-[2px] shadow-sm flex items-center justify-center cursor-pointer"
          >
            <Minimize2 className="w-2.5 h-2.5" />
          </button>
        </div>

        <button
          ref={charBtnRef}
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragStateRef.current = null;
            setDragging(false);
          }}
          title={`${displayName} — tap for note, drag to move`}
          aria-label={`Study Buddy ${displayName} (${activeMode})`}
          className={`bg-transparent border-0 p-0 m-0 touch-none focus-visible:outline-2 focus-visible:outline-metro-accent focus-visible:outline-offset-2 rounded-[2px] ${
            dragging ? 'cursor-grabbing' : 'cursor-pointer'
          }`}
        >
          <StudyCharacter2D
            character={settings.character}
            mode={activeMode}
            finish={settings.finish}
            lookX={look.x}
            lookY={look.y}
            hopKey={hopKey}
            className="w-[92px] h-[88px]"
          />
        </button>
      </div>
    </div>
  );
};
