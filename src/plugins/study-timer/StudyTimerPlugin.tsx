import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Timer, Flame, CheckCircle2, X } from 'lucide-react';
import { emitPluginEvent, onPluginEvent } from '../registry';
import type { PluginComponentProps } from '../types';
import {
  loadStudyStats,
  recordFocusSessionComplete,
  type StudyStreakStats,
} from './storage';

const PRESETS = [
  { id: '25', label: '25m', focusSec: 25 * 60, breakSec: 5 * 60 },
  { id: '50', label: '50m', focusSec: 50 * 60, breakSec: 10 * 60 },
  { id: '5', label: '5m', focusSec: 5 * 60, breakSec: 0 },
] as const;

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const StudyTimerPlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [presetId, setPresetId] = useState<'25' | '50' | '5'>('25');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [remainingSec, setRemainingSec] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState<StudyStreakStats>(() => loadStudyStats());
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    return onPluginEvent('card-reviewed', () => {
      setStats(loadStudyStats());
    });
  }, []);

  useEffect(() => {
    if (!running) {
      emitPluginEvent('timer-tick', null);
      return;
    }

    const emit = (sec: number) =>
      emitPluginEvent('timer-tick', {
        running: true,
        label: phaseRef.current === 'focus' ? 'F' : 'B',
        remainingSec: sec,
      });

    emit(remainingSec);
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
          if (phaseRef.current === 'focus') {
            setStats(recordFocusSessionComplete());
            if (preset.breakSec > 0) {
              setPhase('break');
              emitPluginEvent('timer-tick', {
                running: true,
                label: 'B',
                remainingSec: preset.breakSec,
              });
              return preset.breakSec;
            }
          }
          setRunning(false);
          setPhase('focus');
          emitPluginEvent('timer-tick', null);
          return preset.focusSec;
        }
        const next = prev - 1;
        emit(next);
        return next;
      });
    }, 1000);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, presetId]);

  useEffect(() => {
    return () => {
      emitPluginEvent('timer-tick', null);
    };
  }, []);

  const applyPreset = (id: '25' | '50' | '5') => {
    const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0];
    setPresetId(id);
    setPhase(id === '5' ? 'break' : 'focus');
    setRunning(false);
    setRemainingSec(preset.focusSec);
    emitPluginEvent('timer-tick', null);
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Timer className="w-3.5 h-3.5 text-metro-accent" />
          <span>{phase === 'focus' ? 'Focus' : 'Break'}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close timer"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 flex flex-col items-center gap-3">
        <div className="text-4xl font-mono font-bold tabular-nums tracking-tight text-metro-ink">
          {formatClock(remainingSec)}
        </div>

        <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
          {PRESETS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`h-7 px-3 text-[11px] font-mono cursor-pointer ${
                idx > 0 ? 'border-l border-metro-border' : ''
              } ${
                presetId === p.id
                  ? 'bg-metro-ink text-metro-bg font-semibold'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex-1 h-9 bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset(presetId)}
            title="Reset timer"
            aria-label="Reset timer"
            className="h-9 w-9 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Minimal daily streak row */}
      <div className="px-3 py-2.5 border-t border-metro-border bg-metro-bg grid grid-cols-3 gap-2 text-center">
        <div className="flex flex-col items-center">
          <span className="flex items-center gap-1 text-xs font-mono font-bold tabular-nums text-metro-ink">
            <Flame className="w-3 h-3 text-metro-warn" />
            {stats.streakDays}
          </span>
          <span className="text-[10px] text-metro-muted">Streak</span>
        </div>
        <div className="flex flex-col items-center border-x border-metro-border">
          <span className="flex items-center gap-1 text-xs font-mono font-bold tabular-nums text-metro-ink">
            <CheckCircle2 className="w-3 h-3 text-metro-success" />
            {stats.todayReviewed}
          </span>
          <span className="text-[10px] text-metro-muted">Today</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-xs font-mono font-bold tabular-nums text-metro-ink">
            {stats.sessionsCompletedToday}
          </span>
          <span className="text-[10px] text-metro-muted">Sessions</span>
        </div>
      </div>
    </div>
  );
};

export default StudyTimerPlugin;
