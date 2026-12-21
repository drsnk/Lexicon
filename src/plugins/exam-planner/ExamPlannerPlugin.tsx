import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, GraduationCap, Plus, Trash2, X } from 'lucide-react';
import { getAllFlashcards, type FlashcardRecord } from '../../db/schema';
import type { PluginComponentProps } from '../types';

interface ExamPlan {
  id: string;
  title: string;
  examDate: string; // YYYY-MM-DD
  docIds: string[];
}

const STORAGE_KEY = 'lexicon-exam-plans-v1';

function loadPlans(): ExamPlan[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ExamPlan[]) : [];
  } catch {
    return [];
  }
}

function savePlans(plans: ExamPlan[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // ignore
  }
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T23:59:59`).getTime();
  const now = Date.now();
  return Math.max(0, Math.ceil((target - now) / 86_400_000));
}

const ExamPlannerPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [plans, setPlans] = useState<ExamPlan[]>(() => loadPlans());
  const [cards, setCards] = useState<FlashcardRecord[]>([]);
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [selectedDocs, setSelectedDocs] = useState<string[]>(() =>
    ctx.activeDocId ? [ctx.activeDocId] : []
  );

  useEffect(() => {
    getAllFlashcards()
      .then(setCards)
      .catch(() => setCards([]));
  }, []);

  const addPlan = () => {
    if (!title.trim() || !examDate) return;
    const next: ExamPlan[] = [
      {
        id: `exam-${Date.now()}`,
        title: title.trim(),
        examDate,
        docIds: selectedDocs.length > 0 ? selectedDocs : ctx.documents.map((d) => d.id),
      },
      ...plans,
    ];
    setPlans(next);
    savePlans(next);
    setTitle('');
  };

  const removePlan = (id: string) => {
    const next = plans.filter((p) => p.id !== id);
    setPlans(next);
    savePlans(next);
  };

  const planStats = useMemo(() => {
    const now = Date.now();
    return plans.map((plan) => {
      const relevant = cards.filter((c) => plan.docIds.includes(c.docId));
      const due = relevant.filter((c) => c.dueDate <= now).length;
      const daysLeft = daysUntil(plan.examDate);
      const dailyQuota = daysLeft <= 0 ? relevant.length : Math.ceil(Math.max(due, relevant.length) / Math.max(1, daysLeft));
      return { plan, total: relevant.length, due, daysLeft, dailyQuota };
    });
  }, [plans, cards]);

  return (
    <div className="flex flex-col max-h-[80dvh]">
      <div className="h-10 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <CalendarClock className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Exam Cram Planner</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close exam planner"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 border-b border-metro-border bg-metro-surface space-y-2 shrink-0">
        <div className="grid grid-cols-[1fr_130px] gap-1.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Exam or milestone name…"
            className="h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink"
          />
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="h-7 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink"
          />
        </div>
        {ctx.documents.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {ctx.documents.map((d) => {
              const checked = selectedDocs.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() =>
                    setSelectedDocs((prev) =>
                      prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                    )
                  }
                  className={`h-5 px-1.5 text-[10px] border rounded-[2px] max-w-[160px] truncate cursor-pointer ${
                    checked
                      ? 'border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold'
                      : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                  }`}
                >
                  {d.title}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex justify-end">
          <button
            type="button"
            disabled={!title.trim()}
            onClick={addPlan}
            className="h-7 px-3 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Plan</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-metro-border/70 bg-metro-bg min-h-[140px]">
        {planStats.length === 0 ? (
          <div className="py-10 text-center text-xs text-metro-muted">
            Add an exam date to calculate your daily review target.
          </div>
        ) : (
          planStats.map(({ plan, total, due, daysLeft, dailyQuota }) => (
            <div key={plan.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-metro-ink truncate">{plan.title}</div>
                <div className="text-[10.5px] font-mono text-metro-muted tabular-nums">
                  {daysLeft === 0 ? 'Today' : `${daysLeft}d left`} · {due} due / {total} total ·{' '}
                  <span className="text-metro-accent font-semibold">{dailyQuota}/day</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    ctx.openStudyMode();
                  }}
                  title="Open Study Mode"
                  className="h-7 px-2 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[11px] font-semibold rounded-[2px] flex items-center gap-1 cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Study</span>
                </button>
                <button
                  type="button"
                  onClick={() => removePlan(plan.id)}
                  aria-label={`Delete ${plan.title}`}
                  className="h-7 w-7 flex items-center justify-center text-metro-muted hover:text-metro-danger cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ExamPlannerPlugin;
