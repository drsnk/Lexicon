import React from 'react';
import {
  X,
  Library,
  BookOpenText,
  ScrollText,
  Cpu,
  Cloud,
  Settings,
  Hash,
  ZoomOut,
  MoveHorizontal,
  Crop,
  ScanText,
  Scissors,
  PenTool,
  Hand,
  Info,
  Sparkles,
  Layers,
  FlipHorizontal2,
  Quote,
  Compass,
  MessageSquare,
} from 'lucide-react';

interface ToolsInfoModalProps {
  open: boolean;
  aiEnabled: boolean;
  aiEngineLabel: string;
  aiIsCloud: boolean;
  onClose: () => void;
}

interface ToolGuideItem {
  icon: React.ReactNode;
  name: string;
  description: string;
}

export const ToolsInfoModal: React.FC<ToolsInfoModalProps> = ({
  open,
  aiEnabled,
  aiEngineLabel,
  aiIsCloud,
  onClose,
}) => {
  if (!open) return null;

  const readerToolbarTools: ToolGuideItem[] = [
    {
      icon: <Hash className="w-4 h-4" />,
      name: 'Study Page',
      description: 'Logical study page number. Click to jump.',
    },
    {
      icon: <ZoomOut className="w-4 h-4" />,
      name: 'Zoom',
      description: '15% magnification steps.',
    },
    {
      icon: <MoveHorizontal className="w-4 h-4" />,
      name: 'Fit Width',
      description: 'Scale PDF pages to pane width.',
    },
    {
      icon: <Crop className="w-4 h-4" />,
      name: 'Crop',
      description: 'Trim headers, footers, margins, and gaps.',
    },
    {
      icon: <Scissors className="w-4 h-4 text-metro-accent" />,
      name: 'Snip',
      description: 'Drag to create Image, Occlusion, or Excerpt cards.',
    },
    {
      icon: <ScanText className="w-4 h-4" />,
      name: 'OCR',
      description: 'Extract text locally from any dragged box.',
    },
    {
      icon: <PenTool className="w-4 h-4 text-metro-accent" />,
      name: 'Stylus & Highlighter',
      description: 'Respects Settings default & Dial toggle.',
    },
    {
      icon: <Hand className="w-4 h-4 text-metro-accent" />,
      name: 'Palm Rejection',
      description: 'Touch always scrolls; stylus selects or inks.',
    },
    {
      icon: <Info className="w-4 h-4" />,
      name: 'Legend',
      description: 'Icon reference for the workspace.',
    },
  ];

  const topBarTools: ToolGuideItem[] = [
    {
      icon: <Library className="w-4 h-4" />,
      name: 'Library',
      description: 'Open, search, and import local PDFs.',
    },
    {
      icon: <Layers className="w-4 h-4" />,
      name: 'Flashcards',
      description: 'Review SM-2 queue, create cards, export .apkg.',
    },
    {
      icon: <ScrollText className="w-4 h-4" />,
      name: 'Page Flow',
      description: 'Toggle continuous scroll or single page.',
    },
    ...(aiEnabled
      ? [
          {
            icon: aiIsCloud ? (
              <Cloud className="w-4 h-4 text-metro-accent" />
            ) : (
              <Cpu className="w-4 h-4 text-metro-accent" />
            ),
            name: aiEngineLabel,
            description: 'Local MLC models or custom API.',
          },
        ]
      : []),
    {
      icon: <BookOpenText className="w-4 h-4" />,
      name: 'Study Drawer',
      description: 'Outline, Marks, and Core Concepts.',
    },
    {
      icon: <Settings className="w-4 h-4" />,
      name: 'Settings',
      description: 'Stylus default, AI toggle, themes, shortcuts.',
    },
  ];

  const selectionTools: ToolGuideItem[] = [
    {
      icon: <FlipHorizontal2 className="w-4 h-4 text-metro-accent" />,
      name: 'F / B',
      description: 'Send selected text to Front or Back.',
    },
    {
      icon: <Layers className="w-4 h-4 text-metro-accent" />,
      name: 'Cloze',
      description: 'Hide phrase in sentence and save card.',
    },
    {
      icon: <Quote className="w-4 h-4 text-metro-accent" />,
      name: 'Excerpt',
      description: 'Pin passage or snip to Marks.',
    },
    {
      icon: <MessageSquare className="w-4 h-4 text-amber-500" />,
      name: 'Note',
      description: 'Attach or toggle an inline highlight note.',
    },
    {
      icon: <Compass className="w-4 h-4 text-metro-accent" />,
      name: 'Dial',
      description: 'Switch Excerpt, Q&A, Cloze, Image, Occlusion, or Stylus.',
    },
    ...(aiEnabled
      ? [
          {
            icon: <Sparkles className="w-4 h-4 text-metro-accent" />,
            name: 'AI',
            description: 'Explain, summarize, or generate a card.',
          },
        ]
      : []),
  ];

  const renderSection = (title: string, items: ToolGuideItem[]) => (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-metro-ink border-b border-metro-border pb-1">
        {title}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {items.map((item) => (
          <div
            key={item.name}
            className="flex items-start gap-2.5 p-2 border border-metro-border bg-metro-surface rounded-[2px]"
          >
            <div className="w-7 h-7 shrink-0 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink rounded-[2px]">
              {item.icon}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-metro-ink leading-snug">{item.name}</div>
              <p className="text-[11px] text-metro-muted leading-snug mt-0.5">
                {item.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div
      data-ui-id="modal-tools-info"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Icon Guide"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[85dvh] bg-metro-bg border border-metro-ink rounded-[2px] flex flex-col overflow-hidden"
      >
        <div className="h-10 px-3.5 bg-metro-surface border-b border-metro-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-metro-accent" />
            <h2 className="text-xs font-bold text-metro-ink">Icon Guide</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close Tool Guide"
            className="w-7 h-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {renderSection('Reader', readerToolbarTools)}
          {renderSection('Selection & Dial', selectionTools)}
          {renderSection('Workspace', topBarTools)}
        </div>
      </div>
    </div>
  );
};
