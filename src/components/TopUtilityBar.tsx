import React from 'react';
import {
  Library,
  Layers,
  BookOpenText,
  X,
  Cpu,
  Cloud,
  Settings,
  ScrollText,
  FileText,
  GraduationCap,
  Search,
  ListX,
} from 'lucide-react';
import type { LexiconDocument, ReaderMode } from '../db/schema';

interface TopUtilityBarProps {
  openDocs: LexiconDocument[];
  activeDocId: string | null;
  readerMode: ReaderMode;
  leftPaneOpen: boolean;
  rightPaneOpen: boolean;
  libraryOpen?: boolean;
  aiEnabled: boolean;
  aiEngineLabel: string;
  aiIsCloud: boolean;
  aiIsWebLLM: boolean;
  totalDueCount?: number;
  onOpenLibrary: () => void;
  onToggleLeftPane: () => void;
  onToggleRightPane: () => void;
  onOpenStudyMode: () => void;
  searchOpen?: boolean;
  onToggleSearch: () => void;
  onSelectDocTab: (docId: string) => void;
  onCloseDocTab: (docId: string) => void;
  onCloseAllTabs?: () => void;
  onChangeReaderMode: (mode: ReaderMode) => void;
  onOpenAiConfig: () => void;
  onOpenSettings: () => void;
  pinnedPluginsSlot?: React.ReactNode;
}

const iconBtnBase =
  'h-7 w-7 flex items-center justify-center rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent';

const TopUtilityBarInner: React.FC<TopUtilityBarProps> = ({
  openDocs,
  activeDocId,
  readerMode,
  leftPaneOpen,
  rightPaneOpen,
  libraryOpen = false,
  aiEnabled,
  aiEngineLabel,
  aiIsCloud,
  aiIsWebLLM,
  totalDueCount = 0,
  onOpenLibrary,
  onToggleLeftPane,
  onToggleRightPane,
  onOpenStudyMode,
  searchOpen = false,
  onToggleSearch,
  onSelectDocTab,
  onCloseDocTab,
  onCloseAllTabs,
  onChangeReaderMode,
  onOpenAiConfig,
  onOpenSettings,
  pinnedPluginsSlot,
}) => {
  return (
    <header
      data-ui-id="top-utility-bar"
      className="h-10 shrink-0 bg-metro-surface border-b border-metro-border flex items-center justify-between px-2 gap-2 select-none overflow-hidden"
    >
      {/* Left icon instruments */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          data-ui-id="btn-library-drawer"
          onClick={onOpenLibrary}
          title={libraryOpen ? 'Library (Active)' : 'Library'}
          aria-label="Toggle PDF Library"
          aria-pressed={libraryOpen}
          className={`${iconBtnBase} ${
            libraryOpen
              ? 'bg-metro-accent text-metro-accent-ink'
              : 'text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <Library className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui-id="toggle-left-pane"
          onClick={onToggleLeftPane}
          title={leftPaneOpen ? 'Hide Flashcards' : 'Flashcards'}
          aria-label={leftPaneOpen ? 'Hide Flashcards Panel' : 'Show Flashcards Panel'}
          aria-pressed={leftPaneOpen}
          className={`${iconBtnBase} ${
            leftPaneOpen
              ? 'bg-metro-accent text-metro-accent-ink'
              : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui-id="btn-study-mode"
          onClick={onOpenStudyMode}
          title={totalDueCount > 0 ? `Study Mode (${totalDueCount} due)` : 'Study Mode'}
          aria-label={totalDueCount > 0 ? `Open Study Mode (${totalDueCount} due)` : 'Open Study Mode'}
          className={`${iconBtnBase} relative text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt`}
        >
          <GraduationCap className="w-4 h-4" />
          {totalDueCount > 0 && (
            <span
              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-metro-accent"
              aria-hidden="true"
            />
          )}
        </button>

        <span className="h-4 w-px bg-metro-border mx-1 shrink-0" aria-hidden="true" />
      </div>

      {/* Center: Quiet underline document tabs */}
      <div
        data-ui-id="open-docs-tabs"
        className="flex-1 min-w-0 h-full flex items-center gap-1 overflow-x-auto no-scrollbar"
      >
        {openDocs.map((doc) => {
          const isActive = !libraryOpen && doc.id === activeDocId;
          return (
            <div
              key={doc.id}
              onClick={() => onSelectDocTab(doc.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              title={doc.title}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseDocTab(doc.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDocTab(doc.id);
                }
              }}
              className={`h-full max-w-[210px] flex items-center gap-1.5 px-2.5 text-xs border-b-2 cursor-pointer shrink-0 whitespace-nowrap ${
                isActive
                  ? 'border-b-metro-accent text-metro-ink font-semibold bg-metro-bg/60'
                  : 'border-b-transparent text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt/60'
              }`}
            >
              <span className="truncate">{doc.title}</span>
              <button
                type="button"
                title={`Close ${doc.title}`}
                aria-label={`Close ${doc.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseDocTab(doc.id);
                }}
                className="p-0.5 hover:bg-metro-border/70 text-metro-muted hover:text-metro-ink rounded-[1px] shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
        {openDocs.length > 1 && onCloseAllTabs && (
          <button
            type="button"
            data-ui-id="btn-close-all-tabs"
            onClick={onCloseAllTabs}
            title="Close all tabs"
            aria-label="Close all tabs"
            className="ml-0.5 h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt shrink-0 cursor-pointer"
          >
            <ListX className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Right icon instruments */}
      <div className="flex items-center gap-1 shrink-0">
        {pinnedPluginsSlot}
        <span className="h-4 w-px bg-metro-border mx-1 shrink-0" aria-hidden="true" />

        <button
          type="button"
          data-ui-id="btn-doc-search"
          onClick={onToggleSearch}
          title="Search documents (Ctrl/Cmd+F)"
          aria-label="Search documents"
          aria-pressed={searchOpen}
          className={`${iconBtnBase} ${
            searchOpen
              ? 'bg-metro-accent text-metro-accent-ink'
              : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui-id="reader-mode-switch"
          onClick={() =>
            onChangeReaderMode(readerMode === 'continuous' ? 'single' : 'continuous')
          }
          title={readerMode === 'continuous' ? 'Continuous' : 'Single page'}
          aria-label={
            readerMode === 'continuous'
              ? 'Page flow: Continuous. Switch to Single Page'
              : 'Page flow: Single. Switch to Continuous Scroll'
          }
          className={`${iconBtnBase} text-metro-accent hover:bg-metro-surface-alt`}
        >
          {readerMode === 'continuous' ? (
            <ScrollText className="w-4 h-4" />
          ) : (
            <FileText className="w-4 h-4" />
          )}
        </button>

        {aiEnabled && (
          <button
            type="button"
            data-ui-id="ai-engine-pill"
            onClick={onOpenAiConfig}
            title={aiEngineLabel}
            aria-label={`Configure AI (${aiEngineLabel})`}
            className={`${iconBtnBase} ${
              aiIsCloud || aiIsWebLLM
                ? 'bg-metro-accent-soft text-metro-accent'
                : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
            }`}
          >
            {aiIsCloud ? (
              <Cloud className="w-4 h-4" />
            ) : (
              <Cpu className="w-4 h-4" />
            )}
          </button>
        )}

        <button
          type="button"
          data-ui-id="toggle-right-pane"
          onClick={onToggleRightPane}
          title={rightPaneOpen ? 'Hide Study Drawer' : 'Study Drawer'}
          aria-label={rightPaneOpen ? 'Hide Study Drawer' : 'Show Study Drawer'}
          aria-pressed={rightPaneOpen}
          className={`${iconBtnBase} ${
            rightPaneOpen
              ? 'bg-metro-accent text-metro-accent-ink'
              : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
          }`}
        >
          <BookOpenText className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui-id="btn-app-settings"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Workspace Settings"
          className={`${iconBtnBase} text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt`}
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

export const TopUtilityBar: React.FC<TopUtilityBarProps> = React.memo(TopUtilityBarInner);
