import React from 'react';
import { GraduationCap, Pencil, Plus } from 'lucide-react';

export type CardsPanelTab = 'review' | 'create';

interface CardsModeSwitchProps {
  activeTab: CardsPanelTab;
  dueCount: number;
  isEditing: boolean;
  onChangeTab: (tab: CardsPanelTab) => void;
}

/**
 * Unified Study | Create segmented switch inside the Flashcards panel.
 * Review and Study are merged into a single Study mode (with an expand button
 * in the header to pop Study out into the full-screen multi-deck session).
 */
export const CardsModeSwitch: React.FC<CardsModeSwitchProps> = ({
  activeTab,
  dueCount,
  isEditing,
  onChangeTab,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Study and Create modes"
      className="grid grid-cols-2 border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'review'}
        onClick={() => onChangeTab('review')}
        title={`Study (${dueCount} due)`}
        aria-label={`Study (${dueCount} due)`}
        className={`h-7 px-2 text-[11px] font-mono font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
          activeTab === 'review'
            ? 'bg-metro-accent text-metro-accent-ink'
            : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
        }`}
      >
        <GraduationCap className="w-3.5 h-3.5 shrink-0" />
        <span>Study</span>
        {dueCount > 0 && <span className="tabular-nums opacity-90">{dueCount}</span>}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'create'}
        onClick={() => onChangeTab('create')}
        title={isEditing ? 'Edit card' : 'Create card'}
        aria-label={isEditing ? 'Edit card' : 'Create card'}
        className={`h-7 px-2 text-[11px] font-mono font-semibold flex items-center justify-center gap-1.5 border-l border-metro-border cursor-pointer whitespace-nowrap ${
          activeTab === 'create'
            ? 'bg-metro-accent text-metro-accent-ink'
            : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
        }`}
      >
        {isEditing ? (
          <Pencil className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Plus className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{isEditing ? 'Edit' : 'Create'}</span>
      </button>
    </div>
  );
};
