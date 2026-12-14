import React from 'react';
import {
  X,
  Library,
  PanelLeft,
  PanelRight,
  ScrollText,
  Cpu,
  Cloud,
  Settings,
  Hash,
  ZoomOut,
  MoveHorizontal,
  Crop,
  ScanText,
  BoxSelect,
  Image as ImageIcon,
  PenTool,
  Hand,
  Info,
  Sparkles,
  Layers,
  HelpCircle,
  Table2,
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
      name: 'Study Page Indicator',
      description:
        'Single compact box showing your logical study page (excluding title, acknowledgements, and TOC front matter). Click and type any page number to jump directly.',
    },
    {
      icon: <ZoomOut className="w-4 h-4" />,
      name: 'Zoom Out / Zoom In',
      description: 'Adjust PDF magnification in 15% steps for dense equations, figures, or clinical tables.',
    },
    {
      icon: <MoveHorizontal className="w-4 h-4" />,
      name: 'Fit to Width',
      description:
        'Automatically scale PDF pages to fill 100% of the reader pane width as you resize sidebars.',
    },
    {
      icon: <Crop className="w-4 h-4" />,
      name: 'Header & Footer Cropper',
      description:
        'Trim running headers and page footers while removing vertical gaps so pages flow continuously.',
    },
    {
      icon: <BoxSelect className="w-4 h-4 text-metro-accent" />,
      name: aiEnabled ? 'Select Region & Integrated AI' : 'Select & Tag Region',
      description: aiEnabled
        ? 'Select text or drag a box over any passage or table to use AI right in place (Explain, Summarize, Ask AI, AI Card, AI Quiz) or tag it for Recall.'
        : 'Select text or drag a box over any passage or table to save and tag it for Recall.',
    },
    {
      icon: <ImageIcon className="w-4 h-4 text-metro-accent" />,
      name: 'Image Occlusion Capture & Manual Masking',
      description:
        'Drag over any diagram, figure, or table to capture the image, then manually draw and remove occlusion masks over the exact labels you want to recall.',
    },
    {
      icon: <ScanText className="w-4 h-4" />,
      name: 'Region OCR (Tesseract.js)',
      description:
        'Drag a box over any scanned region or figure to extract text 100% locally in your browser.',
    },
    {
      icon: <PenTool className="w-4 h-4 text-metro-accent" />,
      name: 'Auto-Stylus & Smart Highlighter',
      description:
        'Touch any PDF page with a stylus to write automatically. Use the continuous thickness slider for pen size. The highlighter adapts its height to underlying text size and snaps cleanly to text lines at every zoom level.',
    },
    {
      icon: <Hand className="w-4 h-4 text-metro-accent" />,
      name: 'Built-in Palm Rejection & Finger Scroll',
      description:
        'Always active automatically—fingers scroll pages smoothly up and down while you write with a stylus, without needing extra toggles.',
    },
    {
      icon: <Info className="w-4 h-4" />,
      name: 'Tool Guide (This Reference)',
      description:
        'Tap anytime to review every icon button across the reader, annotation bar, and workspace.',
    },
  ];

  const topBarTools: ToolGuideItem[] = [
    {
      icon: <Library className="w-4 h-4" />,
      name: 'PDF Library & Import',
      description: 'Open saved PDFs, search your library, or import local PDF documents in one click.',
    },
    {
      icon: <PanelLeft className="w-4 h-4" />,
      name: 'Left Recall Panel',
      description:
        'Dedicated active-recall sidebar for SM-2 Flashcards, Table Cards, Image Occlusion, and Practice Quiz with circular page-jump dots.',
    },
    {
      icon: <ScrollText className="w-4 h-4" />,
      name: 'Continuous / Single Page View',
      description: 'Switch between virtualized continuous scrolling and single-page focus mode.',
    },
    ...(aiEnabled
      ? [
          {
            icon: aiIsCloud ? (
              <Cloud className="w-4 h-4 text-metro-accent" />
            ) : (
              <Cpu className="w-4 h-4 text-metro-accent" />
            ),
            name: `Import AI (${aiEngineLabel})`,
            description:
              'Import Hugging Face WebGPU MLC models, read the supported models guide, or connect a custom API.',
          },
        ]
      : []),
    {
      icon: <PanelRight className="w-4 h-4" />,
      name: 'Right Study Drawer',
      description:
        'Collapsible study drawer with Text-Matched Outline, unified Marks (highlights & saved regions), and the PDF Concept Graph.',
    },
    {
      icon: <Settings className="w-4 h-4" />,
      name: 'Workspace Settings & Themes',
      description:
        'Switch between High-Contrast Light, True Black OLED, and Warm Paper themes, or turn AI features on and off.',
    },
  ];

  const selectionTools: ToolGuideItem[] = [
    ...(aiEnabled
      ? [
          {
            icon: <HelpCircle className="w-4 h-4 text-metro-accent" />,
            name: 'Highlight & Tag for Quiz',
            description:
              'Highlight selected text and tag it for MCQ generation. AI quizzes strictly use your highlights and selections only.',
          },
        ]
      : []),
    {
      icon: <Layers className="w-4 h-4 text-metro-accent" />,
      name: 'Highlight & Create Flashcard',
      description:
        'Highlight selected text with the Cards tag and immediately create a Cloze SM-2 flashcard.',
    },
    {
      icon: <Table2 className="w-4 h-4" />,
      name: 'Highlight & Tag as Table',
      description:
        'Tag structured data or comparison rows as Table so you can organize and build Table recall cards.',
    },
    ...(aiEnabled
      ? [
          {
            icon: <Sparkles className="w-4 h-4 text-metro-accent" />,
            name: 'Integrated Selection AI',
            description:
              'Tap AI directly inside any text or region selection to Explain, Summarize, Ask a custom question, or generate a Card or Quiz.',
          },
        ]
      : []),
  ];

  const renderSection = (title: string, items: ToolGuideItem[]) => (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-metro-ink border-b border-metro-border pb-1">
        {title}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
              <p className="text-[11px] text-metro-muted leading-relaxed mt-0.5">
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
        aria-label="Lexicon Tool Guide"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85dvh] bg-metro-bg border border-metro-ink rounded-[2px] flex flex-col overflow-hidden"
      >
        <div className="h-11 px-4 bg-metro-surface border-b border-metro-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-metro-accent" />
            <h2 className="text-sm font-bold text-metro-ink">Workspace &amp; Reader Tool Guide</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tool Guide"
            className="w-7 h-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {renderSection('PDF Reader, Selection & Stylus Annotation Toolbar', readerToolbarTools)}
          {renderSection('Text Selection & Tagging Bar', selectionTools)}
          {renderSection('Top Workspace Bar', topBarTools)}
        </div>

        <div className="px-4 py-2.5 bg-metro-surface border-t border-metro-border flex items-center justify-between shrink-0">
          <span className="text-[11px] text-metro-muted">
            Hover over any icon on desktop for a quick tooltip, or tap the Info button anytime.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 border border-metro-ink bg-metro-ink text-metro-bg text-xs font-semibold rounded-[2px] cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
