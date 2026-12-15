import React from 'react';
import {
  Library,
  PanelLeft,
  PanelRight,
  X,
  Cpu,
  Cloud,
  Settings,
  ScrollText,
  FileText,
} from 'lucide-react';
import type { LexiconDocument, ReaderMode } from '../db/schema';

interface TopUtilityBarProps {
  openDocs: LexiconDocument[];
  activeDocId: string | null;
  readerMode: ReaderMode;
  leftPaneOpen: boolean;
  rightPaneOpen: boolean;
  aiEnabled: boolean;
  aiEngineLabel: string;
  aiIsCloud: boolean;
  aiIsWebLLM: boolean;
  onOpenLibrary: () => void;
  onToggleLeftPane: () => void;
  onToggleRightPane: () => void;
  onSelectDocTab: (docId: string) => void;
  onCloseDocTab: (docId: string) => void;
  onChangeReaderMode: (mode: ReaderMode) => void;
  onOpenAiConfig: () => void;
  onOpenSettings: () => void;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  openDocs,
  activeDocId,
  readerMode,
  leftPaneOpen,
  rightPaneOpen,
  aiEnabled,
  aiEngineLabel,
  aiIsCloud,
  aiIsWebLLM,
  onOpenLibrary,
  onToggleLeftPane,
  onToggleRightPane,
  onSelectDocTab,
  onCloseDocTab,
  onChangeReaderMode,
  onOpenAiConfig,
  onOpenSettings,
}) => {
  return (
    <header
      data-ui-id="top-utility-bar"
      className="h-11 shrink-0 bg-metro-surface border-b border-metro-border flex items-center justify-between px-2 gap-2 select-none overflow-hidden"
    >
      {/* Left utility group: Icon-only Library + Left Pane toggle + Wordmark */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          data-ui-id="btn-library-drawer"
          onClick={onOpenLibrary}
          title="PDF Library"
          aria-label="Open PDF Library"
          className="h-8 w-8 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent"
        >
          <Library className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui-id="toggle-left-pane"
          onClick={onToggleLeftPane}
          title={leftPaneOpen ? 'Hide Flashcards Panel' : 'Show Flashcards Panel'}
          aria-label={leftPaneOpen ? 'Hide Flashcards Panel' : 'Show Flashcards Panel'}
          aria-pressed={leftPaneOpen}
          className={`h-8 w-8 flex items-center justify-center border border-metro-border rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent ${
            leftPaneOpen
              ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
              : 'bg-metro-bg text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <span className="hidden lg:inline-block pl-2 pr-1 text-sm font-bold tracking-tight text-metro-ink whitespace-nowrap shrink-0">
          Lexicon
        </span>
      </div>

      {/* Center: Open Document Tabs */}
      <div
        data-ui-id="open-docs-tabs"
        className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
      >
        {openDocs.map((doc) => {
          const isActive = doc.id === activeDocId;
          return (
            <div
              key={doc.id}
              onClick={() => onSelectDocTab(doc.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDocTab(doc.id);
                }
              }}
              className={`h-8 max-w-[230px] flex items-center gap-1.5 px-2.5 border text-xs rounded-[2px] cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-metro-bg text-metro-ink border-metro-ink font-semibold'
                  : 'bg-metro-surface-alt text-metro-muted border-metro-border hover:text-metro-ink'
              }`}
            >
              <span className="truncate">{doc.title}</span>
              {openDocs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Close ${doc.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseDocTab(doc.id);
                  }}
                  className="p-0.5 hover:bg-metro-border text-metro-muted hover:text-metro-ink rounded-[1px] shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Right utility group: Icon-only Reader Mode + Icon-only Local/Cloud AI + Right Pane + Settings */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Continuous vs Single Page Switch (icon-only) */}
        <div
          data-ui-id="reader-mode-switch"
          className="flex h-8 border border-metro-border bg-metro-bg rounded-[2px] shrink-0"
          role="group"
          aria-label="Reader layout mode"
        >
          <button
            type="button"
            onClick={() => onChangeReaderMode('continuous')}
            title="Continuous Scroll View"
            aria-label="Continuous Scroll View"
            aria-pressed={readerMode === 'continuous'}
            className={`w-8 h-full flex items-center justify-center cursor-pointer ${
              readerMode === 'continuous'
                ? 'bg-metro-accent text-metro-accent-ink'
                : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <ScrollText className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeReaderMode('single')}
            title="Single Page View"
            aria-label="Single Page View"
            aria-pressed={readerMode === 'single'}
            className={`w-8 h-full flex items-center justify-center border-l border-metro-border cursor-pointer ${
              readerMode === 'single'
                ? 'bg-metro-accent text-metro-accent-ink'
                : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            <FileText className="w-4 h-4" />
          </button>
        </div>

        {/* AI Engine selector trigger (hidden completely when AI is turned off) */}
        {aiEnabled && (
          <button
            type="button"
            data-ui-id="ai-engine-pill"
            onClick={onOpenAiConfig}
            title={`AI: ${aiEngineLabel} — Click to import a Hugging Face MLC model or manage custom API`}
            aria-label={`Import or configure AI (${aiEngineLabel})`}
            className={`h-8 w-8 flex items-center justify-center border rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent ${
              aiIsCloud || aiIsWebLLM
                ? 'bg-metro-accent-soft text-metro-accent border-metro-accent'
                : 'bg-metro-bg text-metro-ink border-metro-border hover:bg-metro-surface-alt'
            }`}
          >
            {aiIsCloud ? (
              <Cloud className="w-4 h-4" />
            ) : (
              <Cpu className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Right pane toggle */}
        <button
          type="button"
          data-ui-id="toggle-right-pane"
          onClick={onToggleRightPane}
          title={rightPaneOpen ? 'Hide Study Drawer (Outline, Marks & Concepts)' : 'Show Study Drawer (Outline, Marks & Concepts)'}
          aria-label={rightPaneOpen ? 'Hide Study Drawer' : 'Show Study Drawer'}
          aria-pressed={rightPaneOpen}
          className={`h-8 w-8 flex items-center justify-center border border-metro-border rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent ${
            rightPaneOpen
              ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
              : 'bg-metro-bg text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>

        {/* App settings */}
        <button
          type="button"
          data-ui-id="btn-app-settings"
          onClick={onOpenSettings}
          title="Themes & Workspace Settings"
          aria-label="Themes and Workspace Settings"
          className="h-8 w-8 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
