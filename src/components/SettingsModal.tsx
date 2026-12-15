import React from 'react';
import { X, Sun, Moon, BookOpen, Cpu, HelpCircle, Sparkles } from 'lucide-react';
import type { AppTheme } from '../db/schema';

interface SettingsModalProps {
  open: boolean;
  theme: AppTheme;
  aiEnabled: boolean;
  aiEngineLabel: string;
  importedModelCount: number;
  onClose: () => void;
  onChangeTheme: (theme: AppTheme) => void;
  onToggleAiEnabled: (enabled: boolean) => void;
  onOpenAiImport: (tab: 'local' | 'guide') => void;
  onResetDemoCorpus: () => void;
}

const THEMES: Array<{
  id: AppTheme;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  swatches: [string, string, string];
}> = [
  {
    id: 'high-contrast-light',
    label: 'High-Contrast Light',
    desc: 'Pure white paper canvas with crisp 1px slate rules and cobalt accent.',
    icon: Sun,
    swatches: ['#FFFFFF', '#0A0C10', '#0047CC'],
  },
  {
    id: 'true-black-oled',
    label: 'True-Black OLED',
    desc: 'Zero-emission #000000 OLED surfaces with inverted high-contrast PDF rendering.',
    icon: Moon,
    swatches: ['#000000', '#F8FAFC', '#38BDF8'],
  },
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    desc: 'Low-glare archival rag-paper tone tuned for extended reading sessions.',
    icon: BookOpen,
    swatches: ['#F6F1E5', '#1B1713', '#9A3412'],
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  theme,
  aiEnabled,
  aiEngineLabel,
  importedModelCount,
  onClose,
  onChangeTheme,
  onToggleAiEnabled,
  onOpenAiImport,
  onResetDemoCorpus,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Appearance and Preferences"
    >
      <div
        className="w-full max-w-md bg-metro-bg border border-metro-border rounded-[2px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-11 px-4 bg-metro-surface border-b border-metro-border flex items-center justify-between">
          <span className="text-sm font-bold text-metro-ink">Workspace Settings</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[82dvh] overflow-y-auto">
          {/* Master AI Features Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 border border-metro-border bg-metro-surface p-3 rounded-[2px]">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                  <Sparkles className="w-3.5 h-3.5 text-metro-accent shrink-0" />
                  <span>AI Features</span>
                </div>
                <p className="text-[11px] text-metro-muted">
                  {aiEnabled
                    ? 'AI tools are visible in the selection bar, Flashcards panel, and top toolbar.'
                    : 'All AI buttons and panels are hidden across the workspace.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={aiEnabled}
                data-ui-id="toggle-ai-enabled"
                onClick={() => onToggleAiEnabled(!aiEnabled)}
                className={`h-7 px-3 border text-xs font-semibold rounded-[2px] shrink-0 cursor-pointer ${
                  aiEnabled
                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                    : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                }`}
              >
                {aiEnabled ? 'On' : 'Off'}
              </button>
            </div>

            {aiEnabled && (
              <div className="border border-metro-border bg-metro-surface p-3 rounded-[2px] space-y-2.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                    <Cpu className="w-3.5 h-3.5 text-metro-accent" />
                    <span>{aiEngineLabel}</span>
                  </div>
                  <p className="text-[11px] text-metro-muted">
                    {importedModelCount > 0
                      ? `${importedModelCount} Hugging Face MLC model${importedModelCount > 1 ? 's' : ''} imported locally.`
                      : 'No base AI bundled. Import any MLC model from Hugging Face to run locally in WebGPU.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAiImport('local');
                    }}
                    className="h-7 px-2.5 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] cursor-pointer"
                  >
                    Import / Manage AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAiImport('guide');
                    }}
                    className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs font-medium flex items-center gap-1 rounded-[2px] cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>HF Model Guide</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-metro-border pt-3 space-y-2">
            <div className="text-xs font-semibold text-metro-ink">High-Contrast Theme</div>
            <div className="space-y-2">
              {THEMES.map((t) => {
                const Icon = t.icon;
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeTheme(t.id)}
                    className={`w-full text-left p-3 border rounded-[2px] flex items-start justify-between gap-3 cursor-pointer ${
                      active
                        ? 'border-metro-accent bg-metro-accent-soft'
                        : 'border-metro-border bg-metro-bg hover:bg-metro-surface'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
                        <Icon className="w-3.5 h-3.5 text-metro-accent" />
                        <span>{t.label}</span>
                      </div>
                      <p className="text-[11px] text-metro-muted">{t.desc}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      {t.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-4 h-4 border border-metro-border"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-metro-border pt-3 flex items-center justify-between gap-3">
            <div className="text-[11px] text-metro-muted">
              Re-seed built-in sample PDFs if removed.
            </div>
            <button
              type="button"
              onClick={() => {
                onResetDemoCorpus();
                onClose();
              }}
              className="h-8 px-3 border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt text-xs font-medium rounded-[2px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Restore Samples
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
