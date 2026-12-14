import React, { useMemo, useState } from 'react';
import {
  Highlighter,
  BoxSelect,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Play,
  X,
  HelpCircle,
  Layers,
  Table2,
  FileText,
  NotebookPen,
} from 'lucide-react';
import {
  ALL_STUDY_TAGS,
  getStudyPageInfo,
  STUDY_TAG_LABELS,
  type FocusPinRecord,
  type HighlightRecord,
  type LexiconDocument,
  type NormalizedRect,
  type StudyTag,
} from '../db/schema';

export type FocusActionMode = 'mcq' | 'flashcards' | 'table' | 'image-occlusion' | 'summary' | 'cornell';

export interface FocusSelectionConfig {
  includeHighlights: boolean;
  includePins: boolean;
  activeTagFilter: StudyTag | 'all';
}

interface AIFocusToolProps {
  doc: LexiconDocument | null;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  focusConfig: FocusSelectionConfig;
  busy: boolean;
  onChangeFocusConfig: (next: FocusSelectionConfig) => void;
  onToggleHighlightTag: (highlightId: string, tag: StudyTag) => void;
  onTogglePinTag: (pinId: string, tag: StudyTag) => void;
  onRemoveFocusPin: (pinId: string) => void;
  onDeleteHighlight: (id: string) => void;
  onClearAllFocusPins: () => void;
  onActivateReaderTool: (tool: 'select-region' | 'image-occlusion' | 'ocr') => void;
  onJumpToPin: (target: { docId: string; page: number; bbox?: NormalizedRect; flash?: boolean }) => void;
  onRunFocusAction: (mode: FocusActionMode) => void;
}

const ACTION_MODES: Array<{
  id: FocusActionMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'mcq', label: 'Quiz', icon: HelpCircle },
  { id: 'flashcards', label: 'Cards', icon: Layers },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'image-occlusion', label: 'Occl', icon: ImageIcon },
  { id: 'summary', label: 'Sum', icon: FileText },
  { id: 'cornell', label: 'Notes', icon: NotebookPen },
];

export const AIFocusTool: React.FC<AIFocusToolProps> = ({
  doc,
  highlights,
  focusPins,
  focusConfig,
  busy,
  onChangeFocusConfig,
  onToggleHighlightTag,
  onTogglePinTag,
  onRemoveFocusPin,
  onDeleteHighlight,
  onClearAllFocusPins,
  onActivateReaderTool,
  onJumpToPin,
  onRunFocusAction,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [mode, setMode] = useState<FocusActionMode>('mcq');

  const tagCounts = useMemo(() => {
    const counts: Record<StudyTag, number> = {
      quiz: 0,
      cards: 0,
      table: 0,
      'image-occlusion': 0,
      summary: 0,
    };
    for (const h of highlights) {
      for (const t of h.tags ?? []) counts[t] += 1;
    }
    for (const p of focusPins) {
      for (const t of p.tags ?? []) counts[t] += 1;
    }
    return counts;
  }, [highlights, focusPins]);

  const combinedItems = useMemo(() => {
    const list: Array<{
      id: string;
      sourceType: 'highlight' | 'selection';
      page: number;
      label: string;
      tags: StudyTag[];
      bbox?: NormalizedRect;
      hasImage?: boolean;
    }> = [];

    if (focusConfig.includeHighlights) {
      for (const h of highlights) {
        const tags = h.tags ?? [];
        if (focusConfig.activeTagFilter !== 'all' && !tags.includes(focusConfig.activeTagFilter)) {
          continue;
        }
        list.push({
          id: h.id,
          sourceType: 'highlight',
          page: h.page,
          label: h.text,
          tags,
          bbox: h.rects[0],
        });
      }
    }

    if (focusConfig.includePins) {
      for (const p of focusPins) {
        const tags = p.tags ?? [];
        if (focusConfig.activeTagFilter !== 'all' && !tags.includes(focusConfig.activeTagFilter)) {
          continue;
        }
        list.push({
          id: p.id,
          sourceType: 'selection',
          page: p.page,
          label: p.label,
          tags,
          bbox: p.bbox,
          hasImage: Boolean(p.imageDataUrl),
        });
      }
    }

    return list.sort((a, b) => a.page - b.page);
  }, [highlights, focusPins, focusConfig]);

  const totalMarks = highlights.length + focusPins.length;
  const canGenerate = Boolean(doc) && combinedItems.length > 0;
  const activeModeLabel = ACTION_MODES.find((m) => m.id === mode)?.label ?? 'Quiz';

  return (
    <div
      data-ui-id="unified-ai-focus-tool"
      className="border-b border-metro-border bg-metro-surface shrink-0"
    >
      {/* Compact Header Strip */}
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
        >
          <Highlighter className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span className="text-xs font-bold text-metro-ink whitespace-nowrap">
            Selections &amp; Highlights
          </span>
          <span className="text-[11px] font-mono tabular-nums text-metro-muted truncate">
            {combinedItems.length} active
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {!expanded && (
            <button
              type="button"
              disabled={busy || !canGenerate}
              onClick={() => onRunFocusAction(mode)}
              className="h-6 px-2 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold flex items-center gap-1 rounded-[2px] whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Play className="w-2.5 h-2.5" />
              <span>Run {activeModeLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse Selection Studio' : 'Expand Selection Studio'}
            className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded Selection, Highlight & Tagging Studio */}
      {expanded && (
        <div className="px-2.5 pb-2.5 pt-1.5 space-y-2 border-t border-metro-border bg-metro-bg">
          {/* Quick PDF Capture Tools Row */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onActivateReaderTool('select-region')}
              disabled={!doc}
              title="Drag a box on the PDF to capture text or tables and tag them"
              className="h-7 px-2 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt text-metro-ink text-[11px] font-semibold flex items-center justify-center gap-1.5 rounded-[2px] cursor-pointer disabled:opacity-40"
            >
              <BoxSelect className="w-3.5 h-3.5 text-metro-accent shrink-0" />
              <span>Select Region / Table</span>
            </button>
            <button
              type="button"
              onClick={() => onActivateReaderTool('image-occlusion')}
              disabled={!doc}
              title="Drag over a diagram or figure to create an Image Occlusion card"
              className="h-7 px-2 border border-metro-border bg-metro-surface hover:bg-metro-surface-alt text-metro-ink text-[11px] font-semibold flex items-center justify-center gap-1.5 rounded-[2px] cursor-pointer disabled:opacity-40"
            >
              <ImageIcon className="w-3.5 h-3.5 text-metro-accent shrink-0" />
              <span>Image Occlusion</span>
            </button>
          </div>

          {/* Tag Filter Strip */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() =>
                onChangeFocusConfig({ ...focusConfig, activeTagFilter: 'all' })
              }
              className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer ${
                focusConfig.activeTagFilter === 'all'
                  ? 'bg-metro-ink text-metro-bg border-metro-ink font-semibold'
                  : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
              }`}
            >
              All ({totalMarks})
            </button>
            {ALL_STUDY_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  onChangeFocusConfig({
                    ...focusConfig,
                    activeTagFilter: focusConfig.activeTagFilter === tag ? 'all' : tag,
                  })
                }
                className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer ${
                  focusConfig.activeTagFilter === tag
                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                    : 'bg-metro-surface text-metro-muted border-metro-border hover:text-metro-ink'
                }`}
              >
                {STUDY_TAG_LABELS[tag]} ({tagCounts[tag]})
              </button>
            ))}
          </div>

          {/* Active Highlights & Tagged Selections List */}
          {combinedItems.length > 0 ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-metro-muted">
                <span>AI Input Queue ({combinedItems.length} marks — highlights &amp; selections only)</span>
                {focusPins.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAllFocusPins}
                    className="text-metro-muted hover:text-metro-danger cursor-pointer"
                  >
                    Clear regions
                  </button>
                )}
              </div>
              <div className="max-h-28 overflow-y-auto divide-y divide-metro-border border border-metro-border rounded-[2px]">
                {combinedItems.map((item) => {
                  const pLabel = getStudyPageInfo(doc, item.page).label;
                  return (
                    <div key={`${item.sourceType}-${item.id}`} className="p-1.5 bg-metro-surface space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            doc &&
                            onJumpToPin({
                              docId: doc.id,
                              page: item.page,
                              bbox: item.bbox,
                              flash: true,
                            })
                          }
                          className="text-left text-[11px] text-metro-ink truncate hover:underline cursor-pointer flex-1 min-w-0"
                          title={item.label}
                        >
                          <span className="font-mono text-[10px] text-metro-accent mr-1">
                            [p.{pLabel}]
                          </span>
                          {item.label}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            item.sourceType === 'highlight'
                              ? onDeleteHighlight(item.id)
                              : onRemoveFocusPin(item.id)
                          }
                          aria-label="Remove item"
                          className="text-metro-muted hover:text-metro-danger shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        {ALL_STUDY_TAGS.map((tag) => {
                          const has = item.tags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                item.sourceType === 'highlight'
                                  ? onToggleHighlightTag(item.id, tag)
                                  : onTogglePinTag(item.id, tag)
                              }
                              className={`h-4 px-1 text-[9px] font-mono border rounded-[1px] cursor-pointer ${
                                has
                                  ? 'bg-metro-accent-soft text-metro-accent border-metro-accent font-semibold'
                                  : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                              }`}
                            >
                              {STUDY_TAG_LABELS[tag]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-2 border border-metro-border bg-metro-surface text-[11px] text-metro-muted leading-snug rounded-[2px]">
              {totalMarks === 0 ? (
                <>
                  <strong className="text-metro-ink">Highlights &amp; Selections Only:</strong>{' '}
                  Highlight text on the PDF or use <strong className="text-metro-ink">Select Region</strong> / <strong className="text-metro-ink">Image Occlusion</strong> above. AI quiz and card generation strictly processes your marked passages only.
                </>
              ) : (
                <>No marks tagged with <strong className="text-metro-ink">{STUDY_TAG_LABELS[focusConfig.activeTagFilter as StudyTag]}</strong> yet. Tap any tag chip on your highlights or switch filter to All.</>
              )}
            </div>
          )}

          {/* Action Selector (Quiz, Cards, Table, Occlusion, Summary, Notes) */}
          <div className="grid grid-cols-6 border border-metro-border bg-metro-surface rounded-[2px]">
            {ACTION_MODES.map((m, idx) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`h-7 px-0.5 text-[10px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer ${
                    idx > 0 ? 'border-l border-metro-border' : ''
                  } ${
                    active
                      ? 'bg-metro-ink text-metro-bg'
                      : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-ui-id="btn-run-focus-action"
            disabled={busy || !canGenerate}
            onClick={() => onRunFocusAction(mode)}
            className="w-full h-8 px-3 bg-metro-accent text-metro-accent-ink text-xs font-semibold flex items-center justify-center gap-1.5 rounded-[2px] cursor-pointer disabled:opacity-40"
          >
            <Play className="w-3 h-3" />
            <span>
              {busy
                ? `Generating ${activeModeLabel}...`
                : canGenerate
                ? `Generate ${activeModeLabel} from ${combinedItems.length} Selection${combinedItems.length > 1 ? 's' : ''}`
                : 'Highlight or Select PDF Content First'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
