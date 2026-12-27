import React, { useEffect, useState } from 'react';
import { Bird, Headphones, Plus, RotateCcw, X } from 'lucide-react';
import { emitPluginEvent, onPluginEvent } from '../registry';
import type { PluginComponentProps } from '../types';
import {
  BUDDY_CHARACTERS,
  DEFAULT_STUDY_BUDDY_STATE,
  loadStudyBuddyState,
  playBuddyChime,
  saveStudyBuddyState,
  type BuddyAmbientSound,
  type BuddyFinish,
  type StudyBuddyState,
} from './storage';
import { StudyCharacter2D, type BuddyMode } from './StudyCharacter2D';

type SettingsTab = 'pet' | 'focus' | 'sound';

const FINISH_OPTIONS: Array<{ id: BuddyFinish; label: string; swatchClass: string }> = [
  { id: 'porcelain', label: 'Porcelain', swatchClass: 'bg-[#d9cbb7]' },
  { id: 'sage', label: 'Sage', swatchClass: 'bg-[#8ea38b]' },
  { id: 'cobalt', label: 'Cobalt', swatchClass: 'bg-[#45608a]' },
];

const BREAK_INTERVALS = [15, 25, 45, 60];
const BREAK_DURATIONS = [3, 5, 10];
const DAILY_GOALS = [0, 10, 20, 30, 50];
const TIP_INTERVALS = [5, 8, 15];

const AMBIENT_OPTIONS: Array<{ id: BuddyAmbientSound; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown' },
  { id: 'rain', label: 'Rain' },
];

const PREVIEW_MODES: Array<{ id: BuddyMode; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'happy', label: 'Happy' },
  { id: 'celebrate', label: 'Cheer' },
  { id: 'tip', label: 'Tip' },
  { id: 'thinking', label: 'Think' },
  { id: 'encourage', label: 'Boost' },
  { id: 'eye', label: 'Eyes' },
  { id: 'hydration', label: 'Water' },
  { id: 'posture', label: 'Posture' },
  { id: 'sleepy', label: 'Nap' },
  { id: 'break', label: 'Break' },
  { id: 'paused', label: 'Pause' },
];

const BIRD_CHARACTERS = BUDDY_CHARACTERS.filter((c) => c.kind === 'bird');
const ANIMAL_CHARACTERS = BUDDY_CHARACTERS.filter((c) => c.kind === 'animal');

const StudyBuddyPlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [state, setState] = useState<StudyBuddyState>(() => loadStudyBuddyState());
  const [activeTab, setActiveTab] = useState<SettingsTab>('pet');
  const [previewMode, setPreviewMode] = useState<BuddyMode>('happy');
  const [reminderDraft, setReminderDraft] = useState('');

  useEffect(() => {
    return onPluginEvent('study-buddy-changed', (next) => setState(next));
  }, []);

  const update = (patch: Partial<StudyBuddyState>) => {
    const next = saveStudyBuddyState({ ...state, ...patch });
    setState(next);
  };

  const handlePreview = (mode: BuddyMode) => {
    setPreviewMode(mode);
    emitPluginEvent('study-buddy-preview', { mode });
  };

  const handleAddReminder = () => {
    const trimmed = reminderDraft.trim().slice(0, 120);
    if (!trimmed || state.customReminders.length >= 12) return;
    if (state.customReminders.includes(trimmed)) {
      setReminderDraft('');
      return;
    }
    update({ customReminders: [...state.customReminders, trimmed] });
    setReminderDraft('');
  };

  const handleRemoveReminder = (index: number) => {
    update({
      customReminders: state.customReminders.filter((_, i) => i !== index),
    });
  };

  const renderCharacterButton = (ch: (typeof BUDDY_CHARACTERS)[number]) => {
    const active = state.character === ch.id;
    return (
      <button
        key={ch.id}
        type="button"
        aria-pressed={active}
        onClick={() => update({ character: ch.id })}
        className={`py-1.5 px-1 border rounded-[2px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
          active
            ? 'border-metro-accent bg-metro-accent-soft text-metro-ink font-semibold'
            : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
        }`}
      >
        <StudyCharacter2D
          character={ch.id}
          mode={active ? previewMode : 'idle'}
          finish={state.finish}
          lookX={0}
          lookY={0}
          className="w-9 h-8 pointer-events-none"
        />
        <span className="text-[10px] leading-none">{ch.label}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col w-[300px] sm:w-[320px] max-w-[calc(100vw-24px)]">
      {/* Header */}
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Bird className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Study Buddy</span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={state.visible}
            aria-label="Toggle Study Buddy visibility"
            onClick={() => update({ visible: !state.visible, minimized: false })}
            className={`h-6 px-2 border text-[10px] font-mono font-semibold rounded-[2px] cursor-pointer ${
              state.visible
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
            }`}
          >
            {state.visible ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study Buddy settings"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Study Buddy settings sections"
        className="grid grid-cols-3 border-b border-metro-border bg-metro-bg"
      >
        {(
          [
            { id: 'pet', label: 'Pet' },
            { id: 'focus', label: 'Focus' },
            { id: 'sound', label: 'Sound & Notes' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 text-[11px] font-medium border-b-2 cursor-pointer ${
                active
                  ? 'border-metro-accent text-metro-ink bg-metro-surface font-semibold'
                  : 'border-transparent text-metro-muted hover:text-metro-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active tab body */}
      <div className="p-3 space-y-3 bg-metro-surface max-h-[420px] overflow-y-auto">
        {activeTab === 'pet' && (
          <>
            {/* Pet name */}
            <div className="flex items-center gap-2">
              <label htmlFor="buddy-pet-name" className="text-[11px] text-metro-ink shrink-0">
                Name
              </label>
              <input
                id="buddy-pet-name"
                type="text"
                maxLength={20}
                value={state.petName}
                onChange={(e) => update({ petName: e.target.value.slice(0, 20) })}
                placeholder="Optional pet name"
                className="flex-1 h-7 px-2 border border-metro-border bg-metro-bg rounded-[2px] text-[11px] text-metro-ink placeholder:text-metro-muted focus:outline-none focus:border-metro-accent"
              />
            </div>

            {/* 12 companions (4 birds + 8 animals) */}
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="text-[10.5px] font-medium text-metro-muted">Birds</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {BIRD_CHARACTERS.map(renderCharacterButton)}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[10.5px] font-medium text-metro-muted">Animals</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ANIMAL_CHARACTERS.map(renderCharacterButton)}
                </div>
              </div>
            </div>

            {/* Ceramic finish */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-metro-ink">Finish</div>
              <div className="grid grid-cols-3 gap-1.5">
                {FINISH_OPTIONS.map((opt) => {
                  const active = state.finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ finish: opt.id })}
                      className={`h-7 px-2 border rounded-[2px] flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                        active
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-[1px] shrink-0 border border-black/10 ${opt.swatchClass}`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Corner / dragged position */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-metro-ink">Corner</span>
                {state.customPos && (
                  <button
                    type="button"
                    onClick={() => update({ customPos: null })}
                    className="text-[10.5px] text-metro-accent hover:underline cursor-pointer"
                  >
                    Reset spot
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'bottom-left', label: 'Bottom left' },
                    { id: 'bottom-right', label: 'Bottom right' },
                  ] as const
                ).map((opt) => {
                  const active = !state.customPos && state.corner === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ corner: opt.id, customPos: null })}
                      className={`h-7 px-2 border rounded-[2px] text-[11px] font-medium cursor-pointer ${
                        active
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-ink'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live animation preview */}
            <div className="space-y-1.5 border-t border-metro-border pt-2.5">
              <div className="text-[11px] text-metro-ink">Preview animations</div>
              <div className="grid grid-cols-4 gap-1">
                {PREVIEW_MODES.map((m) => {
                  const active = previewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handlePreview(m.id)}
                      className={`h-6 px-1 border rounded-[2px] text-[10px] font-medium cursor-pointer ${
                        active
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'focus' && (
          <>
            {/* Daily card goal */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-metro-ink">Daily card goal</div>
              <div className="grid grid-cols-5 gap-1">
                {DAILY_GOALS.map((goal) => {
                  const active = state.dailyGoal === goal;
                  return (
                    <button
                      key={goal}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ dailyGoal: goal })}
                      className={`h-7 border rounded-[2px] text-[10.5px] font-mono tabular-nums cursor-pointer ${
                        active
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {goal === 0 ? 'Off' : goal}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Break schedule */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="text-[11px] text-metro-ink">Break every</div>
                <div className="grid grid-cols-4 gap-1">
                  {BREAK_INTERVALS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={state.breakIntervalMin === m}
                      onClick={() => update({ breakIntervalMin: m })}
                      className={`h-6 border rounded-[2px] text-[10px] font-mono tabular-nums cursor-pointer ${
                        state.breakIntervalMin === m
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-metro-ink">Break length</div>
                <div className="grid grid-cols-3 gap-1">
                  {BREAK_DURATIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={state.breakDurationMin === m}
                      onClick={() => update({ breakDurationMin: m })}
                      className={`h-6 border rounded-[2px] text-[10px] font-mono tabular-nums cursor-pointer ${
                        state.breakDurationMin === m
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Behavior toggles */}
            <div className="space-y-2 border-t border-metro-border pt-2.5">
              {(
                [
                  {
                    key: 'quietMode',
                    label: 'Quiet mode (silent cues)',
                    checked: state.quietMode,
                  },
                  {
                    key: 'syncTimer',
                    label: 'Sync with Study Timer',
                    checked: state.syncTimer,
                  },
                  {
                    key: 'idleNapEnabled',
                    label: 'Idle nap after 5m',
                    checked: state.idleNapEnabled,
                  },
                  {
                    key: 'eyeRestEnabled',
                    label: '20-20-20 eye rest reminders',
                    checked: state.eyeRestEnabled,
                  },
                  {
                    key: 'hydrationEnabled',
                    label: 'Hydration & posture cues',
                    checked: state.hydrationEnabled,
                  },
                  {
                    key: 'autoTipsEnabled',
                    label: 'Periodic tips',
                    checked: state.autoTipsEnabled,
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 text-[11px] text-metro-ink cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => update({ [item.key]: e.target.checked })}
                    className="accent-metro-accent cursor-pointer"
                  />
                </label>
              ))}

              {state.autoTipsEnabled && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-metro-muted">Tip rotation</span>
                  <div className="flex items-center gap-1">
                    {TIP_INTERVALS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={state.tipIntervalMin === m}
                        onClick={() => update({ tipIntervalMin: m })}
                        className={`h-6 px-2 border rounded-[2px] text-[10px] font-mono tabular-nums cursor-pointer ${
                          state.tipIntervalMin === m
                            ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                            : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'sound' && (
          <>
            {/* Ambient sound */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] text-metro-ink">
                <Headphones className="w-3.5 h-3.5 text-metro-muted" />
                <span>Ambient sound</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {AMBIENT_OPTIONS.map((opt) => {
                  const active = state.ambientSound === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => update({ ambientSound: opt.id })}
                      className={`h-7 border rounded-[2px] text-[11px] font-medium cursor-pointer ${
                        active
                          ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                          : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {state.ambientSound !== 'off' && (
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10.5px] text-metro-muted">
                    <span>Volume</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(state.ambientVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={Math.round(state.ambientVolume * 100)}
                    onChange={(e) =>
                      update({ ambientVolume: Number(e.target.value) / 100 })
                    }
                    aria-label="Ambient sound volume"
                    className="w-full accent-metro-accent cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Gentle chimes */}
            <label className="flex items-center justify-between gap-2 text-[11px] text-metro-ink border-t border-metro-border pt-2.5 cursor-pointer">
              <span>Gentle chimes on breaks & goals</span>
              <input
                type="checkbox"
                checked={state.soundEnabled}
                onChange={(e) => {
                  const val = e.target.checked;
                  update({ soundEnabled: val });
                  if (val) playBuddyChime('chirp');
                }}
                className="accent-metro-accent cursor-pointer"
              />
            </label>

            {/* Custom reminders & quotes */}
            <div className="space-y-2 border-t border-metro-border pt-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-metro-ink">Personal reminders & quotes</span>
                <span className="text-[10px] font-mono tabular-nums text-metro-muted">
                  {state.customReminders.length}/12
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={120}
                  value={reminderDraft}
                  onChange={(e) => setReminderDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddReminder();
                    }
                  }}
                  disabled={state.customReminders.length >= 12}
                  placeholder="Add a cue or quote…"
                  className="flex-1 h-7 px-2 border border-metro-border bg-metro-bg rounded-[2px] text-[11px] text-metro-ink placeholder:text-metro-muted disabled:opacity-50 focus:outline-none focus:border-metro-accent"
                />
                <button
                  type="button"
                  onClick={handleAddReminder}
                  disabled={!reminderDraft.trim() || state.customReminders.length >= 12}
                  aria-label="Add reminder"
                  className="h-7 px-2 border border-metro-border bg-metro-bg hover:bg-metro-surface-alt text-metro-ink rounded-[2px] flex items-center gap-1 text-[11px] disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </div>

              {state.customReminders.length === 0 ? (
                <div className="text-[10.5px] text-metro-muted">
                  Your notes weave into periodic tips automatically.
                </div>
              ) : (
                <ul className="space-y-1 max-h-[140px] overflow-y-auto">
                  {state.customReminders.map((note, idx) => (
                    <li
                      key={`${idx}-${note}`}
                      className="flex items-start justify-between gap-1.5 px-2 py-1.5 border border-metro-border bg-metro-bg rounded-[2px] text-[10.5px] text-metro-ink leading-snug"
                    >
                      <span className="break-words min-w-0 flex-1">{note}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveReminder(idx)}
                        aria-label={`Remove reminder ${idx + 1}`}
                        className="shrink-0 h-4 w-4 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-2 border-t border-metro-border bg-metro-bg flex items-center justify-end">
        <button
          type="button"
          onClick={() => {
            update({ ...DEFAULT_STUDY_BUDDY_STATE, visible: state.visible });
            setReminderDraft('');
            setPreviewMode('happy');
          }}
          className="h-7 px-2.5 border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink text-[11px] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};

export default StudyBuddyPlugin;
