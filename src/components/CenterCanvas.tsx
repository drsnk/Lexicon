import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ScanText,
  Sparkles,
  X,
  Copy,
  Check,
  Loader2,
  ZoomIn,
  ZoomOut,
  MoveHorizontal,
  Crop,
  Info,
  Wand2,
  RotateCcw,
  PenTool,
  Highlighter,
  Eraser,
  Undo2,
  Trash2,
  Image as ImageIcon,
  Plus,
  Eye,
  EyeOff,
  Tag,
  Send,
  Scissors,
  FlipHorizontal2,
  Quote,
  MessageSquare,
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  Rows2,
  Bookmark,
  Pencil,
  Lightbulb,
  List,
  Layers,
  PanelTop,
  PanelBottom,
  TextCursorInput,
  ScanEye,
  Library,
  Search,
  FileText,
} from 'lucide-react';
import { CaptureDial } from './CaptureDial';
import {
  getOcclusionBuckets,
  normalizeOcclusionGroups,
  OCCLUSION_MODE_OPTIONS,
  type CaptureMode,
} from '../utils/flashcardUtils';
import { extractPageTextFromProxy, openPdfLoadingTask, pdfjsLib } from '../utils/pdfProcessor';
import {
  getPageText,
  getPdfBlob,
  getStudyPageInfo,
  resolveStudyPageToPdfPage,
  savePageTextBatch,
  toggleCustomTag,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type InkStrokePoint,
  type InkStrokeRecord,
  type LexiconDocument,
  type NormalizedRect,
  type OcclusionMode,
  type PageCropConfig,
  type ReaderMode,
  type StudyTag,
  type ToolbarPosition,
  type WritingConfig,
} from '../db/schema';
import { TagEditor } from './TagEditor';

const EMPTY_HIGHLIGHTS: HighlightRecord[] = [];
const EMPTY_PINS: FocusPinRecord[] = [];
const EMPTY_STROKES: InkStrokeRecord[] = [];

export interface PageJumpRequest {
  docId: string;
  page: number;
  bbox?: NormalizedRect;
  flash?: boolean;
  nonce: number;
}

interface CenterCanvasProps {
  doc: LexiconDocument | null;
  aiEnabled: boolean;
  currentPage: number;
  pageCount: number;
  readerMode: ReaderMode;
  toolbarPosition?: ToolbarPosition;
  zoom: number;
  fitToWidth: boolean;
  pageCrop: PageCropConfig;
  writingConfig: WritingConfig;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  inkStrokes: InkStrokeRecord[];
  pageJumpRequest: PageJumpRequest | null;
  requestedDragTool?: 'none' | 'snip-card' | 'ocr';
  requestedSnipMode?: 'image' | 'occlusion' | 'excerpt';
  captureMode: CaptureMode;
  shortcutSignal?: {
    action: 'toggle-annotate' | 'toggle-crop' | 'toggle-dial';
    nonce: number;
  } | null;
  onSelectCaptureMode: (mode: CaptureMode, opts?: { activateSnip?: boolean }) => void;
  onCreateExcerpt: (payload: {
    page: number;
    text: string;
    bbox?: NormalizedRect;
    imageDataUrl?: string;
    label?: string;
  }) => void;
  onClearRequestedDragTool?: () => void;
  activeDraftHint?: {
    hasFront: boolean;
    hasBack: boolean;
    hasImage: boolean;
    preview: string;
  } | null;
  savedCardToast?: {
    cardId: string;
    kind?: 'card' | 'excerpt';
    label: string;
    pageLabel: string;
  } | null;
  onOpenDraftEditor?: () => void;
  onDiscardDraft?: () => void;
  onEditSavedCard?: (cardId: string) => void;
  onUndoSavedCard?: (cardId: string) => void;
  onDismissToast?: () => void;
  onPageChange: (page: number) => void;
  onJumpPage: (page: number) => void;
  onChangeZoom: (zoom: number) => void;
  onToggleFitToWidth: () => void;
  onChangePageCrop: (crop: PageCropConfig) => void;
  onChangeWritingConfig: (writing: WritingConfig) => void;
  onOpenToolsInfo: () => void;
  onOpenLibrary?: () => void;
  onOpenSearch?: () => void;
  onCreateHighlight: (payload: {
    page: number;
    text: string;
    color: HighlightColor;
    rects: NormalizedRect[];
    tags?: StudyTag[];
    note?: string;
  }) => void;
  onUpdateHighlightNote?: (id: string, note: string) => void;
  onToggleHighlightTag?: (id: string, tag: StudyTag) => void;
  onDeleteHighlight?: (id: string) => void;
  onAddFocusPin: (payload: {
    id?: string;
    kind: FocusPinRecord['kind'];
    label: string;
    text: string;
    page: number;
    bbox?: NormalizedRect;
    tags?: StudyTag[];
    imageDataUrl?: string;
    occlusionRects?: NormalizedRect[];
    occlusionMode?: OcclusionMode;
    occlusionLabels?: string[];
    occlusionGroups?: number[];
  }) => void;
  onTogglePinTag?: (id: string, tag: StudyTag) => void;
  onRemoveFocusPin?: (id: string) => void;
  onCaptureTextToFront: (text: string, page: number, rects: NormalizedRect[]) => void;
  onCaptureTextToBack: (text: string, page: number, rects: NormalizedRect[]) => void;
  onQuickClozeFromSelection: (text: string, page: number, rects: NormalizedRect[]) => void;
  onCreateImageCard: (payload: {
    page: number;
    front: string;
    back: string;
    sourceQuote: string;
    bbox: NormalizedRect;
    imageDataUrl: string;
    imageSide: 'front' | 'back';
    tags?: StudyTag[];
  }) => void;
  onAttachSnipToDraft: (payload: {
    side: 'front' | 'back';
    page: number;
    bbox: NormalizedRect;
    imageDataUrl: string;
    text: string;
  }) => void;
  onCreateOcclusionCard?: (payload: {
    page: number;
    label: string;
    text: string;
    bbox: NormalizedRect;
    imageDataUrl: string;
    occlusionRects: NormalizedRect[];
    occlusionMode?: OcclusionMode;
    occlusionLabels?: string[];
    occlusionGroups?: number[];
    sourcePinId?: string;
    tags?: StudyTag[];
  }) => void;
  availableTags?: string[];
  onSaveInkStroke: (stroke: InkStrokeRecord) => void;
  onDeleteInkStroke: (id: string) => void;
  onClearInkPage: (page: number) => void;
  onSelectionAiQuery: (payload: {
    text: string;
    page: number;
    mode: 'explain' | 'summarize' | 'ask';
    question?: string;
    bbox?: NormalizedRect;
  }) => Promise<{ content: string; engineLabel: string }>;
  onSelectionAiMakeCard: (payload: {
    text: string;
    page: number;
    rects: NormalizedRect[];
  }) => Promise<number>;
  onSwipeEdgeLeft?: () => void;
  onSwipeEdgeRight?: () => void;
  toolbarPluginsSlot?: React.ReactNode;
}

const HIGHLIGHT_FILLS: Record<HighlightColor, string> = {
  yellow: 'rgba(250, 204, 21, 0.34)',
  cyan: 'rgba(56, 189, 248, 0.30)',
  magenta: 'rgba(232, 121, 249, 0.30)',
  lime: 'rgba(132, 204, 22, 0.30)',
};

const HIGHLIGHT_SWATCHES: Array<{ color: HighlightColor; hex: string; label: string }> = [
  { color: 'yellow', hex: '#facc15', label: 'Yellow Highlight' },
  { color: 'cyan', hex: '#38bdf8', label: 'Cyan Highlight' },
  { color: 'magenta', hex: '#e879f9', label: 'Magenta Highlight' },
  { color: 'lime', hex: '#84cc16', label: 'Lime Highlight' },
];

const PEN_COLORS = [
  { hex: '#1d4ed8', label: 'Blue Ink' },
  { hex: '#111827', label: 'Black Ink' },
  { hex: '#dc2626', label: 'Crimson Ink' },
  { hex: '#15803d', label: 'Emerald Ink' },
];

const INK_HIGHLIGHT_COLORS = [
  { hex: '#facc15', label: 'Yellow Marker' },
  { hex: '#38bdf8', label: 'Cyan Marker' },
  { hex: '#e879f9', label: 'Magenta Marker' },
  { hex: '#84cc16', label: 'Lime Marker' },
];

type DragToolMode = 'none' | 'ocr' | 'snip-card';
type InkTool = 'pen' | 'highlighter' | 'eraser';

interface PendingRegionCapture {
  mode: 'image' | 'occlusion' | 'excerpt';
  page: number;
  rect: NormalizedRect;
  text: string;
  imageDataUrl: string;
  imageSide: 'front' | 'back';
  frontText: string;
  backText: string;
  selectedTags: StudyTag[];
  occlusionRects: NormalizedRect[];
  occlusionLabels: string[];
  occlusionGroups: number[];
  occlusionMode: OcclusionMode;
  label: string;
  sourcePinId?: string;
}

interface TextRunMetric {
  x: number;
  y: number;
  w: number;
  h: number;
  centerY: number;
}

function buildSvgPathFromPoints(
  points: InkStrokePoint[],
  svgWidth = 1000,
  svgHeight = 1294
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const x = (points[0].x * svgWidth).toFixed(1);
    const y = (points[0].y * svgHeight).toFixed(1);
    return `M ${x} ${y} L ${(points[0].x * svgWidth + 0.5).toFixed(1)} ${y}`;
  }
  let d = `M ${(points[0].x * svgWidth).toFixed(1)} ${(points[0].y * svgHeight).toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (((curr.x + next.x) / 2) * svgWidth).toFixed(1);
    const midY = (((curr.y + next.y) / 2) * svgHeight).toFixed(1);
    d += ` Q ${(curr.x * svgWidth).toFixed(1)} ${(curr.y * svgHeight).toFixed(1)} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last.x * svgWidth).toFixed(1)} ${(last.y * svgHeight).toFixed(1)}`;
  return d;
}

function mergeSameLineHighlightRects(raw: NormalizedRect[]): NormalizedRect[] {
  if (raw.length <= 1) return raw;
  const sorted = [...raw].sort((a, b) =>
    Math.abs(a.y - b.y) > Math.max(a.h, b.h) * 0.45 ? a.y - b.y : a.x - b.x
  );
  const merged: NormalizedRect[] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last) {
      const lastMidY = last.y + last.h / 2;
      const currMidY = r.y + r.h / 2;
      const sameLine = Math.abs(lastMidY - currMidY) <= Math.max(last.h, r.h) * 0.55;
      const horizontalOverlapOrClose = r.x <= last.x + last.w + 0.02;
      if (sameLine && horizontalOverlapOrClose) {
        const minX = Math.min(last.x, r.x);
        const minY = Math.min(last.y, r.y);
        const maxX = Math.max(last.x + last.w, r.x + r.w);
        const maxY = Math.max(last.y + last.h, r.y + r.h);
        last.x = minX;
        last.y = minY;
        last.w = maxX - minX;
        last.h = maxY - minY;
        continue;
      }
    }
    merged.push({ ...r });
  }
  return merged;
}

interface HighlighterBand {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

/**
 * Converts highlighter points into clean, uniform, rounded-end line bands.
 * Each point carries its own adapted normalized font height in `p` (0.004..0.18),
 * falling back to `fallbackHeightPx` for legacy strokes.
 */
function buildHighlighterBands(
  points: InkStrokePoint[],
  fallbackHeightPx: number,
  svgWidth: number,
  svgHeight: number
): HighlighterBand[] | null {
  if (points.length === 0) return null;

  const getBandHeightPx = (pt: InkStrokePoint): number => {
    const h = pt.p >= 0.004 && pt.p <= 0.18 ? pt.p * svgHeight : fallbackHeightPx;
    return Math.max(8, Math.min(84, h));
  };

  interface LineGroup {
    minX: number;
    maxX: number;
    centerY: number;
    heightPx: number;
    count: number;
  }

  const groups: LineGroup[] = [];
  for (const pt of points) {
    const px = pt.x * svgWidth;
    const py = pt.y * svgHeight;
    const hPx = getBandHeightPx(pt);
    const current = groups[groups.length - 1];
    if (current && Math.abs(py - current.centerY) <= Math.max(4, current.heightPx * 0.36)) {
      current.minX = Math.min(current.minX, px);
      current.maxX = Math.max(current.maxX, px);
      current.centerY = (current.centerY * current.count + py) / (current.count + 1);
      current.heightPx = Math.max(current.heightPx, hPx);
      current.count += 1;
    } else if (
      current &&
      points.length > 3 &&
      Math.abs(py - current.centerY) > current.heightPx * 0.9 &&
      Math.abs(px - (current.minX + current.maxX) / 2) > Math.abs(py - current.centerY) * 0.35
    ) {
      // Genuine diagonal stroke over non-text (e.g. a diagram) — let caller draw smooth path
      return null;
    } else {
      groups.push({ minX: px, maxX: px, centerY: py, heightPx: hPx, count: 1 });
    }
  }

  return groups.map((g) => {
    const padX = Math.min(5, g.heightPx * 0.16);
    const rawW = g.maxX - g.minX;
    const w = Math.max(g.heightPx * 0.5, rawW + padX * 2);
    const x = rawW < 1 ? g.minX - w / 2 : g.minX - padX;
    return {
      x: Math.max(0, x),
      y: Math.max(0, g.centerY - g.heightPx / 2),
      w: Math.min(svgWidth - Math.max(0, x), w),
      h: g.heightPx,
      rx: Math.min(4, g.heightPx * 0.16),
    };
  });
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

function hitTestStroke(stroke: InkStrokeRecord, x: number, y: number, radius = 0.018): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  const r = stroke.tool === 'highlighter' ? Math.max(radius, 0.022) : radius;
  const rSq = r * r;
  if (pts.length === 1) {
    const dx = pts[0].x - x;
    const dy = pts[0].y - y;
    return dx * dx + dy * dy <= rSq;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    if (pointToSegmentDistSq(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= rSq) {
      return true;
    }
  }
  return false;
}

/**
 * LIFO priority render gate (max 2 concurrent page renders) so rapid scrolling
 * across 1,000+ page PDFs prioritizes the newest visible pages and cancels
 * scrolled-past pages before they allocate GPU canvas backing stores.
 */
const MAX_CONCURRENT_PAGE_RENDERS = 3;
let activePageRenderCount = 0;
const pendingRenderWaiters: Array<{ grant: () => void; cancel: () => void }> = [];

function acquireRenderSlot(): { promise: Promise<boolean>; cancel: () => void; release: () => void } {
  let released = false;
  let granted = false;
  let waiter: { grant: () => void; cancel: () => void } | null = null;

  const release = () => {
    if (released || !granted) return;
    released = true;
    activePageRenderCount = Math.max(0, activePageRenderCount - 1);
    while (activePageRenderCount < MAX_CONCURRENT_PAGE_RENDERS && pendingRenderWaiters.length > 0) {
      // LIFO: serve the most recently requested (currently visible) page first
      const next = pendingRenderWaiters.pop();
      if (next) next.grant();
    }
  };

  if (activePageRenderCount < MAX_CONCURRENT_PAGE_RENDERS) {
    activePageRenderCount += 1;
    granted = true;
    return {
      promise: Promise.resolve(true),
      cancel: () => {},
      release,
    };
  }

  let resolvePromise!: (ok: boolean) => void;
  const promise = new Promise<boolean>((resolve) => {
    resolvePromise = resolve;
  });

  waiter = {
    grant: () => {
      activePageRenderCount += 1;
      granted = true;
      resolvePromise(true);
    },
    cancel: () => {
      resolvePromise(false);
    },
  };
  pendingRenderWaiters.push(waiter);

  return {
    promise,
    cancel: () => {
      if (!waiter) return;
      const idx = pendingRenderWaiters.indexOf(waiter);
      if (idx >= 0) {
        pendingRenderWaiters.splice(idx, 1);
        waiter.cancel();
      }
      waiter = null;
    },
    release,
  };
}

interface TextCaretPoint {
  node: Text;
  offset: number;
}

type CaretDocument = Document & {
  caretPositionFromPoint?: (
    x: number,
    y: number
  ) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

function compareTextCarets(a: TextCaretPoint, b: TextCaretPoint): number {
  if (a.node === b.node) return a.offset - b.offset;
  const pos = a.node.compareDocumentPosition(b.node);
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
}

function getOffsetInTextNode(textNode: Text, clientX: number): number {
  const len = textNode.textContent?.length ?? 0;
  if (len <= 0) return 0;
  const range = document.createRange();
  let lo = 0;
  let hi = len;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    range.setStart(textNode, mid);
    range.setEnd(textNode, Math.min(len, mid + 1));
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      lo = mid + 1;
      continue;
    }
    if (clientX < rect.left + rect.width * 0.5) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return Math.max(0, Math.min(len, lo));
}

function resolveTextCaret(
  clientX: number,
  clientY: number,
  textLayer: HTMLDivElement | null
): TextCaretPoint | null {
  if (!textLayer) return null;
  const doc = document as CaretDocument;

  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(clientX, clientY);
    if (pos && textLayer.contains(pos.offsetNode)) {
      if (pos.offsetNode.nodeType === Node.TEXT_NODE) {
        return { node: pos.offsetNode as Text, offset: pos.offset };
      }
      if (pos.offsetNode.firstChild?.nodeType === Node.TEXT_NODE) {
        const tn = pos.offsetNode.firstChild as Text;
        return { node: tn, offset: getOffsetInTextNode(tn, clientX) };
      }
    }
  } else if (typeof doc.caretRangeFromPoint === 'function') {
    const r = doc.caretRangeFromPoint(clientX, clientY);
    if (r && textLayer.contains(r.startContainer)) {
      if (r.startContainer.nodeType === Node.TEXT_NODE) {
        return { node: r.startContainer as Text, offset: r.startOffset };
      }
      if (r.startContainer.firstChild?.nodeType === Node.TEXT_NODE) {
        const tn = r.startContainer.firstChild as Text;
        return { node: tn, offset: getOffsetInTextNode(tn, clientX) };
      }
    }
  }

  // Fallback for Safari/WebKit gaps between PDF.js text spans or slight drag drift into margins
  const spans = textLayer.children;
  let bestSpan: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < spans.length; i++) {
    const el = spans[i] as HTMLElement;
    const fc = el.firstChild;
    if (!fc || fc.nodeType !== Node.TEXT_NODE || !fc.textContent) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;

    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      bestSpan = el;
      break;
    }

    const dy =
      clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
    if (dy > 24) continue;
    const dx =
      clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0;
    if (dx > 56 && dy > 6) continue;
    // Strongly prioritize vertical proximity so drags track the intended line accurately
    const score = dy * 4 + dx;
    if (score < bestScore) {
      bestScore = score;
      bestSpan = el;
    }
  }

  if (!bestSpan?.firstChild || bestSpan.firstChild.nodeType !== Node.TEXT_NODE) {
    return null;
  }
  const tn = bestSpan.firstChild as Text;
  return { node: tn, offset: getOffsetInTextNode(tn, clientX) };
}

/**
 * Strict hit-test to distinguish directly pressing on PDF text glyphs
 * vs pressing on empty space, diagrams, charts, or margins.
 */
function resolveDirectTextCaret(
  clientX: number,
  clientY: number,
  textLayer: HTMLDivElement | null
): TextCaretPoint | null {
  if (!textLayer) return null;
  const spans = textLayer.children;
  const padX = 4;
  const padY = 3;
  for (let i = 0; i < spans.length; i++) {
    const el = spans[i] as HTMLElement;
    const fc = el.firstChild;
    if (!fc || fc.nodeType !== Node.TEXT_NODE || !fc.textContent?.trim()) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (
      clientX >= r.left - padX &&
      clientX <= r.right + padX &&
      clientY >= r.top - padY &&
      clientY <= r.bottom + padY
    ) {
      const tn = fc as Text;
      return { node: tn, offset: getOffsetInTextNode(tn, clientX) };
    }
  }
  return null;
}

function buildWordRangeAtCaret(caret: TextCaretPoint): Range | null {
  const text = caret.node.textContent ?? '';
  if (!text) return null;
  const wordChar = /[\p{L}\p{N}_'-]/u;
  const len = text.length;
  let start = Math.max(0, Math.min(len, caret.offset));
  let end = start;
  if (start > 0 && (start >= len || !wordChar.test(text[start])) && wordChar.test(text[start - 1])) {
    start -= 1;
    end = start;
  }
  if (!wordChar.test(text[start] ?? '')) {
    return null;
  }
  while (start > 0 && wordChar.test(text[start - 1])) start -= 1;
  while (end < len && wordChar.test(text[end])) end += 1;
  if (end <= start) return null;
  const range = document.createRange();
  range.setStart(caret.node, start);
  range.setEnd(caret.node, end);
  return range;
}

function buildLineRangeAtCaret(caret: TextCaretPoint, textLayer: HTMLDivElement | null): Range | null {
  if (!textLayer) return null;
  const anchorEl = caret.node.parentElement;
  if (!anchorEl) return null;
  const anchorRect = anchorEl.getBoundingClientRect();
  const midY = anchorRect.top + anchorRect.height * 0.5;
  const tol = Math.max(6, anchorRect.height * 0.6);

  const lineSpans: Array<{ node: Text; left: number }> = [];
  const spans = textLayer.children;
  for (let i = 0; i < spans.length; i++) {
    const el = spans[i] as HTMLElement;
    const fc = el.firstChild;
    if (!fc || fc.nodeType !== Node.TEXT_NODE || !fc.textContent) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const sMid = r.top + r.height * 0.5;
    if (Math.abs(sMid - midY) <= tol) {
      lineSpans.push({ node: fc as Text, left: r.left });
    }
  }
  if (lineSpans.length === 0) return null;
  lineSpans.sort((a, b) => a.left - b.left);
  const first = lineSpans[0].node;
  const last = lineSpans[lineSpans.length - 1].node;
  const range = document.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.textContent?.length ?? 0);
  return range;
}

interface PdfPageCanvasProps {
  pdfProxy: PDFDocumentProxy;
  docId: string;
  pageNumber: number;
  pageBadgeLabel: string;
  targetWidth: number;
  fullWidth: number;
  fullHeight: number;
  visibleHeight: number;
  cropLeftPx: number;
  cropTopPx: number;
  seamlessCrop: boolean;
  isFirstPage: boolean;
  isLastPage: boolean;
  isMounted: boolean;
  dragMode: DragToolMode;
  writingMode: boolean;
  stylusAutoAnnotate: boolean;
  inkTool: InkTool;
  writingConfig: WritingConfig;
  highlights: HighlightRecord[];
  zonePins: FocusPinRecord[];
  strokes: InkStrokeRecord[];
  activeSelectionRects?: NormalizedRect[];
  pendingRegionForPage: PendingRegionCapture | null;
  activeFlash: PageJumpRequest | null;
  onToggleHighlightTag?: (id: string, tag: StudyTag) => void;
  onUpdateHighlightNote?: (id: string, note: string) => void;
  onDeleteHighlight?: (id: string) => void;
  onTogglePinTag?: (id: string, tag: StudyTag) => void;
  onRemoveFocusPin?: (id: string) => void;
  onOpenPinOcclusion?: (pin: FocusPinRecord) => void;
  availableTags?: string[];
  onStylusInputEvent: (pointerType: string, pressure: number) => void;
  onRangeSelected: (
    page: number,
    range: Range | null,
    surfaceEl: HTMLDivElement | null,
    allowDuringWriting?: boolean
  ) => void;
  onSaveInkStroke: (stroke: InkStrokeRecord) => void;
  onDeleteInkStroke: (id: string) => void;
  onCompleteDragBox: (
    canvas: HTMLCanvasElement,
    rect: NormalizedRect,
    pageNumber: number,
    mode: DragToolMode
  ) => void;
}

const PdfPageTile: React.FC<PdfPageCanvasProps> = React.memo(
  ({
    pdfProxy,
    docId,
    pageNumber,
    pageBadgeLabel,
    targetWidth,
    fullWidth,
    fullHeight,
    visibleHeight,
    cropLeftPx,
    cropTopPx,
    seamlessCrop,
    isFirstPage,
    isLastPage,
    isMounted,
    dragMode,
    writingMode,
    stylusAutoAnnotate,
    inkTool,
    writingConfig,
    highlights,
    zonePins,
    strokes,
    activeSelectionRects,
    pendingRegionForPage,
    activeFlash,
    onToggleHighlightTag,
    onUpdateHighlightNote,
    onDeleteHighlight,
    onTogglePinTag,
    onRemoveFocusPin,
    onOpenPinOcclusion,
    availableTags = [],
    onStylusInputEvent,
    onRangeSelected,
    onSaveInkStroke,
    onDeleteInkStroke,
    onCompleteDragBox,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const surfaceRef = useRef<HTMLDivElement>(null);
    const [dragRect, setDragRect] = useState<NormalizedRect | null>(null);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const [openInlineTagId, setOpenInlineTagId] = useState<string | null>(null);
    const [openNoteId, setOpenNoteId] = useState<string | null>(null);
    const [showNoteTags, setShowNoteTags] = useState(false);

    // Dismiss open note card when clicking/tapping anywhere outside it
    useEffect(() => {
      if (!openNoteId) return;
      const handleOutside = (e: PointerEvent) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-inline-note-card]')) return;
        setOpenNoteId(null);
        setShowNoteTags(false);
      };
      document.addEventListener('pointerdown', handleOutside);
      return () => document.removeEventListener('pointerdown', handleOutside);
    }, [openNoteId]);

    // Live in-progress ink stroke state & text-size-adaptive highlighter refs
    const [livePoints, setLivePoints] = useState<InkStrokePoint[] | null>(null);
    const [liveHighlightWidth, setLiveHighlightWidth] = useState<number>(22);
    const livePointsRef = useRef<InkStrokePoint[]>([]);
    const liveHighlightWidthRef = useRef<number>(22);
    const lockedLineRef = useRef<{ centerY: number; height: number } | null>(null);
    const textRunsRef = useRef<TextRunMetric[]>([]);
    const medianTextHeightRef = useRef<number>(0.016);
    const activePointerIdRef = useRef<number | null>(null);
    const activeTouchCountRef = useRef<Set<number>>(new Set());
    const smartDragRef = useRef<{
      pointerId: number;
      pointerType: string;
      kind: 'text' | 'box';
      anchor: TextCaretPoint | null;
      startX: number;
      startY: number;
      startNormX: number;
      startNormY: number;
      moved: boolean;
      allowDuringWriting: boolean;
      liveRange: Range | null;
      liveBox: NormalizedRect | null;
    } | null>(null);
    const stylusHoldRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      clientX: number;
      clientY: number;
      targetEl: HTMLElement | null;
      timer: number;
    } | null>(null);
    const lastClickRef = useRef<{ time: number; x: number; y: number; count: number } | null>(null);
    const [liveSelectionRects, setLiveSelectionRects] = useState<NormalizedRect[] | null>(null);
    const [liveBoxRect, setLiveBoxRect] = useState<NormalizedRect | null>(null);
    const [holdReticle, setHoldReticle] = useState<{ x: number; y: number } | null>(null);
    const lastRenderedRef = useRef<{ proxy: PDFDocumentProxy; page: number; width: number } | null>(
      null
    );
    const [renderStatus, setRenderStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [renderRetryNonce, setRenderRetryNonce] = useState(0);

    // Aspect-true SVG coordinate frame (always scales in lockstep with PDF page zoom)
    const svgWidth = 1000;
    const svgHeight = Math.max(200, Math.round(1000 * (fullHeight / Math.max(1, fullWidth))));

    // Native non-passive touch listener: block Safari/WebKit scroll ONLY for active stylus,
    // while leaving finger touches 100% free to scroll vertically at native frame rate.
    useEffect(() => {
      const surface = surfaceRef.current;
      if (!isMounted || !surface || dragMode !== 'none') return;

      const handleNativeTouch = (e: TouchEvent) => {
        const hasStylus = Array.from(e.touches).some(
          (t) => (t as Touch & { touchType?: string }).touchType === 'stylus'
        );
        if (hasStylus) {
          const targetEl = e.target as HTMLElement | null;
          if (
            targetEl?.closest(
              'button, input, textarea, a, [data-ui-id="selection-context-pill"], [data-ui-id="region-tag-editor"]'
            )
          ) {
            return;
          }
          // Block Safari/WebKit stylus scroll in BOTH Annotate and Selection modes so the stylus
          // either draws ink or selects text cleanly while fingers continue to scroll natively.
          e.preventDefault();
          return;
        }
        if (
          writingMode &&
          !writingConfig.palmRejection &&
          !writingConfig.stylusOnly &&
          e.touches.length === 1
        ) {
          e.preventDefault();
        }
      };

      surface.addEventListener('touchstart', handleNativeTouch, { passive: false });
      surface.addEventListener('touchmove', handleNativeTouch, { passive: false });
      return () => {
        surface.removeEventListener('touchstart', handleNativeTouch);
        surface.removeEventListener('touchmove', handleNativeTouch);
      };
    }, [
      isMounted,
      dragMode,
      writingMode,
      writingConfig.palmRejection,
      writingConfig.stylusOnly,
    ]);

    // Release GPU canvas backing store & pending stylus hold timer when a page tile unmounts
    useEffect(() => {
      return () => {
        if (stylusHoldRef.current) {
          window.clearTimeout(stylusHoldRef.current.timer);
          stylusHoldRef.current = null;
        }
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        const tl = textLayerRef.current;
        if (tl) {
          tl.innerHTML = '';
        }
        textRunsRef.current = [];
        lastRenderedRef.current = null;
      };
    }, []);

    useEffect(() => {
      if (!isMounted) {
        lastRenderedRef.current = null;
        return;
      }
      if (
        lastRenderedRef.current &&
        lastRenderedRef.current.proxy === pdfProxy &&
        lastRenderedRef.current.page === pageNumber &&
        Math.abs(lastRenderedRef.current.width - fullWidth) < 2 &&
        canvasRef.current &&
        canvasRef.current.width > 0 &&
        canvasRef.current.height > 0
      ) {
        return;
      }

      let cancelled = false;
      let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
      let scratchCanvas: HTMLCanvasElement | null = null;
      const slot = acquireRenderSlot();

      if (!lastRenderedRef.current) {
        setRenderStatus('loading');
      }

      (async () => {
        let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
        try {
          const gotSlot = await slot.promise;
          if (!gotSlot || cancelled) return;

          page = await pdfProxy.getPage(pageNumber);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1.0 });
          const scale = fullWidth / baseViewport.width;
          // Cap canvas pixel area (~14 MB RGBA max) so high-DPR / zoomed 1,000-page PDFs never exceed GPU limits
          const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
          const maxCanvasPixels = 3_600_000;
          const cssArea = Math.max(1, fullWidth * (baseViewport.height * scale));
          const dpr = Math.max(1, Math.min(rawDpr, Math.sqrt(maxCanvasPixels / cssArea)));
          const viewport = page.getViewport({ scale });
          const renderViewport = page.getViewport({ scale: scale * dpr });

          // Render onto a fresh detached canvas so PDF.js's #canvasInUse check can NEVER
          // collide during rapid resize/zoom/sidebar toggles, and the visible page never flashes white.
          scratchCanvas = document.createElement('canvas');
          scratchCanvas.width = Math.max(1, Math.floor(renderViewport.width));
          scratchCanvas.height = Math.max(1, Math.floor(renderViewport.height));

          try {
            renderTask = page.render({
              canvas: scratchCanvas,
              viewport: renderViewport,
            });
            await renderTask.promise;
          } catch (firstErr) {
            const isCancelFirst =
              cancelled ||
              (firstErr instanceof Error &&
                (firstErr.name === 'RenderingCancelledException' ||
                  /cancel/i.test(firstErr.message)));
            if (isCancelFirst) throw firstErr;
            // Fallback to explicit 2D context rendering if direct canvas mode fails on WebKit/Safari
            const fallbackCtx = scratchCanvas.getContext('2d');
            if (!fallbackCtx) throw firstErr;
            renderTask = page.render({
              canvas: null,
              canvasContext: fallbackCtx,
              viewport: renderViewport,
            });
            await renderTask.promise;
          }
          if (cancelled) return;

          const visibleCanvas = canvasRef.current;
          if (!visibleCanvas) return;
          visibleCanvas.width = scratchCanvas.width;
          visibleCanvas.height = scratchCanvas.height;
          const visibleCtx = visibleCanvas.getContext('2d', { alpha: false });
          if (visibleCtx) {
            visibleCtx.fillStyle = '#ffffff';
            visibleCtx.fillRect(0, 0, visibleCanvas.width, visibleCanvas.height);
            visibleCtx.drawImage(scratchCanvas, 0, 0);
          }

          // Free scratch canvas GPU backing store immediately after atomic blit
          scratchCanvas.width = 0;
          scratchCanvas.height = 0;
          scratchCanvas = null;

          lastRenderedRef.current = { proxy: pdfProxy, page: pageNumber, width: fullWidth };
          setRenderStatus('ready');

          const textLayer = textLayerRef.current;
          if (!textLayer) return;
          textLayer.innerHTML = '';
          const textContent = await page.getTextContent();
          if (cancelled) return;

          const frag = document.createDocumentFragment();
          const runs: TextRunMetric[] = [];
          const heights: number[] = [];

          for (const item of textContent.items) {
            if (!('str' in item) || !item.str) continue;
            const span = document.createElement('span');
            span.textContent = item.str;
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 12;
            const left = tx[4];
            const top = tx[5] - fontHeight;
            const spanW = item.width > 0 ? item.width * scale : fontHeight * item.str.length * 0.52;

            // Use exact % coordinates so textLayer scales cleanly with surfaceRef at any zoom
            span.style.left = `${(left / viewport.width) * 100}%`;
            span.style.top = `${(top / viewport.height) * 100}%`;
            span.style.fontSize = `${fontHeight}px`;
            span.style.fontFamily = 'sans-serif';
            if (item.width > 0) {
              span.style.width = `${(spanW / viewport.width) * 100}%`;
              span.style.display = 'inline-block';
            }
            frag.appendChild(span);

            if (item.str.trim().length > 0 && viewport.width > 0 && viewport.height > 0) {
              // Center precisely on visual glyph bounds (cap-height to descender) so highlights hug
              // every font size cleanly from footnotes to headings without riding above the text.
              const baselineY = tx[5];
              const glyphTop = baselineY - fontHeight * 0.84;
              const glyphBottom = baselineY + fontHeight * 0.22;
              const normY = glyphTop / viewport.height;
              const normH = (glyphBottom - glyphTop) / viewport.height;
              const normX = left / viewport.width;
              const normW = spanW / viewport.width;
              runs.push({
                x: normX,
                y: normY,
                w: normW,
                h: normH,
                centerY: (glyphTop + glyphBottom) / 2 / viewport.height,
              });
              heights.push(normH);
            }
          }

          textRunsRef.current = runs;
          if (heights.length > 0) {
            const sortedH = [...heights].sort((a, b) => a - b);
            medianTextHeightRef.current = sortedH[Math.floor(sortedH.length / 2)] || 0.016;
          }
          textLayer.appendChild(frag);
        } catch (err) {
          const isCancel =
            cancelled ||
            (err instanceof Error &&
              (err.name === 'RenderingCancelledException' ||
                /cancel/i.test(err.message)));
          if (!isCancel) {
            console.error(`PDF page ${pageNumber} render failed:`, err);
            if (!lastRenderedRef.current) {
              setRenderStatus('error');
            }
          }
        } finally {
          if (scratchCanvas) {
            scratchCanvas.width = 0;
            scratchCanvas.height = 0;
            scratchCanvas = null;
          }
          slot.release();
          if (page && !cancelled) {
            try {
              page.cleanup();
            } catch {
              // ignore cleanup errors
            }
          }
        }
      })();

      return () => {
        cancelled = true;
        slot.cancel();
        if (renderTask) {
          try {
            renderTask.cancel();
          } catch {
            // ignore
          }
        }
      };
    }, [pdfProxy, pageNumber, fullWidth, isMounted, renderRetryNonce]);

    // Match the PDF text run beneath (x, y) — prefer direct overlap so highlights never jump lines
    const findTextRunAt = (x: number, y: number): TextRunMetric | null => {
      let exactBest: TextRunMetric | null = null;
      let exactBestDist = Infinity;
      let nearBest: TextRunMetric | null = null;
      let nearBestDist = Infinity;

      for (const run of textRunsRef.current) {
        const yTol = Math.max(0.005, run.h * 0.52);
        if (y < run.y - yTol || y > run.y + run.h + yTol) continue;
        const dist = Math.abs(y - run.centerY);

        if (x >= run.x - 0.01 && x <= run.x + run.w + 0.01) {
          if (dist < exactBestDist) {
            exactBestDist = dist;
            exactBest = run;
          }
        } else if (x >= run.x - 0.032 && x <= run.x + run.w + 0.032) {
          const score = dist + (x < run.x ? run.x - x : x - (run.x + run.w)) * 0.35;
          if (score < nearBestDist) {
            nearBestDist = score;
            nearBest = run;
          }
        }
      }
      return exactBest ?? nearBest;
    };

    const handleDragPointerDown = (e: React.PointerEvent) => {
      if (dragMode === 'none' || !surfaceRef.current) return;
      e.preventDefault();
      const box = surfaceRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      dragStartRef.current = { x, y };
      setDragRect({ x, y, w: 0, h: 0 });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

    const handleDragPointerMove = (e: React.PointerEvent) => {
      if (dragMode === 'none' || !dragStartRef.current || !surfaceRef.current) return;
      const box = surfaceRef.current.getBoundingClientRect();
      const cx = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      const cy = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      const sx = dragStartRef.current.x;
      const sy = dragStartRef.current.y;
      setDragRect({
        x: Math.min(sx, cx),
        y: Math.min(sy, cy),
        w: Math.abs(cx - sx),
        h: Math.abs(cy - sy),
      });
    };

    const handleDragPointerUp = () => {
      if (dragMode === 'none' || !dragStartRef.current) return;
      const finalRect = dragRect;
      dragStartRef.current = null;
      setDragRect(null);
      if (finalRect && finalRect.w > 0.02 && finalRect.h > 0.015 && canvasRef.current) {
        onCompleteDragBox(canvasRef.current, finalRect, pageNumber, dragMode);
      }
    };

    // Stylus Auto-Detect & Palm-Rejected Ink pointer handlers
    // Fingers ALWAYS scroll smoothly whenever stylus is used or palm rejection is active.
    const isRejectedByPalmOrStylusFilter = (e: React.PointerEvent): boolean => {
      if (e.pointerType === 'pen') {
        // Respect Default Stylus Behavior & explicit Selection/Capture choices
        return !(writingMode || stylusAutoAnnotate);
      }
      if (!writingMode) {
        return true; // Without Writing Mode, fingers scroll & mouse selects text
      }
      if (writingConfig.stylusOnly) {
        return true; // Stylus-only mode blocks touch & mouse ink
      }
      if (e.pointerType === 'touch') {
        if (writingConfig.palmRejection) return true; // Palm rejection lets fingers scroll cleanly
        if (Math.max(e.width || 0, e.height || 0) > 22) return true; // Reject resting palm contact
        if (activeTouchCountRef.current.size > 1) return true; // 2-finger pan/zoom
      }
      return false;
    };

    const clearStylusHoldTimer = () => {
      if (stylusHoldRef.current) {
        window.clearTimeout(stylusHoldRef.current.timer);
        stylusHoldRef.current = null;
      }
      setHoldReticle(null);
    };

    const startSmartSelectionDrag = (
      pointerId: number,
      pointerType: string,
      clientX: number,
      clientY: number,
      captureTarget: HTMLElement | null,
      allowDuringWriting: boolean,
      clickDetail = 1
    ) => {
      const surf = surfaceRef.current;
      if (!surf) return;
      const box = surf.getBoundingClientRect();
      const startNormX = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      const startNormY = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
      const directCaret = resolveDirectTextCaret(clientX, clientY, textLayerRef.current);

      // Mouse double-click selects the word; triple-click selects the full line cleanly
      if (pointerType === 'mouse' && directCaret && clickDetail >= 2) {
        const range =
          clickDetail >= 3
            ? buildLineRangeAtCaret(directCaret, textLayerRef.current)
            : buildWordRangeAtCaret(directCaret);
        if (range) {
          window.getSelection()?.removeAllRanges();
          onRangeSelected(pageNumber, range, surf, allowDuringWriting);
          return;
        }
      }

      smartDragRef.current = {
        pointerId,
        pointerType,
        kind: directCaret ? 'text' : 'box',
        anchor: directCaret,
        startX: clientX,
        startY: clientY,
        startNormX,
        startNormY,
        moved: false,
        allowDuringWriting,
        liveRange: null,
        liveBox: null,
      };
      setLiveBoxRect(null);
      if (captureTarget) {
        try {
          captureTarget.setPointerCapture(pointerId);
        } catch {
          // ignore if element cannot capture
        }
      }
    };

    const handleInkPointerDown = (e: React.PointerEvent) => {
      if (dragMode !== 'none' || !surfaceRef.current) return;
      if (
        (e.target as HTMLElement).closest(
          'button, input, textarea, a, [data-inline-note-card], [data-ui-id="selection-context-pill"], [data-ui-id="region-tag-editor"]'
        )
      ) {
        return;
      }

      if (e.pointerType === 'touch') {
        activeTouchCountRef.current.add(e.pointerId);
      }

      if (isRejectedByPalmOrStylusFilter(e)) {
        // Mouse left-click & drag OR Stylus in Selection mode:
        // On text -> crisp custom text selection; on empty space -> marquee region box selection.
        if (e.pointerType === 'pen' || (e.pointerType === 'mouse' && e.button === 0)) {
          e.preventDefault();
          e.stopPropagation();
          // Track click cadence ourselves because PointerEvent.detail is 0 in several browsers
          const nowTs = Date.now();
          const prevClick = lastClickRef.current;
          const isChain =
            prevClick &&
            nowTs - prevClick.time < 420 &&
            Math.hypot(e.clientX - prevClick.x, e.clientY - prevClick.y) < 10;
          const clickCount = isChain ? prevClick.count + 1 : 1;
          lastClickRef.current = {
            time: nowTs,
            x: e.clientX,
            y: e.clientY,
            count: clickCount > 3 ? 1 : clickCount,
          };
          startSmartSelectionDrag(
            e.pointerId,
            e.pointerType,
            e.clientX,
            e.clientY,
            e.currentTarget as HTMLElement,
            false,
            lastClickRef.current.count
          );
        }
        return; // Let fingers scroll & palm rest harmlessly
      }

      const isPen = e.pointerType === 'pen';
      if (isPen) {
        // Seamlessly activate ink controls & sync dial without losing the first stroke
        onStylusInputEvent('pen', e.pressure || 0.5);
      } else if (writingMode) {
        onStylusInputEvent(e.pointerType, e.pressure || 0.5);
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();

      const box = surfaceRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      const pressure = isPen && e.pressure > 0 ? e.pressure : 0.55;

      activePointerIdRef.current = e.pointerId;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore if element cannot capture
      }

      // Stylus hold-and-drag in Annotate mode:
      // Writing starts immediately on movement, while holding still (~300ms) switches this
      // gesture into Selection mode (empty space -> box select, text -> text select).
      if (isPen && inkTool !== 'eraser') {
        clearStylusHoldTimer();
        const pid = e.pointerId;
        const cx = e.clientX;
        const cy = e.clientY;
        const targetEl = e.currentTarget as HTMLElement;
        const timer = window.setTimeout(() => {
          const pending = stylusHoldRef.current;
          if (!pending || pending.pointerId !== pid || activePointerIdRef.current !== pid) return;
          // Cancel the tentative ink dot so hold-and-drag leaves zero stray ink
          const holdClientX = pending.clientX;
          const holdClientY = pending.clientY;
          activePointerIdRef.current = null;
          lockedLineRef.current = null;
          livePointsRef.current = [];
          setLivePoints(null);
          stylusHoldRef.current = null;
          const curSurf = surfaceRef.current;
          if (curSurf) {
            const curBox = curSurf.getBoundingClientRect();
            setHoldReticle({
              x: Math.max(0, Math.min(1, (holdClientX - curBox.left) / curBox.width)),
              y: Math.max(0, Math.min(1, (holdClientY - curBox.top) / curBox.height)),
            });
          } else {
            setHoldReticle({ x, y });
          }
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate(10);
            } catch {
              // ignore unsupported vibrate
            }
          }
          startSmartSelectionDrag(pid, 'pen', holdClientX, holdClientY, targetEl, true, 1);
        }, 300);
        stylusHoldRef.current = {
          pointerId: pid,
          startX: cx,
          startY: cy,
          clientX: cx,
          clientY: cy,
          targetEl,
          timer,
        };
      }

      if (inkTool === 'eraser') {
        const hit = strokes.find((s) => hitTestStroke(s, x, y));
        if (hit) onDeleteInkStroke(hit.id);
        return;
      }

      let startY = y;
      let startPointP = pressure;
      if (inkTool === 'highlighter') {
        const matched = findTextRunAt(x, y);
        const normH = Math.max(
          0.006,
          Math.min(0.14, matched ? matched.h : medianTextHeightRef.current)
        );
        const adaptedSvgWidth = Math.max(8, Math.min(84, normH * svgHeight));
        liveHighlightWidthRef.current = adaptedSvgWidth;
        setLiveHighlightWidth(adaptedSvgWidth);
        startPointP = normH;
        if (matched) {
          lockedLineRef.current = { centerY: matched.centerY, height: normH };
          startY = matched.centerY;
        } else {
          lockedLineRef.current = null;
        }
      } else {
        lockedLineRef.current = null;
      }

      const startPt: InkStrokePoint = { x, y: startY, p: startPointP };
      livePointsRef.current = [startPt];
      setLivePoints([startPt]);
    };

    const handleInkPointerMove = (e: React.PointerEvent) => {
      // Cancel pending stylus hold timer once user clearly starts writing/drawing
      if (stylusHoldRef.current && stylusHoldRef.current.pointerId === e.pointerId) {
        if (
          Math.hypot(
            e.clientX - stylusHoldRef.current.startX,
            e.clientY - stylusHoldRef.current.startY
          ) > 6
        ) {
          clearStylusHoldTimer();
        } else {
          stylusHoldRef.current.clientX = e.clientX;
          stylusHoldRef.current.clientY = e.clientY;
          // Hold still: don't grow the tentative ink stroke yet
          return;
        }
      }

      const activeDrag = smartDragRef.current;
      if (activeDrag && activeDrag.pointerId === e.pointerId) {
        e.preventDefault();
        const dist = Math.hypot(e.clientX - activeDrag.startX, e.clientY - activeDrag.startY);
        const dragThreshold = activeDrag.kind === 'box' ? 6 : 4;
        if (!activeDrag.moved && dist >= dragThreshold) {
          activeDrag.moved = true;
          setHoldReticle(null);
        }
        if (!activeDrag.moved) return;

        const surf = surfaceRef.current;
        if (!surf) return;

        if (activeDrag.kind === 'box') {
          const box = surf.getBoundingClientRect();
          const cx = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
          const cy = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
          const nextBox: NormalizedRect = {
            x: Math.min(activeDrag.startNormX, cx),
            y: Math.min(activeDrag.startNormY, cy),
            w: Math.abs(cx - activeDrag.startNormX),
            h: Math.abs(cy - activeDrag.startNormY),
          };
          activeDrag.liveBox = nextBox;
          setLiveBoxRect(nextBox);
          return;
        }

        const textLayer = textLayerRef.current;
        const focus = resolveTextCaret(e.clientX, e.clientY, textLayer);
        if (!activeDrag.anchor && focus) {
          activeDrag.anchor = focus;
        }
        if (activeDrag.anchor && focus) {
          const ordered = compareTextCarets(activeDrag.anchor, focus) <= 0;
          const start = ordered ? activeDrag.anchor : focus;
          const end = ordered ? focus : activeDrag.anchor;
          try {
            const range = document.createRange();
            range.setStart(start.node, start.offset);
            range.setEnd(end.node, end.offset);
            activeDrag.liveRange = range;
            const pageBox = surf.getBoundingClientRect();
            const rawRects: NormalizedRect[] = Array.from(range.getClientRects())
              .filter((r) => r.width > 1 && r.height > 1)
              .map((r) => ({
                x: Math.max(0, Math.min(1, (r.left - pageBox.left) / pageBox.width)),
                y: Math.max(0, Math.min(1, (r.top - pageBox.top) / pageBox.height)),
                w: Math.max(0.01, Math.min(1, r.width / pageBox.width)),
                h: Math.max(0.008, Math.min(1, r.height / pageBox.height)),
              }));
            setLiveSelectionRects(
              rawRects.length > 0 ? mergeSameLineHighlightRects(rawRects) : null
            );
          } catch {
            // ignore transient detached text node
          }
        }
        return;
      }

      if (activePointerIdRef.current !== e.pointerId || !surfaceRef.current) return;
      e.preventDefault();
      const box = surfaceRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      const rawY = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.55;

      if (inkTool === 'eraser') {
        const hit = strokes.find((s) => hitTestStroke(s, x, rawY));
        if (hit) onDeleteInkStroke(hit.id);
        return;
      }

      let y = rawY;
      let pointP = pressure;
      if (inkTool === 'highlighter') {
        const locked = lockedLineRef.current;
        if (locked && Math.abs(rawY - locked.centerY) <= Math.max(0.01, locked.height * 0.72)) {
          // Stay locked sharply onto the current text line at that line's exact font height
          y = locked.centerY;
          pointP = locked.height;
        } else {
          const matched = findTextRunAt(x, rawY);
          if (matched) {
            const normH = Math.max(0.006, Math.min(0.14, matched.h));
            lockedLineRef.current = { centerY: matched.centerY, height: normH };
            y = matched.centerY;
            pointP = normH;
            const adaptedSvgWidth = Math.max(8, Math.min(84, normH * svgHeight));
            if (Math.abs(adaptedSvgWidth - liveHighlightWidthRef.current) > 1.5) {
              liveHighlightWidthRef.current = adaptedSvgWidth;
              setLiveHighlightWidth(adaptedSvgWidth);
            }
          } else {
            lockedLineRef.current = null;
            pointP = Math.max(0.006, Math.min(0.14, medianTextHeightRef.current));
          }
        }
      }

      const prev = livePointsRef.current[livePointsRef.current.length - 1];
      if (prev && Math.hypot(x - prev.x, y - prev.y) < 0.0022) return;

      const nextPts = [...livePointsRef.current, { x, y, p: pointP }];
      livePointsRef.current = nextPts;
      setLivePoints(nextPts);
    };

    const finishInkStroke = (e: React.PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouchCountRef.current.delete(e.pointerId);
      }
      if (stylusHoldRef.current && stylusHoldRef.current.pointerId === e.pointerId) {
        clearStylusHoldTimer();
      }
      const activeDrag = smartDragRef.current;
      if (activeDrag && activeDrag.pointerId === e.pointerId) {
        smartDragRef.current = null;
        setLiveSelectionRects(null);
        setLiveBoxRect(null);
        setHoldReticle(null);
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (e.type === 'pointerup') {
          window.getSelection()?.removeAllRanges();
          if (activeDrag.kind === 'box') {
            const finalRect = activeDrag.liveBox;
            if (
              activeDrag.moved &&
              finalRect &&
              finalRect.w > 0.02 &&
              finalRect.h > 0.015 &&
              canvasRef.current
            ) {
              onCompleteDragBox(canvasRef.current, finalRect, pageNumber, 'snip-card');
            } else {
              // Short tap/click on empty space dismisses any active selection cleanly
              onRangeSelected(pageNumber, null, surfaceRef.current, activeDrag.allowDuringWriting);
            }
          } else {
            onRangeSelected(
              pageNumber,
              activeDrag.moved ? activeDrag.liveRange : null,
              surfaceRef.current,
              activeDrag.allowDuringWriting
            );
          }
        }
        return;
      }
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;

      if (inkTool !== 'eraser' && livePointsRef.current.length > 0) {
        const pts = livePointsRef.current;
        const avgPressure =
          pts.reduce((sum, pt) => sum + pt.p, 0) / Math.max(1, pts.length);
        const savedWidth =
          inkTool === 'highlighter'
            ? liveHighlightWidthRef.current
            : writingConfig.penWidth * (0.65 + avgPressure * 0.75);

        onSaveInkStroke({
          id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          docId,
          page: pageNumber,
          tool: inkTool,
          color:
            inkTool === 'highlighter'
              ? writingConfig.highlighterColor
              : writingConfig.penColor,
          width: Math.round(savedWidth * 10) / 10,
          points: pts,
          createdAt: Date.now(),
        });
      }

      lockedLineRef.current = null;
      livePointsRef.current = [];
      setLivePoints(null);
    };

    const isFlashOnThisPage =
      activeFlash && activeFlash.flash && activeFlash.bbox && activeFlash.page === pageNumber;

    const borderClass = seamlessCrop
      ? `border-x border-metro-border ${isFirstPage ? 'border-t' : ''} ${
          isLastPage ? 'border-b' : 'border-b border-metro-border/25'
        }`
      : 'border border-metro-border';

    const liveColor =
      inkTool === 'highlighter' ? writingConfig.highlighterColor : writingConfig.penColor;
    const liveWidth =
      inkTool === 'highlighter' ? writingConfig.highlighterWidth : writingConfig.penWidth;

    return (
      <div
        data-page-number={pageNumber}
        style={{
          width: `${Math.floor(targetWidth)}px`,
          height: `${Math.floor(visibleHeight)}px`,
          backgroundColor: 'var(--metro-pdf-bg)',
        }}
        className={`relative mx-auto shrink-0 overflow-hidden ${borderClass}`}
      >
        {isMounted ? (
          <div
            ref={surfaceRef}
            data-page-surface={pageNumber}
            onPointerDown={handleInkPointerDown}
            onPointerMove={handleInkPointerMove}
            onPointerUp={finishInkStroke}
            onPointerCancel={finishInkStroke}
            style={{
              width: `${fullWidth}px`,
              height: `${fullHeight}px`,
              left: `-${cropLeftPx}px`,
              top: `-${cropTopPx}px`,
              isolation: 'isolate',
            }}
            className={`relative ${!writingMode && dragMode === 'none' ? 'cursor-crosshair' : ''}`}
          >
            <canvas
              ref={canvasRef}
              style={{ filter: 'var(--metro-pdf-filter)' }}
              className="block w-full h-full"
            />

            {/* Eye-friendly page paper tint (multiplies cleanly over filtered canvas) */}
            <div
              aria-hidden="true"
              style={{
                backgroundColor: 'var(--metro-pdf-tint)',
                mixBlendMode: 'multiply',
              }}
              className="absolute inset-0 pointer-events-none"
            />

            {renderStatus === 'loading' && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <Loader2 className="w-5 h-5 animate-spin text-metro-muted/70" />
              </div>
            )}

            {renderStatus === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-metro-surface/90 text-metro-ink">
                <span className="text-xs text-metro-muted">Could not render page {pageBadgeLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    lastRenderedRef.current = null;
                    setRenderStatus('loading');
                    setRenderRetryNonce((n) => n + 1);
                  }}
                  className="h-7 px-3 border border-metro-border bg-metro-bg hover:bg-metro-surface-alt text-xs font-medium rounded-[2px] cursor-pointer"
                >
                  Retry Page
                </button>
              </div>
            )}

            {/* Saved Highlight & Tagged Selection Overlays */}
            <div className="absolute inset-0 pointer-events-none">
              {highlights.map((hl) => {
                const hasNote = Boolean(hl.note?.trim());
                return hl.rects.map((r, rIdx) => (
                  <React.Fragment key={`${hl.id}-${rIdx}`}>
                    <div
                      style={{
                        left: `${r.x * 100}%`,
                        top: `${r.y * 100}%`,
                        width: `${r.w * 100}%`,
                        height: `${r.h * 100}%`,
                        backgroundColor: HIGHLIGHT_FILLS[hl.color],
                      }}
                      className="absolute rounded-[2px] mix-blend-multiply"
                    />
                    {hasNote && (
                      <div
                        style={{
                          left: `${r.x * 100}%`,
                          top: `${(r.y + r.h) * 100}%`,
                          width: `${r.w * 100}%`,
                        }}
                        className="absolute h-[2px] bg-amber-500/85 pointer-events-none"
                      />
                    )}
                  </React.Fragment>
                ));
              })}

              {/* Custom In-App Active Selection Highlight (prevents browser selection popups/handles) */}
              {(liveSelectionRects ?? activeSelectionRects)?.map((r, sIdx) => (
                <div
                  key={`sel-${sIdx}`}
                  style={{
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.w * 100}%`,
                    height: `${r.h * 100}%`,
                  }}
                  className="absolute rounded-[1px] bg-metro-accent/25 ring-1 ring-metro-accent/20"
                />
              ))}

              {/* User-Marked Selection / Table / Image Occlusion Regions */}
              {zonePins.map((pin) =>
                pin.bbox ? (
                  <div
                    key={pin.id}
                    style={{
                      left: `${pin.bbox.x * 100}%`,
                      top: `${pin.bbox.y * 100}%`,
                      width: `${Math.max(0.06, pin.bbox.w) * 100}%`,
                      height: `${Math.max(0.03, pin.bbox.h) * 100}%`,
                    }}
                    className="absolute border-2 border-dashed border-metro-accent bg-metro-accent-soft/20"
                  />
                ) : null
              )}

              {/* Active Pending Snip Highlight */}
              {pendingRegionForPage && (
                <div
                  style={{
                    left: `${pendingRegionForPage.rect.x * 100}%`,
                    top: `${pendingRegionForPage.rect.y * 100}%`,
                    width: `${Math.max(0.06, pendingRegionForPage.rect.w) * 100}%`,
                    height: `${Math.max(0.03, pendingRegionForPage.rect.h) * 100}%`,
                  }}
                  className="absolute border-2 border-dashed border-metro-accent bg-metro-accent-soft/25"
                />
              )}
            </div>

            {/* Interactive Inline Tags Right Next to Saved Highlights & Region Selections */}
            {dragMode === 'none' && !writingMode && (
              <div className="absolute inset-0 pointer-events-none z-25">
                {highlights.map((hl) => {
                  const anchorRect = hl.rects[0];
                  if (!anchorRect) return null;
                  const rightEdge = anchorRect.x + anchorRect.w;
                  const placeRight = rightEdge < 0.78;
                  const isEditing = openInlineTagId === `hl-${hl.id}`;
                  const isNoteOpen = openNoteId === hl.id;
                  const hasNote = Boolean(hl.note?.trim());
                  const hlTags = hl.tags ?? [];
                  return (
                    <div
                      key={`tag-hl-${hl.id}`}
                      data-inline-note-card={isNoteOpen ? 'true' : undefined}
                      onMouseDown={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={
                        placeRight
                          ? {
                              left: `${Math.min(0.95, rightEdge + 0.008) * 100}%`,
                              top: `${Math.max(0.005, anchorRect.y - 0.004) * 100}%`,
                            }
                          : {
                              right: `${Math.max(1, (1 - rightEdge) * 100)}%`,
                              top: `${Math.max(0.005, anchorRect.y - 0.032) * 100}%`,
                            }
                      }
                      className={`absolute pointer-events-auto flex flex-col gap-1 ${
                        placeRight ? 'items-start' : 'items-end'
                      } ${isNoteOpen || isEditing ? 'z-40' : ''}`}
                    >
                      <div className="flex items-center gap-1">
                        {/* Icon-only Amber Note Toggle Badge */}
                        {hasNote && (
                          <button
                            type="button"
                            data-inline-note-card="true"
                            onClick={() => {
                              setOpenInlineTagId(null);
                              setShowNoteTags(false);
                              setOpenNoteId(isNoteOpen ? null : hl.id);
                            }}
                            title={isNoteOpen ? 'Hide note' : `${hl.note}`}
                            aria-label={isNoteOpen ? 'Hide note' : 'Show note'}
                            aria-expanded={isNoteOpen}
                            className={`h-5 w-5 rounded-[2px] border flex items-center justify-center cursor-pointer ${
                              isNoteOpen
                                ? 'bg-metro-bg text-amber-600 border-amber-500 ring-1 ring-amber-500/40'
                                : 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600'
                            }`}
                          >
                            <MessageSquare className="w-2.5 h-2.5 shrink-0" />
                          </button>
                        )}

                        {/* Show compact Tag chip only when tagged OR when highlight has no note */}
                        {(!hasNote || hlTags.length > 0) && (
                          <div className="flex items-center gap-0.5 bg-metro-bg/95 border border-metro-border rounded-[2px] px-1 py-0.5">
                            {hlTags.length > 0 ? (
                              hlTags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => {
                                    setOpenNoteId(null);
                                    setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`);
                                  }}
                                  title={`${tag}`}
                                  className="px-1 py-0 text-[9px] font-mono font-semibold bg-metro-accent text-metro-accent-ink rounded-[1px] leading-tight cursor-pointer whitespace-nowrap"
                                >
                                  {tag}
                                </button>
                              ))
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenNoteId(null);
                                  setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`);
                                }}
                                title="Tags"
                                aria-label="Add study tag"
                                className="w-3.5 h-3.5 text-metro-muted hover:text-metro-ink flex items-center justify-center cursor-pointer"
                              >
                                <Tag className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenNoteId(null);
                                setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`);
                              }}
                              title="Edit tags"
                              aria-label="Edit highlight tags"
                              className="w-3.5 h-3.5 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Dedicated Minimal Note Card (icon-only footer, hairline amber border) */}
                      {isNoteOpen && (
                        <div
                          data-inline-note-card="true"
                          className="w-[220px] bg-metro-bg border border-amber-500/70 rounded-[2px] p-2 space-y-1.5 shadow-md"
                        >
                          {onUpdateHighlightNote ? (
                            <textarea
                              rows={3}
                              autoFocus
                              value={hl.note}
                              onChange={(e) => onUpdateHighlightNote(hl.id, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setOpenNoteId(null);
                                  setShowNoteTags(false);
                                }
                              }}
                              placeholder="Note..."
                              aria-label="Highlight note"
                              className="w-full text-[11.5px] leading-snug text-metro-ink bg-transparent resize-none focus:outline-none select-text"
                            />
                          ) : (
                            <p className="text-[11.5px] leading-snug text-metro-ink whitespace-pre-wrap select-text">
                              {hl.note}
                            </p>
                          )}

                          {showNoteTags && (
                            <div className="pt-1.5 border-t border-metro-border">
                              <TagEditor
                                tags={hlTags}
                                availableTags={availableTags}
                                onToggleTag={(tag) => onToggleHighlightTag?.(hl.id, tag)}
                                compact
                                startOpen
                              />
                            </div>
                          )}

                          <div className="pt-1 border-t border-metro-border flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => setShowNoteTags((v) => !v)}
                              title="Tags"
                              aria-label="Toggle tags"
                              className={`h-5 w-5 rounded-[2px] flex items-center justify-center cursor-pointer ${
                                showNoteTags
                                  ? 'bg-metro-accent-soft text-metro-accent'
                                  : 'text-metro-muted hover:text-metro-ink'
                              }`}
                            >
                              <Tag className="w-3 h-3" />
                            </button>
                            <div className="flex items-center gap-1">
                              {onDeleteHighlight && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteHighlight(hl.id);
                                    setOpenNoteId(null);
                                    setShowNoteTags(false);
                                  }}
                                  title="Delete"
                                  aria-label="Delete note"
                                  className="h-5 w-5 flex items-center justify-center text-metro-muted hover:text-metro-danger rounded-[2px] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenNoteId(null);
                                  setShowNoteTags(false);
                                }}
                                title="Done"
                                aria-label="Close note"
                                className="h-5 w-5 flex items-center justify-center text-metro-accent hover:bg-metro-accent-soft rounded-[2px] cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {isEditing && (
                        <div className="bg-metro-bg border border-metro-ink rounded-[2px] p-1.5 flex flex-col gap-1.5 w-[220px] z-40 shadow-md">
                          <TagEditor
                            tags={hlTags}
                            availableTags={availableTags}
                            onToggleTag={(tag) => onToggleHighlightTag?.(hl.id, tag)}
                            compact
                            startOpen
                          />
                          <div className="flex items-center justify-end gap-1 pt-1 border-t border-metro-border">
                            {onDeleteHighlight && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteHighlight(hl.id);
                                  setOpenInlineTagId(null);
                                }}
                                title="Delete highlight"
                                aria-label="Delete highlight"
                                className="h-5 w-5 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-danger hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setOpenInlineTagId(null)}
                              aria-label="Close tag editor"
                              className="h-5 w-5 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                          {onUpdateHighlightNote && (
                            <input
                              type="text"
                              value={hl.note}
                              onChange={(e) => onUpdateHighlightNote(hl.id, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  setOpenInlineTagId(null);
                                }
                              }}
                              placeholder="Add note..."
                              className="w-full h-6 px-1.5 text-[11px] bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Interactive Inline Tags Right Next to Saved Region / Table / Occlusion Selections */}
                {zonePins.map((pin) => {
                  if (!pin.bbox) return null;
                  const rightEdge = pin.bbox.x + Math.max(0.06, pin.bbox.w);
                  const placeRight = rightEdge < 0.76;
                  const isEditing = openInlineTagId === `pin-${pin.id}`;
                  const pinTags = pin.tags ?? [];
                  return (
                    <div
                      key={`tag-pin-${pin.id}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={
                        placeRight
                          ? {
                              left: `${Math.min(0.96, rightEdge + 0.008) * 100}%`,
                              top: `${Math.max(0.005, pin.bbox.y) * 100}%`,
                            }
                          : {
                              left: `${Math.max(0.01, pin.bbox.x) * 100}%`,
                              top: `${Math.max(0.005, pin.bbox.y - 0.032) * 100}%`,
                            }
                      }
                      className={`absolute pointer-events-auto flex flex-col items-start gap-0.5 ${
                        isEditing ? 'z-40' : ''
                      }`}
                    >
                      <div className="flex items-center gap-0.5 bg-metro-bg/95 border border-metro-accent rounded-[2px] px-1 py-0.5">
                        {pinTags.length > 0 ? (
                          pinTags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setOpenInlineTagId(isEditing ? null : `pin-${pin.id}`)
                              }
                              title={`Tagged ${tag} — Click to edit tags`}
                              className="px-1 py-0 text-[9px] font-mono font-semibold bg-metro-accent text-metro-accent-ink rounded-[1px] leading-tight cursor-pointer whitespace-nowrap"
                            >
                              {tag}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenInlineTagId(isEditing ? null : `pin-${pin.id}`)
                            }
                            title="Add tag"
                            aria-label="Add region tag"
                            className="w-3.5 h-3.5 text-metro-accent hover:text-metro-ink flex items-center justify-center cursor-pointer"
                          >
                            <Tag className="w-2.5 h-2.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenInlineTagId(isEditing ? null : `pin-${pin.id}`)
                          }
                          title="Edit tags on this selection"
                          aria-label="Edit region tags"
                          className="w-3.5 h-3.5 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      {isEditing && (
                        <div className="bg-metro-bg border border-metro-ink rounded-[2px] p-1.5 flex flex-col gap-1.5 w-[225px] z-40 shadow-md">
                          <TagEditor
                            tags={pinTags}
                            availableTags={availableTags}
                            onToggleTag={(tag) => onTogglePinTag?.(pin.id, tag)}
                            compact
                            startOpen
                          />
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-metro-border">
                            {pin.imageDataUrl && onOpenPinOcclusion ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenPinOcclusion(pin);
                                  setOpenInlineTagId(null);
                                }}
                                title="Mask sections manually for Image Occlusion card"
                                className="h-5 px-1.5 text-[10px] font-mono border border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
                              >
                                Mask
                              </button>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1">
                              {onRemoveFocusPin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveFocusPin(pin.id);
                                    setOpenInlineTagId(null);
                                  }}
                                  title="Remove selection"
                                  aria-label="Remove selection"
                                  className="h-5 w-5 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-danger hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setOpenInlineTagId(null)}
                                aria-label="Close region tag editor"
                                className="h-5 w-5 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              </div>
            )}

            {/* Smart Adaptive Highlighter Layer (own mix-blend-multiply SVG so PDF text stays razor sharp on Safari & desktop) */}
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none z-15 mix-blend-multiply"
            >
              {strokes
                .filter((s) => s.tool === 'highlighter')
                .map((stroke) => {
                  const bands = buildHighlighterBands(
                    stroke.points,
                    stroke.width,
                    svgWidth,
                    svgHeight
                  );
                  if (bands && bands.length > 0) {
                    return (
                      <g key={stroke.id} fill={stroke.color} fillOpacity={0.42}>
                        {bands.map((band, bIdx) => (
                          <rect
                            key={bIdx}
                            x={band.x}
                            y={band.y}
                            width={band.w}
                            height={band.h}
                            rx={band.rx}
                            ry={band.rx}
                          />
                        ))}
                      </g>
                    );
                  }
                  return (
                    <path
                      key={stroke.id}
                      d={buildSvgPathFromPoints(stroke.points, svgWidth, svgHeight)}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={0.42}
                    />
                  );
                })}

              {inkTool === 'highlighter' && livePoints && livePoints.length > 0 && (() => {
                const bands = buildHighlighterBands(
                  livePoints,
                  liveHighlightWidth,
                  svgWidth,
                  svgHeight
                );
                if (bands && bands.length > 0) {
                  return (
                    <g fill={liveColor} fillOpacity={0.42}>
                      {bands.map((band, bIdx) => (
                        <rect
                          key={bIdx}
                          x={band.x}
                          y={band.y}
                          width={band.w}
                          height={band.h}
                          rx={band.rx}
                          ry={band.rx}
                        />
                      ))}
                    </g>
                  );
                }
                return (
                  <path
                    d={buildSvgPathFromPoints(livePoints, svgWidth, svgHeight)}
                    fill="none"
                    stroke={liveColor}
                    strokeWidth={liveHighlightWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={0.42}
                  />
                );
              })()}
            </svg>

            {/* Persisted Stylus & Pen Ink Vector Layer (aspect-true, zoom-synchronized) */}
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none z-15"
            >
              {strokes
                .filter((s) => s.tool !== 'highlighter')
                .map((stroke) => (
                  <path
                    key={stroke.id}
                    d={buildSvgPathFromPoints(stroke.points, svgWidth, svgHeight)}
                    fill="none"
                    stroke={stroke.color}
                    strokeWidth={stroke.width * 1.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={0.92}
                  />
                ))}

              {inkTool !== 'highlighter' && livePoints && livePoints.length > 0 && (
                <path
                  d={buildSvgPathFromPoints(livePoints, svgWidth, svgHeight)}
                  fill="none"
                  stroke={liveColor}
                  strokeWidth={liveWidth * 1.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.92}
                />
              )}
            </svg>

            {/* Bounding-Box Citation Flash (2px accent border over matched paragraph) */}
            {isFlashOnThisPage && activeFlash.bbox && (
              <div
                key={`flash-${activeFlash.nonce}`}
                data-ui-id="citation-bbox-highlight"
                style={{
                  left: `${activeFlash.bbox.x * 100}%`,
                  top: `${activeFlash.bbox.y * 100}%`,
                  width: `${Math.max(0.08, activeFlash.bbox.w) * 100}%`,
                  height: `${Math.max(0.03, activeFlash.bbox.h) * 100}%`,
                }}
                className="absolute pointer-events-none citation-bbox-flash z-20"
              />
            )}

            {/* Selectable Transparent Text Layer */}
            <div
              ref={textLayerRef}
              className={`pdf-text-layer z-10 ${
                dragMode !== 'none' || writingMode ? 'pointer-events-none select-none' : ''
              }`}
            />

            {/* Writing Mode Visual Cursor Layer (pointer events handled seamlessly on surfaceRef so stylus auto-detects & fingers scroll) */}
            {writingMode && dragMode === 'none' && (
              <div
                data-ui-id="ink-writing-layer"
                style={{
                  touchAction:
                    writingConfig.palmRejection || writingConfig.stylusOnly
                      ? 'pan-y pinch-zoom'
                      : 'none',
                }}
                className={`absolute inset-0 z-30 ${
                  inkTool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
                }`}
              />
            )}

            {/* Live Smart Empty-Space Marquee Box (Mouse & Stylus) */}
            {dragMode === 'none' && liveBoxRect && (
              <div
                style={{
                  left: `${liveBoxRect.x * 100}%`,
                  top: `${liveBoxRect.y * 100}%`,
                  width: `${liveBoxRect.w * 100}%`,
                  height: `${liveBoxRect.h * 100}%`,
                }}
                className="absolute z-35 pointer-events-none border-2 border-dashed border-metro-accent bg-metro-accent-soft"
              />
            )}

            {/* Stylus Hold-to-Select Engagement Reticle */}
            {holdReticle && (
              <div
                style={{
                  left: `${holdReticle.x * 100}%`,
                  top: `${holdReticle.y * 100}%`,
                }}
                className="absolute z-40 pointer-events-none -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-metro-accent bg-metro-accent-soft/45 animate-ping"
              />
            )}

            {/* Region Selection / Image Occlusion / OCR Crosshair Layer */}
            {dragMode !== 'none' && (
              <div
                onPointerDown={handleDragPointerDown}
                onPointerMove={handleDragPointerMove}
                onPointerUp={handleDragPointerUp}
                className="absolute inset-0 z-35 cursor-crosshair bg-metro-accent-soft/15 touch-none"
              >
                {dragRect && (
                  <div
                    style={{
                      left: `${dragRect.x * 100}%`,
                      top: `${dragRect.y * 100}%`,
                      width: `${dragRect.w * 100}%`,
                      height: `${dragRect.h * 100}%`,
                    }}
                    className={`absolute border-2 border-metro-accent bg-metro-accent-soft ${
                      dragMode !== 'ocr' ? 'border-dashed' : ''
                    }`}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="w-full h-full bg-metro-surface flex items-center justify-center">
            <span className="text-xs font-mono tabular-nums text-metro-muted">
              {pageBadgeLabel}
            </span>
          </div>
        )}

        <div className="absolute bottom-1 right-1.5 z-10 pointer-events-none text-[10px] font-mono tabular-nums text-metro-muted bg-metro-bg/85 border border-metro-border px-1.5 py-0">
          {pageBadgeLabel}
        </div>
      </div>
    );
  }
);

function rectsOverlap(a: NormalizedRect, b: NormalizedRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function detectAutoCropMargins(doc: LexiconDocument): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  const topCandidates: number[] = [];
  const bottomCandidates: number[] = [];
  const leftCandidates: number[] = [];
  const rightCandidates: number[] = [];

  for (const page of doc.pages) {
    if (page.paragraphs.length === 0) continue;
    const sorted = [...page.paragraphs].sort((a, b) => a.bbox.y - b.bbox.y);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];

    const isHeaderLike =
      first &&
      first.bbox.y < 0.13 &&
      first.text.length < 90 &&
      sorted.length > 1 &&
      sorted[1].bbox.y > first.bbox.y + first.bbox.h + 0.015;

    if (isHeaderLike) {
      topCandidates.push(Math.max(0.04, sorted[1].bbox.y - 0.015));
    } else if (first) {
      topCandidates.push(Math.max(0.03, first.bbox.y - 0.015));
    }

    const lastBottom = last ? last.bbox.y + last.bbox.h : 0.92;
    const isFooterLike =
      last &&
      last.bbox.y > 0.84 &&
      last.text.length < 80 &&
      sorted.length > 1;

    if (isFooterLike) {
      const prev = sorted[sorted.length - 2];
      const prevBottom = prev.bbox.y + prev.bbox.h;
      bottomCandidates.push(Math.max(0.04, 1 - prevBottom - 0.015));
    } else {
      bottomCandidates.push(Math.max(0.03, 1 - lastBottom - 0.015));
    }

    let minLeft = 1;
    let maxRight = 0;
    for (const para of page.paragraphs) {
      if (para.text.trim().length < 8) continue;
      if (para.bbox.x < minLeft) minLeft = para.bbox.x;
      const rightEdge = para.bbox.x + para.bbox.w;
      if (rightEdge > maxRight) maxRight = rightEdge;
    }
    if (minLeft < 0.4 && maxRight > 0.55) {
      leftCandidates.push(Math.max(0, minLeft - 0.018));
      rightCandidates.push(Math.max(0, 1 - maxRight - 0.018));
    }
  }

  const median = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  const clampV = (v: number) => Math.round(Math.max(0.04, Math.min(0.24, v)) * 100) / 100;
  const clampH = (v: number) => Math.round(Math.max(0, Math.min(0.22, v)) * 100) / 100;
  return {
    top: clampV(median(topCandidates, 0.08)),
    bottom: clampV(median(bottomCandidates, 0.08)),
    left: clampH(median(leftCandidates, 0)),
    right: clampH(median(rightCandidates, 0)),
  };
}

export const CenterCanvas: React.FC<CenterCanvasProps> = ({
  doc,
  aiEnabled,
  currentPage,
  pageCount,
  readerMode,
  toolbarPosition = 'fixed',
  zoom,
  fitToWidth,
  pageCrop,
  writingConfig,
  highlights,
  focusPins,
  inkStrokes,
  pageJumpRequest,
  requestedDragTool,
  requestedSnipMode,
  captureMode,
  shortcutSignal,
  onSelectCaptureMode,
  onCreateExcerpt,
  onClearRequestedDragTool,
  activeDraftHint,
  savedCardToast,
  onOpenDraftEditor,
  onDiscardDraft,
  onEditSavedCard,
  onUndoSavedCard,
  onDismissToast,
  onPageChange,
  onJumpPage,
  onChangeZoom,
  onToggleFitToWidth,
  onChangePageCrop,
  onChangeWritingConfig,
  onOpenToolsInfo,
  onOpenLibrary,
  onOpenSearch,
  toolbarPluginsSlot,
  onCreateHighlight,
  onUpdateHighlightNote,
  onToggleHighlightTag,
  onDeleteHighlight,
  onAddFocusPin,
  onTogglePinTag,
  onRemoveFocusPin,
  onCaptureTextToFront,
  onCaptureTextToBack,
  onQuickClozeFromSelection,
  onCreateImageCard,
  onAttachSnipToDraft,
  onCreateOcclusionCard,
  availableTags = [],
  onSaveInkStroke,
  onDeleteInkStroke,
  onClearInkPage,
  onSelectionAiQuery,
  onSelectionAiMakeCard,
  onSwipeEdgeLeft,
  onSwipeEdgeRight,
}) => {
  const readerMainRef = useRef<HTMLElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [containerWidth, setContainerWidth] = useState(740);
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: 1,
    end: 2,
  });

  // Logical Study Page Info (excludes Title Page / Acknowledgements / TOC front matter)
  const studyPageInfo = useMemo(
    () => getStudyPageInfo(doc, currentPage),
    [doc, currentPage]
  );

  // Single-Box Page Indicator input state (shows logical study page number or FM)
  const [pageInput, setPageInput] = useState(studyPageInfo.label);
  useEffect(() => {
    setPageInput(studyPageInfo.label);
  }, [studyPageInfo.label, currentPage]);

  const commitPageJump = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!doc || pageCount <= 0) return;
    const trimmed = pageInput.trim().toLowerCase();
    const parsed = parseInt(trimmed, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      const targetPdfPage = resolveStudyPageToPdfPage(doc, parsed);
      onJumpPage(targetPdfPage);
      setPageInput(getStudyPageInfo(doc, targetPdfPage).label);
    } else if (trimmed === 'fm' || trimmed === 'i') {
      onJumpPage(1);
    } else {
      setPageInput(studyPageInfo.label);
    }
  };

  const [cropPanelOpen, setCropPanelOpen] = useState(false);

  // Writing / Stylus Annotation Mode state
  const [writingMode, setWritingMode] = useState(false);
  const [inkTool, setInkTool] = useState<InkTool>('pen');
  const [isAdjustingPenSize, setIsAdjustingPenSize] = useState(false);

  useEffect(() => {
    if (!writingMode || inkTool !== 'pen') {
      setIsAdjustingPenSize(false);
    }
  }, [writingMode, inkTool]);

  // Highlight / Selection tools state (with Integrated Inline AI)
  const [selectionState, setSelectionState] = useState<{
    text: string;
    page: number;
    rects: NormalizedRect[];
    x: number;
    y: number;
  } | null>(null);
  const [selectionAiOpen, setSelectionAiOpen] = useState(false);
  const [selectionAiPrompt, setSelectionAiPrompt] = useState('');
  const [selectionAiBusy, setSelectionAiBusy] = useState(false);
  const [selectionAiResponse, setSelectionAiResponse] = useState<{
    content: string;
    engineLabel: string;
  } | null>(null);
  const [selectionAiStatus, setSelectionAiStatus] = useState<string | null>(null);
  const [selectionAiCopied, setSelectionAiCopied] = useState(false);
  const [selectionNoteOpen, setSelectionNoteOpen] = useState(false);
  const [selectionNoteText, setSelectionNoteText] = useState('');

  // Clear floating selection bar cleanly when zoom, crop, or AI visibility changes
  useEffect(() => {
    setSelectionState(null);
    setSelectionAiOpen(false);
    setSelectionAiResponse(null);
    setSelectionAiStatus(null);
  }, [zoom, fitToWidth, pageCrop.enabled, pageCrop.top, pageCrop.bottom, pageCrop.left, pageCrop.right]);

  useEffect(() => {
    if (!aiEnabled) {
      setSelectionAiOpen(false);
      setSelectionAiResponse(null);
      setSelectionAiStatus(null);
    }
  }, [aiEnabled]);

  const [dragMode, setDragMode] = useState<DragToolMode>('none');
  const [preferredSnipMode, setPreferredSnipMode] = useState<'image' | 'occlusion' | 'excerpt'>('image');
  const [pendingRegion, setPendingRegion] = useState<PendingRegionCapture | null>(null);
  const [occMaskDrag, setOccMaskDrag] = useState<NormalizedRect | null>(null);
  const [occPreviewPeek, setOccPreviewPeek] = useState(false);
  const [selectedOccMaskIdx, setSelectedOccMaskIdx] = useState<number | null>(null);
  const occImgRef = useRef<HTMLDivElement>(null);
  const occDragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState<{ text: string; page: number } | null>(null);
  const [ocrCopied, setOcrCopied] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastPointerTypeRef = useRef<'mouse' | 'pen' | 'touch' | null>(null);
  const lastCustomSelectionAtRef = useRef<number>(0);
  const activeTouchPointerIdsRef = useRef<Set<number>>(new Set());
  const touchUnlockTimerRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);
  const handledJumpNonceRef = useRef<number | null>(null);

  const lockFingerTextSelection = useCallback(() => {
    if (touchUnlockTimerRef.current !== null) {
      window.clearTimeout(touchUnlockTimerRef.current);
      touchUnlockTimerRef.current = null;
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.dataset.touchActive = '1';
    }
  }, []);

  const unlockFingerTextSelection = useCallback(() => {
    if (touchUnlockTimerRef.current !== null) {
      window.clearTimeout(touchUnlockTimerRef.current);
      touchUnlockTimerRef.current = null;
    }
    if (scrollContainerRef.current) {
      delete scrollContainerRef.current.dataset.touchActive;
    }
  }, []);

  const scheduleUnlockFingerTextSelection = useCallback(() => {
    if (touchUnlockTimerRef.current !== null) {
      window.clearTimeout(touchUnlockTimerRef.current);
    }
    touchUnlockTimerRef.current = window.setTimeout(() => {
      touchUnlockTimerRef.current = null;
      if (scrollContainerRef.current && activeTouchPointerIdsRef.current.size === 0) {
        delete scrollContainerRef.current.dataset.touchActive;
      }
    }, 350);
  }, []);

  useEffect(() => {
    return () => {
      if (touchUnlockTimerRef.current !== null) {
        window.clearTimeout(touchUnlockTimerRef.current);
      }
    };
  }, []);

  const handleReaderTouchStartCapture = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const hasStylus = Array.from(e.touches).some(
        (t) => (t as React.Touch & { touchType?: string }).touchType === 'stylus'
      );
      if (hasStylus) {
        lastPointerTypeRef.current = 'pen';
        unlockFingerTextSelection();
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('input, textarea, [contenteditable="true"]')) return;
      lastPointerTypeRef.current = 'touch';
      lockFingerTextSelection();
    },
    [lockFingerTextSelection, unlockFingerTextSelection]
  );

  const handleReaderTouchEndCapture = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length === 0) {
        scheduleUnlockFingerTextSelection();
      }
    },
    [scheduleUnlockFingerTextSelection]
  );

  const handleReaderPointerDownCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchPointerIdsRef.current.add(e.pointerId);
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('input, textarea, [contenteditable="true"]')) return;
        lastPointerTypeRef.current = 'touch';
        lockFingerTextSelection();
      } else if (e.pointerType === 'pen' || e.pointerType === 'mouse') {
        lastPointerTypeRef.current = e.pointerType;
        unlockFingerTextSelection();
      }
    },
    [lockFingerTextSelection, unlockFingerTextSelection]
  );

  const handleReaderPointerUpCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchPointerIdsRef.current.delete(e.pointerId);
        if (activeTouchPointerIdsRef.current.size === 0) {
          scheduleUnlockFingerTextSelection();
        }
      }
    },
    [scheduleUnlockFingerTextSelection]
  );

  const lastCaptureNonAnnotateRef = useRef<CaptureMode>(
    captureMode === 'annotate' ? 'qa' : captureMode
  );
  const prevCaptureModeRef = useRef<CaptureMode>(captureMode);
  const [dialOpenNonce, setDialOpenNonce] = useState(0);
  const lastShortcutNonceRef = useRef<number | null>(null);

  const [userChoseSelect, setUserChoseSelect] = useState(false);
  const stylusDefaultMode = writingConfig.stylusDefaultMode ?? 'annotate';
  const prevStylusDefaultRef = useRef(stylusDefaultMode);

  // Reset explicit session override whenever the user changes Default Stylus Behavior in Settings
  useEffect(() => {
    if (prevStylusDefaultRef.current !== stylusDefaultMode) {
      prevStylusDefaultRef.current = stylusDefaultMode;
      setUserChoseSelect(false);
      if (stylusDefaultMode === 'select' && writingMode) {
        setWritingMode(false);
        if (captureMode === 'annotate') {
          onSelectCaptureMode(lastCaptureNonAnnotateRef.current, { activateSnip: false });
        }
      }
    }
  }, [stylusDefaultMode, writingMode, captureMode, onSelectCaptureMode]);

  const stylusAutoAnnotate = stylusDefaultMode === 'annotate' && !userChoseSelect;

  // Sync writingMode cleanly whenever the user switches to/from Annotate on the circular dial
  useEffect(() => {
    if (captureMode !== 'annotate') {
      lastCaptureNonAnnotateRef.current = captureMode;
    }
    if (prevCaptureModeRef.current !== captureMode) {
      prevCaptureModeRef.current = captureMode;
      if (captureMode === 'annotate') {
        setUserChoseSelect(false);
        setDragMode('none');
        setSelectionState(null);
        setWritingMode(true);
      } else {
        // Explicit switch to a capture/selection mode pauses auto-annotate until re-enabled
        setUserChoseSelect(true);
        setWritingMode(false);
      }
    } else if (captureMode === 'annotate' && !writingMode && dragMode === 'none') {
      setWritingMode(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captureMode]);

  // Honor customizable PC keyboard shortcuts dispatched from App.tsx
  useEffect(() => {
    if (!shortcutSignal || shortcutSignal.nonce === lastShortcutNonceRef.current) return;
    lastShortcutNonceRef.current = shortcutSignal.nonce;
    if (shortcutSignal.action === 'toggle-annotate') {
      const next = !writingMode;
      setDragMode('none');
      setSelectionState(null);
      setWritingMode(next);
      setUserChoseSelect(!next);
      if (next && captureMode !== 'annotate') {
        onSelectCaptureMode('annotate');
      } else if (!next && captureMode === 'annotate') {
        onSelectCaptureMode(lastCaptureNonAnnotateRef.current, { activateSnip: false });
      }
    } else if (shortcutSignal.action === 'toggle-crop') {
      setCropPanelOpen((v) => !v);
    } else if (shortcutSignal.action === 'toggle-dial') {
      setDialOpenNonce((n) => n + 1);
    }
  }, [shortcutSignal, writingMode, captureMode, onSelectCaptureMode]);

  // Honor external snip/tool activation requests from the Flashcards Create studio
  useEffect(() => {
    if (requestedDragTool && requestedDragTool !== 'none') {
      setUserChoseSelect(true);
      setWritingMode(false);
      setDragMode(requestedDragTool);
      if (requestedSnipMode) {
        setPreferredSnipMode(requestedSnipMode);
      }
      setSelectionState(null);
      onClearRequestedDragTool?.();
    }
  }, [requestedDragTool, requestedSnipMode, onClearRequestedDragTool]);

  // Automatic stylus detection: only activates when Default Stylus Behavior is 'annotate'
  // and the user hasn't explicitly switched to a Selection/Capture mode.
  const handleStylusInputEvent = useCallback(
    (pointerType: string, _pressure: number) => {
      if (pointerType === 'pen' && stylusAutoAnnotate) {
        setWritingMode(true);
        if (captureMode !== 'annotate') {
          prevCaptureModeRef.current = 'annotate';
          onSelectCaptureMode('annotate');
        }
        if (!writingConfig.palmRejection) {
          onChangeWritingConfig({ ...writingConfig, palmRejection: true });
        }
      }
    },
    [stylusAutoAnnotate, captureMode, onSelectCaptureMode, writingConfig, onChangeWritingConfig]
  );

  // Stream PDFDocumentProxy via BlobRangeTransport / direct buffer (works on iPadOS Safari & desktop without blob: URL fetch errors)
  useEffect(() => {
    let active = true;
    let taskRef: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    setPdfProxy(null);
    setSelectionState(null);
    setPendingRegion(null);

    if (!doc) return;

    (async () => {
      try {
        const blob =
          (await getPdfBlob(doc.id)) ??
          (doc.pdfData ? new Blob([doc.pdfData], { type: 'application/pdf' }) : null);
        if (!active || !blob) return;

        const task = await openPdfLoadingTask(blob);
        if (!active) {
          await task.destroy().catch(() => {});
          return;
        }
        taskRef = task;
        const loaded = await task.promise;
        if (!active) {
          await task.destroy().catch(() => {});
          return;
        }
        setPdfProxy(loaded);
      } catch (err) {
        console.error('Failed to load PDF document proxy:', err);
      }
    })();

    return () => {
      active = false;
      if (taskRef) {
        taskRef.destroy().catch(() => {});
      }
    };
  }, [doc?.id]);

  // Measure center pane container width via ResizeObserver (with 4px deadband to prevent scrollbar oscillation jitter)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const update = () => {
      const nextWidth = Math.max(280, Math.floor(el.clientWidth - 28));
      setContainerWidth((prev) => (Math.abs(nextWidth - prev) < 4 ? prev : nextWidth));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeCropTop = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.top ?? 0)) : 0;
  const activeCropBottom = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.bottom ?? 0)) : 0;
  const activeCropLeft = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.left ?? 0)) : 0;
  const activeCropRight = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.right ?? 0)) : 0;
  const seamlessActive = pageCrop.enabled && pageCrop.seamless && readerMode === 'continuous';
  const docPages = doc?.pages;

  // Precompute exact integer page layout metrics (depend on doc?.pages, not doc, so background
  // concept/count updates never churn layout or scroll position)
  const pageMetrics = useMemo(() => {
    if (!docPages || docPages.length === 0) return [];
    const targetWidth = Math.floor(
      fitToWidth
        ? Math.max(280, containerWidth)
        : Math.max(280, Math.min(820, containerWidth) * zoom)
    );
    const visibleWidthFraction = Math.max(0.4, 1 - activeCropLeft - activeCropRight);
    const fullWidth = Math.floor(targetWidth / visibleWidthFraction);
    const cropLeftPx = Math.floor(fullWidth * activeCropLeft);
    const gap = seamlessActive ? 0 : 16;
    let offsetY = 12;
    return docPages.map((p) => {
      const aspect = p.height / (p.width || 612);
      const fullHeight = Math.floor(fullWidth * aspect);
      const cropTopPx = Math.floor(fullHeight * activeCropTop);
      const visibleHeight = Math.floor(
        Math.max(80, fullHeight * Math.max(0.35, 1 - activeCropTop - activeCropBottom))
      );
      const metric = {
        page: p.page,
        width: targetWidth,
        fullWidth,
        fullHeight,
        visibleHeight,
        cropLeftPx,
        cropTopPx,
        top: offsetY,
        bottom: offsetY + visibleHeight,
      };
      offsetY += visibleHeight + gap;
      return metric;
    });
  }, [
    docPages,
    containerWidth,
    zoom,
    fitToWidth,
    activeCropTop,
    activeCropBottom,
    activeCropLeft,
    activeCropRight,
    seamlessActive,
  ]);

  // Keep horizontal scroll strictly locked to 0 whenever the PDF fits inside the viewport width
  const needsHorizontalScroll =
    !fitToWidth && pageMetrics.length > 0 && pageMetrics[0].width > containerWidth + 8;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || needsHorizontalScroll) return;
    if (el.scrollLeft !== 0) {
      el.scrollLeft = 0;
    }
  }, [needsHorizontalScroll, containerWidth, zoom, fitToWidth]);

  // Ref-backed currentPage + per-document exact { page, offsetFraction } anchors so tab switches,
  // orientation changes, Continuous <-> Single mode switches, Fit-to-Width toggles, zoom changes,
  // and sidebar resizes NEVER jump randomly to a different page.
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const docAnchorsRef = useRef<Map<string, { page: number; offsetFraction: number }>>(new Map());
  const readingAnchorRef = useRef<{ docId: string; page: number; offsetFraction: number }>({
    docId: doc?.id ?? '',
    page: currentPage,
    offsetFraction: 0,
  });
  const prevLayoutKeyRef = useRef<string>('');
  const scrollRafRef = useRef<number | null>(null);
  const jumpTimerRef = useRef<number | null>(null);

  // Keep anchor synced per document without wiping saved offsetFraction on tab switch
  useEffect(() => {
    if (!doc) return;
    const saved = docAnchorsRef.current.get(doc.id);
    if (readingAnchorRef.current.docId !== doc.id) {
      const nextAnchor = saved ?? { page: currentPage, offsetFraction: 0 };
      if (!saved) {
        docAnchorsRef.current.set(doc.id, nextAnchor);
      }
      readingAnchorRef.current = {
        docId: doc.id,
        page: nextAnchor.page,
        offsetFraction: nextAnchor.offsetFraction,
      };
      prevLayoutKeyRef.current = '';
    } else if (readerMode === 'single') {
      const nextAnchor = { page: currentPage, offsetFraction: 0 };
      docAnchorsRef.current.set(doc.id, nextAnchor);
      readingAnchorRef.current = { docId: doc.id, ...nextAnchor };
    }
  }, [doc?.id, currentPage, readerMode]);

  const lockProgrammaticScroll = useCallback((ms = 360) => {
    programmaticScrollRef.current = true;
    if (jumpTimerRef.current !== null) window.clearTimeout(jumpTimerRef.current);
    jumpTimerRef.current = window.setTimeout(() => {
      programmaticScrollRef.current = false;
      jumpTimerRef.current = null;
    }, ms);
  }, []);

  // Synchronously restore exact anchored page & within-page offset BEFORE browser paint
  // whenever switching tabs or changing layout geometry (Vertical <-> Horizontal rotation,
  // Fit-to-Width, Zoom, Continuous <-> Single view switch, Crop, or Sidebar resize).
  useLayoutEffect(() => {
    if (!doc || !pdfProxy || pageMetrics.length === 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const layoutKey = `${doc.id}|${readerMode}|${fitToWidth ? 1 : 0}|${zoom.toFixed(3)}|${containerWidth}|${activeCropTop.toFixed(3)}|${activeCropBottom.toFixed(3)}|${activeCropLeft.toFixed(3)}|${activeCropRight.toFixed(3)}|${seamlessActive ? 1 : 0}|${pageMetrics.length}`;
    if (prevLayoutKeyRef.current === layoutKey) return;

    prevLayoutKeyRef.current = layoutKey;

    const savedDocAnchor = docAnchorsRef.current.get(doc.id);
    const preferredPage =
      readingAnchorRef.current.docId === doc.id
        ? readingAnchorRef.current.page
        : savedDocAnchor?.page ?? currentPageRef.current;
    const preferredFraction =
      readingAnchorRef.current.docId === doc.id
        ? readingAnchorRef.current.offsetFraction
        : savedDocAnchor?.offsetFraction ?? 0;

    const anchorPage = Math.max(
      1,
      Math.min(pageMetrics.length, preferredPage || currentPageRef.current || 1)
    );
    const anchorFraction = Math.max(0, Math.min(0.95, preferredFraction));

    if (readerMode === 'single') {
      lockProgrammaticScroll(240);
      el.scrollTop = 0;
      if (!needsHorizontalScroll) el.scrollLeft = 0;
      setVisibleRange((prev) =>
        prev.start === anchorPage && prev.end === anchorPage
          ? prev
          : { start: anchorPage, end: anchorPage }
      );
      return;
    }

    const metric =
      pageMetrics[anchorPage - 1]?.page === anchorPage
        ? pageMetrics[anchorPage - 1]
        : pageMetrics.find((m) => m.page === anchorPage);
    if (!metric) return;

    const targetY = Math.max(
      0,
      Math.round(metric.top + anchorFraction * metric.visibleHeight - (anchorFraction === 0 ? 10 : 0))
    );
    const buffer = pageMetrics.length > 80 ? 1 : 2;
    const nextStart = Math.max(1, anchorPage - buffer);
    const nextEnd = Math.min(pageMetrics.length, anchorPage + buffer);

    lockProgrammaticScroll(420);
    el.scrollTop = targetY;
    if (!needsHorizontalScroll) {
      el.scrollLeft = 0;
    }
    currentPageRef.current = anchorPage;
    setVisibleRange((prev) =>
      prev.start === nextStart && prev.end === nextEnd ? prev : { start: nextStart, end: nextEnd }
    );
    const rafId = requestAnimationFrame(() => {
      if (scrollContainerRef.current && Math.abs(scrollContainerRef.current.scrollTop - targetY) > 6) {
        scrollContainerRef.current.scrollTop = targetY;
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [
    doc?.id,
    pdfProxy,
    pageMetrics,
    readerMode,
    fitToWidth,
    zoom,
    containerWidth,
    activeCropTop,
    activeCropBottom,
    activeCropLeft,
    activeCropRight,
    seamlessActive,
    needsHorizontalScroll,
    lockProgrammaticScroll,
  ]);

  const runVisiblePageCalculation = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || !pdfProxy || pageMetrics.length === 0) return;

    if (!needsHorizontalScroll && el.scrollLeft !== 0) {
      el.scrollLeft = 0;
    }

    if (readerMode === 'single') {
      const cp = currentPageRef.current;
      setVisibleRange((prev) => (prev.start === cp && prev.end === cp ? prev : { start: cp, end: cp }));
      return;
    }

    const scrollTop = el.scrollTop;
    const viewBottom = scrollTop + el.clientHeight;
    const viewAnchor = scrollTop + el.clientHeight * 0.32;
    const totalPages = pageMetrics.length;

    // O(log N) binary search for first page overlapping scrollTop (scales smoothly to 5,000+ pages)
    let lo = 0;
    let hi = totalPages - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pageMetrics[mid].bottom < scrollTop) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    let firstVis = pageMetrics[lo].page;
    let lastVis = firstVis;
    for (let i = lo; i < totalPages; i++) {
      const m = pageMetrics[i];
      if (m.top > viewBottom) break;
      if (m.bottom >= scrollTop) {
        lastVis = m.page;
      }
    }

    const buffer = totalPages > 80 ? 1 : 2;
    const bufferedStart = Math.max(1, firstVis - buffer);
    const bufferedEnd = Math.min(totalPages, lastVis + buffer);

    setVisibleRange((prev) =>
      prev.start === bufferedStart && prev.end === bufferedEnd
        ? prev
        : { start: bufferedStart, end: bufferedEnd }
    );

    // During programmatic scroll / layout restore, never let trailing scroll events overwrite
    // the anchored page or currentPage.
    if (programmaticScrollRef.current) return;

    let activePage = currentPageRef.current;
    // Hysteresis: only switch activePage when viewAnchor cleanly enters another page by >= 20px
    const currentMetric =
      pageMetrics[activePage - 1]?.page === activePage
        ? pageMetrics[activePage - 1]
        : pageMetrics.find((m) => m.page === activePage);
    const stillOnCurrent =
      currentMetric &&
      viewAnchor >= currentMetric.top - 20 &&
      viewAnchor <= currentMetric.bottom + 20;

    if (!stillOnCurrent) {
      // Binary search for page containing viewAnchor
      let aLo = 0;
      let aHi = totalPages - 1;
      while (aLo < aHi) {
        const mid = (aLo + aHi) >> 1;
        if (pageMetrics[mid].bottom + (seamlessActive ? 2 : 16) < viewAnchor) {
          aLo = mid + 1;
        } else {
          aHi = mid;
        }
      }
      activePage = pageMetrics[aLo]?.page ?? firstVis;
    }

    const activeMetric =
      pageMetrics[activePage - 1]?.page === activePage
        ? pageMetrics[activePage - 1]
        : pageMetrics.find((m) => m.page === activePage);
    if (activeMetric && doc) {
      const frac = Math.max(
        0,
        Math.min(0.95, (scrollTop - activeMetric.top) / Math.max(1, activeMetric.visibleHeight))
      );
      docAnchorsRef.current.set(doc.id, { page: activePage, offsetFraction: frac });
      readingAnchorRef.current = {
        docId: doc.id,
        page: activePage,
        offsetFraction: frac,
      };
    }

    if (activePage !== currentPageRef.current) {
      currentPageRef.current = activePage;
      onPageChange(activePage);
    }
  }, [doc, pdfProxy, pageMetrics, readerMode, onPageChange, seamlessActive, needsHorizontalScroll]);

  const handleContainerScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      runVisiblePageCalculation();
    });
  }, [runVisiblePageCalculation]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
      if (jumpTimerRef.current !== null) window.clearTimeout(jumpTimerRef.current);
    };
  }, []);

  const scrollToPage = useCallback(
    (targetPage: number, bboxY?: number) => {
      if (doc) {
        const nextFrac =
          bboxY !== undefined ? Math.max(0, Math.min(0.95, bboxY - activeCropTop)) : 0;
        docAnchorsRef.current.set(doc.id, { page: targetPage, offsetFraction: nextFrac });
        readingAnchorRef.current = {
          docId: doc.id,
          page: targetPage,
          offsetFraction: nextFrac,
        };
      }
      currentPageRef.current = targetPage;

      if (readerMode === 'single') {
        setVisibleRange({ start: targetPage, end: targetPage });
        return;
      }
      const el = scrollContainerRef.current;
      const metric =
        pageMetrics[targetPage - 1]?.page === targetPage
          ? pageMetrics[targetPage - 1]
          : pageMetrics.find((m) => m.page === targetPage);
      if (!el || !metric) return;

      const visibleYOffset =
        bboxY !== undefined ? Math.max(0, (bboxY - activeCropTop) * metric.fullHeight) : 0;

      const targetY = Math.round(
        bboxY !== undefined
          ? Math.max(0, metric.top + visibleYOffset - Math.min(140, el.clientHeight * 0.2))
          : Math.max(0, metric.top - 10)
      );

      const buffer = pageMetrics.length > 80 ? 1 : 2;
      lockProgrammaticScroll(380);
      setVisibleRange({
        start: Math.max(1, targetPage - buffer),
        end: Math.min(pageMetrics.length, targetPage + buffer),
      });

      el.scrollTop = targetY;
      if (!needsHorizontalScroll) {
        el.scrollLeft = 0;
      }
    },
    [doc, pageMetrics, readerMode, activeCropTop, needsHorizontalScroll, lockProgrammaticScroll]
  );

  useEffect(() => {
    if (!pageJumpRequest || !doc || pageJumpRequest.docId !== doc.id) return;
    if (!pdfProxy || pageMetrics.length === 0) return;
    if (handledJumpNonceRef.current === pageJumpRequest.nonce) return;

    handledJumpNonceRef.current = pageJumpRequest.nonce;
    scrollToPage(pageJumpRequest.page, pageJumpRequest.bbox?.y);
  }, [pageJumpRequest, doc?.id, pdfProxy, pageMetrics, scrollToPage]);

  // Shared range -> in-app selection state (immediately clears browser selection to prevent native popups/handles)
  const applySelectionFromRange = useCallback(
    (range: Range | null, explicitSurface?: HTMLDivElement | null, fallbackPage?: number) => {
      if (!range) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        setSelectionAiResponse(null);
        setSelectionAiStatus(null);
        return;
      }

      const text = range.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 2) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        return;
      }

      const anchorEl =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as HTMLElement)
          : range.commonAncestorContainer.parentElement;
      const surfaceEl = (explicitSurface ??
        anchorEl?.closest('[data-page-surface]') ??
        anchorEl?.closest('[data-page-number]')) as HTMLElement | null;
      if (!surfaceEl) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        return;
      }

      const pageNum =
        fallbackPage ??
        parseInt(surfaceEl.dataset.pageSurface || surfaceEl.dataset.pageNumber || '1', 10);
      const pageBox = surfaceEl.getBoundingClientRect();
      const clientRects = Array.from(range.getClientRects()).filter(
        (r) => r.width > 1 && r.height > 1
      );
      if (clientRects.length === 0) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        return;
      }

      const rawRects: NormalizedRect[] = clientRects.map((r) => ({
        x: Math.max(0, Math.min(1, (r.left - pageBox.left) / pageBox.width)),
        y: Math.max(0, Math.min(1, (r.top - pageBox.top) / pageBox.height)),
        w: Math.max(0.01, Math.min(1, r.width / pageBox.width)),
        h: Math.max(0.008, Math.min(1, r.height / pageBox.height)),
      }));
      const rects = mergeSameLineHighlightRects(rawRects);

      const unionRect = range.getBoundingClientRect();
      const scrollBox = scrollContainerRef.current?.getBoundingClientRect();
      if (!scrollBox) return;

      // Position the tag & AI pill tightly right next to the selection (clamped inside reader width)
      const pillWidth = 324;
      const rightSpace = scrollBox.right - unionRect.right;
      let pillX: number;
      let pillY: number;
      if (rightSpace >= pillWidth + 16) {
        pillX = unionRect.right - scrollBox.left + 8;
        pillY = Math.max(8, unionRect.top - scrollBox.top - 4);
      } else {
        pillX = Math.max(
          10,
          Math.min(scrollBox.width - pillWidth - 10, unionRect.left - scrollBox.left)
        );
        pillY =
          unionRect.top - scrollBox.top > 84
            ? unionRect.top - scrollBox.top - 74
            : unionRect.bottom - scrollBox.top + 8;
      }

      // Clear native browser selection so OS callouts / Edge mini-menus / iOS handles never interfere
      window.getSelection()?.removeAllRanges();

      setSelectionState({ text, page: pageNum, rects, x: pillX, y: pillY });
      setSelectionNoteOpen(false);
      setSelectionNoteText('');
      setSelectionAiOpen(false);
      setSelectionAiResponse(null);
      setSelectionAiStatus(null);
      setSelectionAiPrompt('');
    },
    []
  );

  const handleRangeSelected = useCallback(
    (
      page: number,
      range: Range | null,
      surfaceEl: HTMLDivElement | null,
      allowDuringWriting = false
    ) => {
      lastCustomSelectionAtRef.current = Date.now();
      if (dragMode !== 'none' || (writingMode && !allowDuringWriting)) return;
      applySelectionFromRange(range, surfaceEl, page);
    },
    [dragMode, writingMode, applySelectionFromRange]
  );

  // Support Ctrl/Cmd+C and Escape while our custom in-app PDF selection is active
  useEffect(() => {
    if (!selectionState) return;
    const handleCopy = (e: ClipboardEvent) => {
      const target = document.activeElement as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const nativeSel = window.getSelection();
      if (nativeSel && !nativeSel.isCollapsed && nativeSel.toString().length > 0) return;
      e.clipboardData?.setData('text/plain', selectionState.text);
      e.preventDefault();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectionState(null);
        setSelectionAiOpen(false);
      }
    };
    document.addEventListener('copy', handleCopy);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('copy', handleCopy);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectionState]);

  // Handle native text selection (keyboard / fallback) -> snapshot into custom selection overlay & clear browser UI
  const handleMouseUpOrKeyUp = useCallback(
    (e?: React.SyntheticEvent) => {
      if (dragMode !== 'none' || writingMode) return;
      if (e?.type === 'mouseup') {
        if (lastPointerTypeRef.current === 'touch') return;
        if (Date.now() - lastCustomSelectionAtRef.current < 220) return;
      }
      const targetEl = e?.target as HTMLElement | null;
      if (
        targetEl?.closest('[data-ui-id="selection-context-pill"]') ||
        targetEl?.closest('[data-ui-id="region-tag-editor"]')
      ) {
        return;
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        applySelectionFromRange(null);
        return;
      }
      applySelectionFromRange(sel.getRangeAt(0));
    },
    [dragMode, writingMode, applySelectionFromRange]
  );

  // Suppress native browser right-click/long-press menus over the PDF text layer
  const handleReaderContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    if (
      targetEl?.closest(
        'input, textarea, [contenteditable="true"], [data-ui-id="selection-context-pill"], [data-ui-id="region-tag-editor"]'
      )
    ) {
      return;
    }
    if (targetEl?.closest('[data-page-surface], .pdf-text-layer')) {
      e.preventDefault();
    }
  }, []);

  // Execute Region Selection, Image Occlusion Capture, or Region OCR
  const handleCompleteDragBox = useCallback(
    async (
      sourceCanvas: HTMLCanvasElement,
      rect: NormalizedRect,
      pageNumber: number,
      mode: DragToolMode
    ) => {
      lastCustomSelectionAtRef.current = Date.now();
      // Crop high-resolution visual snapshot cleanly clamped to canvas pixel bounds
      const sx = Math.max(0, Math.min(sourceCanvas.width - 1, Math.floor(rect.x * sourceCanvas.width)));
      const sy = Math.max(0, Math.min(sourceCanvas.height - 1, Math.floor(rect.y * sourceCanvas.height)));
      const sw = Math.max(
        16,
        Math.min(sourceCanvas.width - sx, Math.ceil(rect.w * sourceCanvas.width))
      );
      const sh = Math.max(
        16,
        Math.min(sourceCanvas.height - sy, Math.ceil(rect.h * sourceCanvas.height))
      );

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = sw;
      cropCanvas.height = sh;
      const ctx = cropCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sw, sh);
        ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      }

      if (mode === 'snip-card' && doc) {
        const imageDataUrl = cropCanvas.toDataURL('image/png');
        cropCanvas.width = 0;
        cropCanvas.height = 0;
        let pageData =
          doc.pages[pageNumber - 1]?.page === pageNumber
            ? doc.pages[pageNumber - 1]
            : doc.pages.find((p) => p.page === pageNumber);
        // Check persisted whole-document `pageTexts` store first, then extract on-demand if still unindexed
        if (!pageData || pageData.paragraphs.length === 0) {
          try {
            const stored = await getPageText(doc.id, pageNumber);
            if (stored && stored.paragraphs.length > 0) {
              pageData = {
                page: stored.page,
                width: stored.width,
                height: stored.height,
                fullText: stored.fullText,
                paragraphs: stored.paragraphs,
              };
            } else if (pdfProxy) {
              pageData = await extractPageTextFromProxy(pdfProxy, pageNumber);
              savePageTextBatch(doc.id, [pageData]).catch(() => {});
            }
          } catch {
            // fallback to visual label
          }
        }
        const overlapping =
          pageData?.paragraphs.filter((para) => rectsOverlap(para.bbox, rect)) ?? [];
        const capturedText = overlapping.map((p) => p.text).join('\n\n').trim();
        const studyLabel = getStudyPageInfo(doc, pageNumber).label;
        const firstWords = capturedText
          ? capturedText.replace(/\s+/g, ' ').split(' ').slice(0, 7).join(' ')
          : `Figure (p. ${studyLabel})`;

        setOccPreviewPeek(false);
        setPendingRegion({
          mode: preferredSnipMode,
          page: pageNumber,
          rect,
          text: capturedText || `Visual capture on p. ${studyLabel}`,
          imageDataUrl,
          imageSide: 'front',
          frontText: '',
          backText: capturedText ? capturedText.slice(0, 280) : '',
          selectedTags: [],
          occlusionRects: [],
          occlusionLabels: [],
          occlusionGroups: [],
          occlusionMode: 'hide-one-guess-one',
          label: firstWords,
        });
        setSelectedOccMaskIdx(null);
        setDragMode('none');
        return;
      }

      // Region OCR mode (skip unused PNG encoding to save CPU & memory)
      setOcrBusy(true);
      setOcrResult(null);
      try {
        const Tesseract = await import('tesseract.js');
        const { data } = await Tesseract.recognize(cropCanvas, 'eng');
        const extracted = data.text.replace(/\s+/g, ' ').trim();
        setOcrResult({
          text: extracted || 'No legible text detected in the cropped region.',
          page: pageNumber,
        });
      } catch (err) {
        setOcrResult({
          text: `OCR failed: ${err instanceof Error ? err.message : String(err)}`,
          page: pageNumber,
        });
      } finally {
        cropCanvas.width = 0;
        cropCanvas.height = 0;
        setOcrBusy(false);
        setDragMode('none');
      }
    },
    [doc, pdfProxy, preferredSnipMode]
  );

  const handleOpenPinOcclusion = useCallback((pin: FocusPinRecord) => {
    if (!pin.imageDataUrl || !pin.bbox) return;
    setOccPreviewPeek(false);
    setSelectedOccMaskIdx(null);
    setPendingRegion({
      mode: 'occlusion',
      page: pin.page,
      rect: pin.bbox,
      text: pin.text,
      imageDataUrl: pin.imageDataUrl,
      imageSide: 'front',
      frontText: pin.label,
      backText: pin.text,
      selectedTags: [...(pin.tags ?? [])],
      occlusionRects: pin.occlusionRects ? [...pin.occlusionRects] : [],
      occlusionLabels: pin.occlusionLabels ? [...pin.occlusionLabels] : [],
      occlusionGroups: normalizeOcclusionGroups(
        pin.occlusionRects?.length ?? 0,
        pin.occlusionGroups
      ),
      occlusionMode: pin.occlusionMode ?? 'hide-one-guess-one',
      label: pin.label,
      sourcePinId: pin.id,
    });
  }, []);

  const handleSavePendingRegion = useCallback(() => {
    if (!pendingRegion) return;

    if (pendingRegion.mode === 'occlusion') {
      if (pendingRegion.occlusionRects.length === 0) return;
      const pinId =
        pendingRegion.sourcePinId ??
        `fp-occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      onAddFocusPin({
        id: pinId,
        kind: 'image-occlusion',
        label: pendingRegion.label.trim() || `Occlusion p.${pendingRegion.page}`,
        text: pendingRegion.backText.trim() || pendingRegion.text,
        page: pendingRegion.page,
        bbox: pendingRegion.rect,
        tags: pendingRegion.selectedTags,
        imageDataUrl: pendingRegion.imageDataUrl,
        occlusionRects: pendingRegion.occlusionRects,
        occlusionMode: pendingRegion.occlusionMode,
        occlusionLabels: pendingRegion.occlusionLabels,
        occlusionGroups: pendingRegion.occlusionGroups,
      });
      if (onCreateOcclusionCard) {
        onCreateOcclusionCard({
          page: pendingRegion.page,
          label: pendingRegion.label.trim() || `Occlusion p.${pendingRegion.page}`,
          text: pendingRegion.backText.trim() || pendingRegion.text,
          bbox: pendingRegion.rect,
          imageDataUrl: pendingRegion.imageDataUrl,
          occlusionRects: pendingRegion.occlusionRects,
          occlusionMode: pendingRegion.occlusionMode,
          occlusionLabels: pendingRegion.occlusionLabels,
          occlusionGroups: pendingRegion.occlusionGroups,
          sourcePinId: pinId,
          tags: pendingRegion.selectedTags,
        });
      }
      setPendingRegion(null);
      setSelectedOccMaskIdx(null);
      return;
    }

    if (pendingRegion.mode === 'excerpt') {
      onCreateExcerpt({
        page: pendingRegion.page,
        label: pendingRegion.label.trim() || `Excerpt p.${pendingRegion.page}`,
        text: pendingRegion.backText.trim() || pendingRegion.text,
        bbox: pendingRegion.rect,
        imageDataUrl: pendingRegion.imageDataUrl,
      });
      setPendingRegion(null);
      return;
    }

    // Image Flashcard mode
    onCreateImageCard({
      page: pendingRegion.page,
      front:
        pendingRegion.frontText.trim() ||
        (pendingRegion.imageSide === 'front'
          ? 'Identify this figure'
          : pendingRegion.label.trim() || 'Recall this diagram'),
      back: pendingRegion.backText.trim() || pendingRegion.label.trim() || pendingRegion.text,
      sourceQuote: pendingRegion.text,
      bbox: pendingRegion.rect,
      imageDataUrl: pendingRegion.imageDataUrl,
      imageSide: pendingRegion.imageSide,
      tags: pendingRegion.selectedTags,
    });
    setPendingRegion(null);
  }, [pendingRegion, onAddFocusPin, onCreateOcclusionCard, onCreateImageCard, onCreateExcerpt]);

  const handleSavePendingAsMarkOnly = useCallback(() => {
    if (!pendingRegion) return;
    onAddFocusPin({
      kind: 'zone',
      label: pendingRegion.label.trim() || `Snip p.${pendingRegion.page}`,
      text: pendingRegion.text,
      page: pendingRegion.page,
      bbox: pendingRegion.rect,
      tags: pendingRegion.selectedTags,
      imageDataUrl: pendingRegion.imageDataUrl,
    });
    setPendingRegion(null);
  }, [pendingRegion, onAddFocusPin]);

  const removeOcclusionMask = (index: number) => {
    setPendingRegion((prev) =>
      prev
        ? {
            ...prev,
            occlusionRects: prev.occlusionRects.filter((_, i) => i !== index),
            occlusionLabels: prev.occlusionLabels.filter((_, i) => i !== index),
            occlusionGroups: prev.occlusionGroups.filter((_, i) => i !== index),
          }
        : prev
    );
    setSelectedOccMaskIdx((prev) => {
      if (prev === null) return null;
      if (prev === index) return null;
      return prev > index ? prev - 1 : prev;
    });
  };

  const undoOcclusionMask = () => {
    setPendingRegion((prev) => {
      if (!prev || prev.occlusionRects.length === 0) return prev;
      const nextLen = prev.occlusionRects.length - 1;
      setSelectedOccMaskIdx((sel) => (sel !== null && sel >= nextLen ? null : sel));
      return {
        ...prev,
        occlusionRects: prev.occlusionRects.slice(0, -1),
        occlusionLabels: prev.occlusionLabels.slice(0, nextLen),
        occlusionGroups: prev.occlusionGroups.slice(0, nextLen),
      };
    });
  };

  // Interactive Manual Occlusion Mask Box drawing on the captured figure
  const handleOccPointerDown = (e: React.PointerEvent) => {
    if (!occImgRef.current) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const box = occImgRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    occDragStartRef.current = { x, y };
    setOccMaskDrag({ x, y, w: 0, h: 0 });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleOccPointerMove = (e: React.PointerEvent) => {
    if (!occDragStartRef.current || !occImgRef.current) return;
    const box = occImgRef.current.getBoundingClientRect();
    const cx = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const cy = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    const sx = occDragStartRef.current.x;
    const sy = occDragStartRef.current.y;
    setOccMaskDrag({
      x: Math.min(sx, cx),
      y: Math.min(sy, cy),
      w: Math.abs(cx - sx),
      h: Math.abs(cy - sy),
    });
  };

  const handleOccPointerUp = () => {
    if (!occDragStartRef.current) return;
    const rect = occMaskDrag;
    occDragStartRef.current = null;
    setOccMaskDrag(null);
    if (rect && rect.w > 0.012 && rect.h > 0.012) {
      setPendingRegion((prev) => {
        if (!prev) return prev;
        const nextIdx = prev.occlusionRects.length;
        setSelectedOccMaskIdx(nextIdx);
        return {
          ...prev,
          occlusionRects: [...prev.occlusionRects, rect],
          occlusionLabels: [...prev.occlusionLabels, ''],
          occlusionGroups: [
            ...normalizeOcclusionGroups(prev.occlusionRects.length, prev.occlusionGroups),
            Math.max(0, ...prev.occlusionGroups) + 1,
          ],
        };
      });
    }
  };

  // Touch gestures: ONLY allow clean edge-swipes for sidebars & single-page turns.
  // In Continuous Scroll mode, NEVER jump pages on diagonal finger scrolls!
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || dragMode !== 'none' || writingMode) return;
    const t = e.touches[0] as React.Touch & { touchType?: string };
    if (t.touchType === 'stylus') return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1 || !doc || writingMode) return;
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.time;

    // Require crisp horizontal intent (almost zero vertical travel) so normal vertical scrolling never triggers jumps
    if (dt > 450 || Math.abs(dx) < 92 || Math.abs(dy) > 36 || Math.abs(dx) < Math.abs(dy) * 2.5) {
      return;
    }

    if (start.x < 28 && dx > 92 && onSwipeEdgeLeft) {
      onSwipeEdgeLeft();
      return;
    }
    if (start.x > window.innerWidth - 28 && dx < -92 && onSwipeEdgeRight) {
      onSwipeEdgeRight();
      return;
    }

    // Only swipe-turn pages in Single Page mode; continuous mode scrolls smoothly without abrupt jumps
    if (readerMode === 'single') {
      if (dx < -92 && currentPage < doc.pageCount) {
        const next = currentPage + 1;
        onPageChange(next);
        scrollToPage(next);
      } else if (dx > 92 && currentPage > 1) {
        const prev = currentPage - 1;
        onPageChange(prev);
        scrollToPage(prev);
      }
    }
  };

  const highlightsByPage = useMemo(() => {
    const map = new Map<number, HighlightRecord[]>();
    for (const h of highlights) {
      const arr = map.get(h.page) ?? [];
      arr.push(h);
      map.set(h.page, arr);
    }
    return map;
  }, [highlights]);

  const zonePinsByPage = useMemo(() => {
    const map = new Map<number, FocusPinRecord[]>();
    for (const p of focusPins) {
      if (!p.bbox) continue;
      if (p.kind !== 'zone' && p.kind !== 'table' && p.kind !== 'image-occlusion') continue;
      const arr = map.get(p.page) ?? [];
      arr.push(p);
      map.set(p.page, arr);
    }
    return map;
  }, [focusPins]);

  const strokesByPage = useMemo(() => {
    const map = new Map<number, InkStrokeRecord[]>();
    for (const s of inkStrokes) {
      const arr = map.get(s.page) ?? [];
      arr.push(s);
      map.set(s.page, arr);
    }
    return map;
  }, [inkStrokes]);

  const currentPageStrokes = strokesByPage.get(currentPage) ?? EMPTY_STROKES;

  const handleUndoCurrentPageInk = () => {
    if (currentPageStrokes.length === 0) return;
    const last = currentPageStrokes[currentPageStrokes.length - 1];
    onDeleteInkStroke(last.id);
  };

  const clearNativeSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelectionState(null);
    setSelectionNoteOpen(false);
    setSelectionNoteText('');
    setSelectionAiOpen(false);
    setSelectionAiResponse(null);
    setSelectionAiStatus(null);
    setSelectionAiPrompt('');
  };

  const runSelectionAiAction = async (
    mode: 'explain' | 'summarize' | 'ask' | 'card',
    question?: string
  ) => {
    if (!selectionState) return;
    setSelectionAiOpen(true);
    setSelectionAiBusy(true);
    setSelectionAiStatus(null);
    try {
      if (mode === 'card') {
        const count = await onSelectionAiMakeCard({
          text: selectionState.text,
          page: selectionState.page,
          rects: selectionState.rects,
        });
        setSelectionAiStatus(
          count > 0 ? `Added ${count} card${count > 1 ? 's' : ''} to Flashcards.` : 'Could not create card.'
        );
        return;
      }
      const res = await onSelectionAiQuery({
        text: selectionState.text,
        page: selectionState.page,
        mode,
        question,
        bbox: selectionState.rects[0],
      });
      setSelectionAiResponse(res);
    } catch (err) {
      setSelectionAiResponse({
        content: `AI Error: ${err instanceof Error ? err.message : String(err)}`,
        engineLabel: 'System',
      });
    } finally {
      setSelectionAiBusy(false);
    }
  };

  const handleCropToolClick = () => {
    if (!pageCrop.enabled) {
      const detected = doc
        ? detectAutoCropMargins(doc)
        : {
            top: pageCrop.top,
            bottom: pageCrop.bottom,
            left: pageCrop.left ?? 0,
            right: pageCrop.right ?? 0,
          };
      onChangePageCrop({
        enabled: true,
        top: detected.top,
        bottom: detected.bottom,
        left: detected.left,
        right: detected.right,
        seamless: true,
      });
      setCropPanelOpen(true);
    } else {
      setCropPanelOpen((v) => !v);
    }
  };

  const activeStrokeColors = inkTool === 'highlighter' ? INK_HIGHLIGHT_COLORS : PEN_COLORS;
  const currentStrokeColor =
    inkTool === 'highlighter' ? writingConfig.highlighterColor : writingConfig.penColor;
  const activePageWidthPx = pageMetrics[0]?.width ?? 760;
  const livePenStrokePx = Math.max(
    1,
    writingConfig.penWidth * 1.4 * (activePageWidthPx / 1000)
  );
  const inlinePenDotPx = Math.max(2.5, Math.min(14, livePenStrokePx));

  return (
    <main
      ref={readerMainRef}
      data-ui-id="pane-center-reader"
      className="flex-1 min-w-[260px] h-full flex flex-col bg-metro-bg relative overflow-hidden overscroll-none"
    >
      {/* Streamlined Icon-Only Reader Toolbar (hidden when all tabs are closed) */}
      {doc && (
      <div
        data-ui-id="reader-toolbar"
        data-toolbar-position={toolbarPosition}
        className={
          toolbarPosition === 'floating'
            ? 'absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)] h-10 px-2 bg-metro-surface/95 backdrop-blur-sm border border-metro-border shadow-md rounded-[2px] flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar'
            : 'h-10 px-2 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar'
        }
      >
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Single Unbroken Study Page Indicator Box (no nav buttons or internal breaks) */}
          <form
            data-ui-id="pdf-page-jump"
            onSubmit={commitPageJump}
            title={
              studyPageInfo.isFrontMatter
                ? `Front matter (${studyPageInfo.label}) — Type 1 to jump to Study Page 1`
                : `Study Page ${studyPageInfo.label} of ${studyPageInfo.totalStudyPages} (PDF sheet ${currentPage}) — Type a page number to jump`
            }
            className="h-7 px-2 inline-flex items-center gap-0.5 border border-metro-border bg-metro-bg rounded-[2px] shrink-0 focus-within:border-metro-accent"
          >
            <input
              type="text"
              inputMode="numeric"
              aria-label="Study page number"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={() => commitPageJump()}
              className={`w-7 h-full text-right text-xs font-mono tabular-nums bg-transparent focus:outline-none ${
                studyPageInfo.isFrontMatter ? 'text-metro-muted font-semibold' : 'text-metro-ink font-medium'
              }`}
            />
            <span className="text-[11px] font-mono tabular-nums text-metro-muted whitespace-nowrap select-none">
              /{studyPageInfo.totalStudyPages || pageCount || 0}
            </span>
          </form>

          {/* Zoom & Fit to Width (Icon-only) */}
          <div className="h-7 flex items-center border border-metro-border bg-metro-bg rounded-[2px] shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeZoom(Math.max(0.6, Math.round((zoom - 0.15) * 100) / 100))
              }
              title={`Zoom Out (${Math.round(zoom * 100)}%)`}
              aria-label="Zoom Out"
              className="h-full w-7 flex items-center justify-center text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeZoom(Math.min(2.2, Math.round((zoom + 0.15) * 100) / 100))
              }
              title={`Zoom In (${Math.round(zoom * 100)}%)`}
              aria-label="Zoom In"
              className="h-full w-7 flex items-center justify-center border-l border-metro-border text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-ui-id="tool-fit-width"
              onClick={onToggleFitToWidth}
              aria-pressed={fitToWidth}
              title={fitToWidth ? 'Fit to Width (Active)' : 'Fit to Width'}
              aria-label="Fit PDF to Reader Width"
              className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                fitToWidth
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <MoveHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Header & Footer Continuous Cropper Tool (Icon-only) */}
          <button
            type="button"
            data-ui-id="tool-crop-margins"
            onClick={handleCropToolClick}
            aria-pressed={pageCrop.enabled}
            title={
              pageCrop.enabled
                ? 'Header & Footer Crop Active — Click to adjust trim margins'
                : 'Crop Header & Footer for Seamless Continuous Flow'
            }
            aria-label="Crop Header and Footer"
            className={`h-7 w-7 flex items-center justify-center border rounded-[2px] shrink-0 cursor-pointer ${
              pageCrop.enabled
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : 'bg-metro-bg text-metro-ink border-metro-border hover:bg-metro-surface-alt'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
          </button>

          {/* Unified Card Snip (Image + Occlusion) & Region OCR Tools */}
          <div className="h-7 flex items-center border border-metro-border bg-metro-bg rounded-[2px] shrink-0">
            <button
              type="button"
              data-ui-id="tool-card-snip"
              onClick={() => {
                setWritingMode(false);
                setPreferredSnipMode(
                  captureMode === 'image-occlusion'
                    ? 'occlusion'
                    : captureMode === 'excerpt'
                    ? 'excerpt'
                    : 'image'
                );
                setDragMode((m) => (m === 'snip-card' ? 'none' : 'snip-card'));
                setSelectionState(null);
              }}
              aria-pressed={dragMode === 'snip-card'}
              title={
                dragMode === 'snip-card'
                  ? 'Cancel snip'
                  : 'Snip figure, diagram, or table'
              }
              aria-label="Snip Region for Flashcard"
              className={`h-full w-7 flex items-center justify-center cursor-pointer ${
                dragMode === 'snip-card'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              data-ui-id="tool-region-ocr"
              onClick={() => {
                setWritingMode(false);
                setDragMode((m) => (m === 'ocr' ? 'none' : 'ocr'));
                setSelectionState(null);
              }}
              aria-pressed={dragMode === 'ocr'}
              title={
                dragMode === 'ocr'
                  ? 'Cancel Region OCR'
                  : 'Region OCR — Drag across scanned PDF text to extract locally'
              }
              aria-label="Region OCR"
              className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                dragMode === 'ocr'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <ScanText className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Inline Expandable/Collapsible Annotation Capsule inside the main toolbar */}
          <div
            data-ui-id="writing-annotation-bar"
            className={`h-7 flex items-center border rounded-[2px] shrink-0 transition-colors duration-200 ${
              writingMode
                ? 'border-metro-accent bg-metro-bg'
                : 'border-metro-border bg-metro-bg'
            }`}
          >
            <button
              type="button"
              data-ui-id="tool-writing-mode"
              onClick={() => {
                const next = !writingMode;
                setDragMode('none');
                setSelectionState(null);
                setWritingMode(next);
                setUserChoseSelect(!next);
                if (next && captureMode !== 'annotate') {
                  onSelectCaptureMode('annotate');
                } else if (!next && captureMode === 'annotate') {
                  onSelectCaptureMode(lastCaptureNonAnnotateRef.current, { activateSnip: false });
                }
              }}
              aria-pressed={writingMode}
              aria-expanded={writingMode}
              title={
                writingMode
                  ? 'Collapse Annotation Tools & Exit Writing Mode'
                  : 'Expand Annotation Tools — Pen, Smart Highlighter, Eraser & Stylus Ink'
              }
              aria-label="Writing and Annotation Mode"
              className={`h-full w-7 flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                writingMode
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              {writingMode ? <X className="w-3.5 h-3.5" /> : <PenTool className="w-3.5 h-3.5" />}
            </button>

            <div
              aria-hidden={!writingMode}
              className={`h-full flex items-center overflow-hidden transition-[max-width,opacity] duration-200 ease-out ${
                writingMode
                  ? 'max-w-[540px] opacity-100'
                  : 'max-w-0 opacity-0 pointer-events-none'
              }`}
            >
              <div className="h-full flex items-center shrink-0">
                {/* Ink Tools (Pen / Smart Highlighter / Eraser) */}
                <button
                  type="button"
                  tabIndex={writingMode ? 0 : -1}
                  onClick={() => setInkTool('pen')}
                  aria-pressed={inkTool === 'pen'}
                  title="Pen"
                  aria-label="Pen Tool"
                  className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                    inkTool === 'pen'
                      ? 'bg-metro-accent-soft text-metro-accent'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  tabIndex={writingMode ? 0 : -1}
                  onClick={() => setInkTool('highlighter')}
                  aria-pressed={inkTool === 'highlighter'}
                  title="Smart Highlighter (auto-adapts to text size)"
                  aria-label="Smart Highlighter Tool"
                  className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                    inkTool === 'highlighter'
                      ? 'bg-metro-accent-soft text-metro-accent'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  tabIndex={writingMode ? 0 : -1}
                  onClick={() => setInkTool('eraser')}
                  aria-pressed={inkTool === 'eraser'}
                  title="Eraser"
                  aria-label="Eraser Tool"
                  className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                    inkTool === 'eraser'
                      ? 'bg-metro-accent-soft text-metro-accent'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>

                {/* Color Dots */}
                {inkTool !== 'eraser' && (
                  <div className="h-full px-1.5 flex items-center gap-1.5 border-l border-metro-border">
                    {activeStrokeColors.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        tabIndex={writingMode ? 0 : -1}
                        onClick={() =>
                          onChangeWritingConfig(
                            inkTool === 'highlighter'
                              ? { ...writingConfig, highlighterColor: sw.hex }
                              : { ...writingConfig, penColor: sw.hex }
                          )
                        }
                        title={sw.label}
                        aria-label={sw.label}
                        style={{ backgroundColor: sw.hex }}
                        className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                          currentStrokeColor === sw.hex
                            ? 'ring-2 ring-offset-1 ring-metro-accent'
                            : 'border border-black/20 opacity-85 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {/* Pen Size Slider with Realtime Visual & Numeric Indicators */}
                {inkTool === 'pen' && (
                  <div
                    data-ui-id="pen-size-slider-control"
                    title={`Pen thickness: ${writingConfig.penWidth.toFixed(1)} pt`}
                    className="h-full px-2 flex items-center gap-1.5 border-l border-metro-border"
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 flex items-center justify-center shrink-0"
                    >
                      <span
                        style={{
                          width: `${inlinePenDotPx}px`,
                          height: `${inlinePenDotPx}px`,
                          backgroundColor: writingConfig.penColor,
                        }}
                        className="rounded-full transition-[width,height] duration-75"
                      />
                    </span>
                    <input
                      type="range"
                      tabIndex={writingMode ? 0 : -1}
                      min={0.6}
                      max={8}
                      step={0.2}
                      value={writingConfig.penWidth}
                      aria-label="Pen size"
                      onPointerDown={() => setIsAdjustingPenSize(true)}
                      onPointerUp={() => setIsAdjustingPenSize(false)}
                      onPointerCancel={() => setIsAdjustingPenSize(false)}
                      onBlur={() => setIsAdjustingPenSize(false)}
                      onKeyDown={() => setIsAdjustingPenSize(true)}
                      onKeyUp={() => setIsAdjustingPenSize(false)}
                      onChange={(e) =>
                        onChangeWritingConfig({
                          ...writingConfig,
                          penWidth: parseFloat(e.target.value),
                        })
                      }
                      className="w-20 sm:w-24 h-1 accent-metro-accent cursor-pointer"
                    />
                    <span
                      data-ui-id="pen-size-readout"
                      className="w-6 text-right text-[10px] font-mono tabular-nums text-metro-muted select-none shrink-0"
                    >
                      {writingConfig.penWidth.toFixed(1)}
                    </span>
                  </div>
                )}

                {/* Undo, Clear & Collapse */}
                <button
                  type="button"
                  tabIndex={writingMode ? 0 : -1}
                  onClick={handleUndoCurrentPageInk}
                  disabled={currentPageStrokes.length === 0}
                  title="Undo last stroke"
                  aria-label="Undo ink stroke"
                  className="h-full w-7 flex items-center justify-center border-l border-metro-border text-metro-ink hover:bg-metro-surface-alt disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  tabIndex={writingMode ? 0 : -1}
                  onClick={() => onClearInkPage(currentPage)}
                  disabled={currentPageStrokes.length === 0}
                  title="Clear annotations on this page"
                  aria-label="Clear ink on page"
                  className="h-full w-7 flex items-center justify-center border-l border-metro-border text-metro-danger hover:bg-metro-surface-alt disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right side: Active drag icon cue + Info Guide button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {dragMode !== 'none' && (
            <span
              title={dragMode === 'ocr' ? 'Drag box for OCR' : 'Drag box to snip'}
              className="h-6 w-6 flex items-center justify-center border border-metro-accent bg-metro-accent-soft text-metro-accent rounded-[2px] shrink-0"
            >
              {dragMode === 'ocr' ? (
                <ScanText className="w-3.5 h-3.5" />
              ) : (
                <Scissors className="w-3.5 h-3.5" />
              )}
            </span>
          )}

          {toolbarPluginsSlot}

          <button
            type="button"
            data-ui-id="btn-tools-info"
            onClick={onOpenToolsInfo}
            title="Tool Guide"
            aria-label="Tool Guide"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      )}

      {/* Realtime True-to-Scale Pen Stroke Preview while sliding */}
      {doc && writingMode && inkTool === 'pen' && isAdjustingPenSize && (
        <div
          data-ui-id="pen-size-live-preview"
          className={`absolute ${
            toolbarPosition === 'floating' ? 'bottom-[56px]' : 'top-[48px]'
          } left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center gap-3 px-3.5 py-2 bg-metro-bg/95 border border-metro-border shadow-md rounded-[2px]`}
        >
          <span className="w-6 h-6 flex items-center justify-center shrink-0">
            <span
              style={{
                width: `${Math.min(22, livePenStrokePx)}px`,
                height: `${Math.min(22, livePenStrokePx)}px`,
                backgroundColor: writingConfig.penColor,
              }}
              className="rounded-full"
            />
          </span>
          <svg
            width="92"
            height="24"
            viewBox="0 0 92 24"
            className="overflow-visible shrink-0"
            aria-hidden="true"
          >
            <path
              d="M 4 16 C 22 4, 38 20, 58 10 C 70 4, 80 14, 88 11"
              fill="none"
              stroke={writingConfig.penColor}
              strokeWidth={livePenStrokePx}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.92}
            />
          </svg>
          <span className="text-xs font-mono font-semibold tabular-nums text-metro-ink min-w-[38px] text-right">
            {writingConfig.penWidth.toFixed(1)} pt
          </span>
        </div>
      )}

      {/* 4-Edge Page Crop Adjuster Bar */}
      {doc && cropPanelOpen && (
        <div
          data-ui-id="crop-adjuster-bar"
          className={
            toolbarPosition === 'floating'
              ? 'absolute bottom-[56px] left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)] px-2.5 py-1.5 bg-metro-surface-alt/95 backdrop-blur-sm border border-metro-border shadow-md rounded-[2px] flex items-center justify-between gap-2 flex-wrap text-[11px]'
              : 'px-2.5 py-1.5 bg-metro-surface-alt border-b border-metro-border flex items-center justify-between gap-2 flex-wrap shrink-0 text-[11px]'
          }
        >
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() =>
                onChangePageCrop({ ...pageCrop, enabled: !pageCrop.enabled })
              }
              title={pageCrop.enabled ? 'Disable crop' : 'Enable crop'}
              aria-label={pageCrop.enabled ? 'Disable crop' : 'Enable crop'}
              aria-pressed={pageCrop.enabled}
              className={`h-6 w-6 flex items-center justify-center border rounded-[2px] cursor-pointer ${
                pageCrop.enabled
                  ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                  : 'bg-metro-bg text-metro-muted border-metro-border'
              }`}
            >
              <Crop className="w-3.5 h-3.5" />
            </button>

            <label className="flex items-center gap-1 text-metro-ink" title="Top margin">
              <ArrowUpToLine className="w-3.5 h-3.5 text-metro-muted shrink-0" />
              <input
                type="range"
                aria-label="Top crop margin"
                min={0}
                max={25}
                step={1}
                value={Math.round((pageCrop.top ?? 0) * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    top: Number(e.target.value) / 100,
                  })
                }
                className="w-16 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-6 text-right text-[10px]">
                {Math.round((pageCrop.top ?? 0) * 100)}
              </span>
            </label>

            <label className="flex items-center gap-1 text-metro-ink" title="Bottom margin">
              <ArrowDownToLine className="w-3.5 h-3.5 text-metro-muted shrink-0" />
              <input
                type="range"
                aria-label="Bottom crop margin"
                min={0}
                max={25}
                step={1}
                value={Math.round((pageCrop.bottom ?? 0) * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    bottom: Number(e.target.value) / 100,
                  })
                }
                className="w-16 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-6 text-right text-[10px]">
                {Math.round((pageCrop.bottom ?? 0) * 100)}
              </span>
            </label>

            <label className="flex items-center gap-1 text-metro-ink" title="Left margin">
              <ArrowLeftToLine className="w-3.5 h-3.5 text-metro-muted shrink-0" />
              <input
                type="range"
                aria-label="Left crop margin"
                min={0}
                max={25}
                step={1}
                value={Math.round((pageCrop.left ?? 0) * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    left: Number(e.target.value) / 100,
                  })
                }
                className="w-16 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-6 text-right text-[10px]">
                {Math.round((pageCrop.left ?? 0) * 100)}
              </span>
            </label>

            <label className="flex items-center gap-1 text-metro-ink" title="Right margin">
              <ArrowRightToLine className="w-3.5 h-3.5 text-metro-muted shrink-0" />
              <input
                type="range"
                aria-label="Right crop margin"
                min={0}
                max={25}
                step={1}
                value={Math.round((pageCrop.right ?? 0) * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    right: Number(e.target.value) / 100,
                  })
                }
                className="w-16 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-6 text-right text-[10px]">
                {Math.round((pageCrop.right ?? 0) * 100)}
              </span>
            </label>

            <button
              type="button"
              onClick={() =>
                onChangePageCrop({
                  ...pageCrop,
                  enabled: true,
                  seamless: !pageCrop.seamless,
                })
              }
              title="Seamless flow"
              aria-label="Toggle seamless flow"
              aria-pressed={pageCrop.seamless}
              className={`h-6 w-6 flex items-center justify-center border rounded-[2px] cursor-pointer ${
                pageCrop.seamless
                  ? 'bg-metro-accent-soft text-metro-accent border-metro-accent'
                  : 'bg-metro-bg text-metro-muted border-metro-border'
              }`}
            >
              <Rows2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {doc && (
              <button
                type="button"
                onClick={() => {
                  const auto = detectAutoCropMargins(doc);
                  onChangePageCrop({
                    enabled: true,
                    top: auto.top,
                    bottom: auto.bottom,
                    left: auto.left,
                    right: auto.right,
                    seamless: true,
                  });
                }}
                title="Auto-detect top, bottom, left, and right margins from PDF layout"
                aria-label="Auto-detect crop margins"
                className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface rounded-[2px] cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onChangePageCrop({
                  enabled: false,
                  top: 0.08,
                  bottom: 0.08,
                  left: 0,
                  right: 0,
                  seamless: true,
                })
              }
              title="Reset and disable Page Crop"
              aria-label="Reset crop"
              className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface rounded-[2px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCropPanelOpen(false)}
              title="Close adjuster bar (keeps current crop active)"
              aria-label="Close crop adjuster bar"
              className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Unified Snip Card Studio Modal (Image Flashcard + Image Occlusion + Attach to Draft) */}
      {pendingRegion && (
        <div
          data-ui-id="snip-card-modal"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPendingRegion(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Snip Flashcard Studio"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] bg-metro-bg border border-metro-ink rounded-[2px] flex flex-col overflow-hidden"
          >
            {/* Header with Icon-First Mode Switch */}
            <div className="h-10 px-3 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-center border border-metro-border bg-metro-bg rounded-[2px] shrink-0">
                  <button
                    type="button"
                    title="Image card"
                    aria-label="Image card"
                    aria-pressed={pendingRegion.mode === 'image'}
                    onClick={() =>
                      setPendingRegion((prev) => (prev ? { ...prev, mode: 'image' } : prev))
                    }
                    className={`h-7 w-8 flex items-center justify-center cursor-pointer ${
                      pendingRegion.mode === 'image'
                        ? 'bg-metro-accent text-metro-accent-ink'
                        : 'text-metro-muted hover:text-metro-ink'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Occlusion"
                    aria-label="Occlusion cards"
                    aria-pressed={pendingRegion.mode === 'occlusion'}
                    onClick={() =>
                      setPendingRegion((prev) => (prev ? { ...prev, mode: 'occlusion' } : prev))
                    }
                    className={`h-7 w-8 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                      pendingRegion.mode === 'occlusion'
                        ? 'bg-metro-accent text-metro-accent-ink'
                        : 'text-metro-muted hover:text-metro-ink'
                    }`}
                  >
                    <ScanEye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Excerpt"
                    aria-label="Excerpt"
                    aria-pressed={pendingRegion.mode === 'excerpt'}
                    onClick={() =>
                      setPendingRegion((prev) => (prev ? { ...prev, mode: 'excerpt' } : prev))
                    }
                    className={`h-7 w-8 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                      pendingRegion.mode === 'excerpt'
                        ? 'bg-metro-accent text-metro-accent-ink'
                        : 'text-metro-muted hover:text-metro-ink'
                    }`}
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-metro-muted truncate">
                  {getStudyPageInfo(doc, pendingRegion.page).label}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {pendingRegion.mode === 'occlusion' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setOccPreviewPeek((v) => !v)}
                      title={occPreviewPeek ? 'Solid masks' : 'Peek underneath'}
                      aria-label={occPreviewPeek ? 'Hide peek' : 'Peek underneath masks'}
                      className={`h-7 w-7 border rounded-[2px] flex items-center justify-center cursor-pointer ${
                        occPreviewPeek
                          ? 'bg-metro-accent-soft text-metro-accent border-metro-accent'
                          : 'bg-metro-bg text-metro-ink border-metro-border hover:bg-metro-surface-alt'
                      }`}
                    >
                      {occPreviewPeek ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={undoOcclusionMask}
                      disabled={pendingRegion.occlusionRects.length === 0}
                      title="Undo last mask"
                      aria-label="Undo last mask"
                      className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt disabled:opacity-35 rounded-[2px] cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingRegion((prev) =>
                          prev
                            ? {
                                ...prev,
                                occlusionRects: [],
                                occlusionLabels: [],
                                occlusionGroups: [],
                              }
                            : prev
                        )
                      }
                      disabled={pendingRegion.occlusionRects.length === 0}
                      title="Clear all masks"
                      aria-label="Clear all masks"
                      className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-danger hover:bg-metro-surface-alt disabled:opacity-35 rounded-[2px] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setPendingRegion(null)}
                  aria-label="Close Snip Studio"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Minimal Context Bar (only when needed) */}
            {(pendingRegion.mode === 'occlusion' || pendingRegion.mode === 'image') && (
              <div className="px-3 py-1.5 bg-metro-surface-alt border-b border-metro-border flex items-center justify-between gap-2 text-[11px] shrink-0">
                {pendingRegion.mode === 'occlusion' ? (
                  <>
                    <div className="flex items-center border border-metro-border bg-metro-bg rounded-[2px] overflow-hidden shrink-0">
                      {OCCLUSION_MODE_OPTIONS.map((opt) => {
                        const active = pendingRegion.occlusionMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setPendingRegion((prev) =>
                                prev ? { ...prev, occlusionMode: opt.id } : prev
                              )
                            }
                            title={opt.hint}
                            className={`h-6 px-2 text-[10.5px] font-medium cursor-pointer border-r border-metro-border last:border-r-0 ${
                              active
                                ? 'bg-metro-accent text-metro-accent-ink font-semibold'
                                : 'text-metro-muted hover:text-metro-ink hover:bg-metro-surface'
                            }`}
                          >
                            {opt.short}
                          </button>
                        );
                      })}
                    </div>
                    <span
                      className="font-mono tabular-nums font-semibold text-metro-accent whitespace-nowrap"
                      title={
                        pendingRegion.occlusionMode === 'all-at-once'
                          ? `${pendingRegion.occlusionRects.length} mask(s) → 1 card`
                          : `${pendingRegion.occlusionRects.length} mask(s) → ${getOcclusionBuckets(pendingRegion.occlusionRects.length, pendingRegion.occlusionGroups).length} card(s)`
                      }
                    >
                      {pendingRegion.occlusionRects.length}
                      {pendingRegion.occlusionRects.length > 0
                        ? ` → ${
                            pendingRegion.occlusionMode === 'all-at-once'
                              ? 1
                              : getOcclusionBuckets(
                                  pendingRegion.occlusionRects.length,
                                  pendingRegion.occlusionGroups
                                ).length
                          }`
                        : ''}
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingRegion((prev) =>
                        prev
                          ? { ...prev, imageSide: prev.imageSide === 'front' ? 'back' : 'front' }
                          : prev
                      )
                    }
                    title={`Image on ${pendingRegion.imageSide === 'front' ? 'Front' : 'Back'}`}
                    className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface text-[11px] font-mono font-semibold rounded-[2px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ml-auto"
                  >
                    <FlipHorizontal2 className="w-3 h-3 text-metro-accent" />
                    <span>{pendingRegion.imageSide === 'front' ? 'F' : 'B'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Captured Image Surface (Interactive Masking in Occlusion Mode, Clean Preview in Image Mode) */}
            <div className="flex-1 overflow-auto p-4 bg-metro-surface-alt flex items-center justify-center min-h-[180px]">
              <div
                ref={occImgRef}
                onPointerDown={pendingRegion.mode === 'occlusion' ? handleOccPointerDown : undefined}
                onPointerMove={pendingRegion.mode === 'occlusion' ? handleOccPointerMove : undefined}
                onPointerUp={pendingRegion.mode === 'occlusion' ? handleOccPointerUp : undefined}
                onPointerCancel={pendingRegion.mode === 'occlusion' ? handleOccPointerUp : undefined}
                className={`relative inline-block border border-metro-ink bg-white select-none leading-none ${
                  pendingRegion.mode === 'occlusion' ? 'cursor-crosshair touch-none' : ''
                }`}
              >
                <img
                  src={pendingRegion.imageDataUrl}
                  alt="Captured PDF region for flashcard"
                  draggable={false}
                  className="block max-w-full max-h-[42dvh] w-auto h-auto pointer-events-none"
                />

                {pendingRegion.mode === 'occlusion' &&
                  pendingRegion.occlusionRects.map((mask, idx) => {
                    const isSelected = selectedOccMaskIdx === idx;
                    return (
                      <div
                        key={idx}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOccMaskIdx(idx);
                        }}
                        style={{
                          left: `${mask.x * 100}%`,
                          top: `${mask.y * 100}%`,
                          width: `${mask.w * 100}%`,
                          height: `${mask.h * 100}%`,
                        }}
                        className={`absolute border flex items-center justify-center text-[10px] font-mono font-bold ${
                          occPreviewPeek
                            ? isSelected
                              ? 'bg-amber-500/25 border-amber-500 text-amber-700'
                              : 'bg-metro-accent/20 border-metro-accent text-metro-accent'
                            : isSelected
                            ? 'bg-amber-500 border-white text-white ring-1 ring-amber-600'
                            : pendingRegion.occlusionMode === 'hide-all-guess-one'
                            ? 'bg-slate-700 border-white text-white'
                            : 'bg-metro-accent border-white text-white'
                        }`}
                      >
                        <span>
                          #{idx + 1}
                          {pendingRegion.occlusionMode !== 'all-at-once' &&
                          pendingRegion.occlusionRects.length > 1 &&
                          getOcclusionBuckets(
                            pendingRegion.occlusionRects.length,
                            pendingRegion.occlusionGroups
                          ).length < pendingRegion.occlusionRects.length
                            ? `·G${normalizeOcclusionGroups(pendingRegion.occlusionRects.length, pendingRegion.occlusionGroups)[idx]}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeOcclusionMask(idx);
                          }}
                          title={`Remove mask #${idx + 1}`}
                          aria-label={`Remove mask ${idx + 1}`}
                          className="absolute -top-2 -right-2 w-4 h-4 bg-metro-ink text-metro-bg border border-white rounded-[1px] flex items-center justify-center cursor-pointer hover:bg-metro-danger"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    );
                  })}

                {pendingRegion.mode === 'occlusion' && occMaskDrag && (
                  <div
                    style={{
                      left: `${occMaskDrag.x * 100}%`,
                      top: `${occMaskDrag.y * 100}%`,
                      width: `${occMaskDrag.w * 100}%`,
                      height: `${occMaskDrag.h * 100}%`,
                    }}
                    className="absolute bg-metro-accent/45 border-2 border-dashed border-metro-accent pointer-events-none"
                  />
                )}
              </div>
            </div>

            {/* Footer Inputs & Actions */}
            <div className="p-3 bg-metro-surface border-t border-metro-border space-y-2.5 shrink-0">
              {pendingRegion.mode === 'image' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="Front prompt"
                    value={pendingRegion.frontText}
                    onChange={(e) =>
                      setPendingRegion((prev) =>
                        prev ? { ...prev, frontText: e.target.value } : prev
                      )
                    }
                    placeholder="Front"
                    className="w-full h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  <input
                    type="text"
                    aria-label="Back answer"
                    value={pendingRegion.backText}
                    onChange={(e) =>
                      setPendingRegion((prev) =>
                        prev ? { ...prev, backText: e.target.value } : prev
                      )
                    }
                    placeholder="Back"
                    className="w-full h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                </div>
              ) : pendingRegion.mode === 'excerpt' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pendingRegion.label}
                    onChange={(e) =>
                      setPendingRegion((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                    }
                    placeholder="Excerpt title (e.g. Fig. 4.2 Signaling Pathway)"
                    className="h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  <input
                    type="text"
                    value={pendingRegion.backText}
                    onChange={(e) =>
                      setPendingRegion((prev) =>
                        prev ? { ...prev, backText: e.target.value } : prev
                      )
                    }
                    placeholder="Optional note or extracted caption..."
                    className="h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pendingRegion.label}
                    onChange={(e) =>
                      setPendingRegion((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                    }
                    placeholder="Card title (e.g. Brachial Plexus Branches)"
                    className="h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  <input
                    type="text"
                    value={pendingRegion.backText}
                    onChange={(e) =>
                      setPendingRegion((prev) =>
                        prev ? { ...prev, backText: e.target.value } : prev
                      )
                    }
                    placeholder="Optional back notes / answer key..."
                    className="h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  {pendingRegion.occlusionRects.length > 0 && (
                    <div className="sm:col-span-2 flex items-center gap-1.5 flex-wrap pt-0.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        {pendingRegion.occlusionRects.map((_, idx) => {
                          const hasLabel = Boolean(pendingRegion.occlusionLabels[idx]?.trim());
                          const isSelected = selectedOccMaskIdx === idx;
                          const normGroups = normalizeOcclusionGroups(
                            pendingRegion.occlusionRects.length,
                            pendingRegion.occlusionGroups
                          );
                          const gVal = normGroups[idx];
                          const showGroup =
                            pendingRegion.occlusionMode !== 'all-at-once' &&
                            pendingRegion.occlusionRects.length > 1;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedOccMaskIdx(idx)}
                              className={`h-6 px-2 text-[10.5px] font-mono border rounded-[2px] cursor-pointer flex items-center gap-1 ${
                                isSelected
                                  ? 'bg-amber-500 text-white border-amber-600 font-bold'
                                  : hasLabel
                                  ? 'bg-metro-accent-soft text-metro-accent border-metro-accent/50 font-medium'
                                  : 'bg-metro-bg text-metro-muted border-metro-border hover:text-metro-ink'
                              }`}
                            >
                              <span>#{idx + 1}</span>
                              {showGroup && (
                                <span
                                  className={`text-[9px] px-1 rounded-[1px] ${
                                    isSelected
                                      ? 'bg-white/25 text-white'
                                      : 'bg-metro-surface-alt text-metro-muted'
                                  }`}
                                >
                                  G{gVal}
                                </span>
                              )}
                              {hasLabel ? ` ${pendingRegion.occlusionLabels[idx].slice(0, 12)}` : ''}
                            </button>
                          );
                        })}
                      </div>
                      {selectedOccMaskIdx !== null &&
                        selectedOccMaskIdx < pendingRegion.occlusionRects.length && (
                          <div className="flex items-center gap-1 flex-1 min-w-[180px]">
                            {pendingRegion.occlusionMode !== 'all-at-once' &&
                              pendingRegion.occlusionRects.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPendingRegion((prev) => {
                                      if (!prev) return prev;
                                      const count = prev.occlusionRects.length;
                                      const nextGroups = normalizeOcclusionGroups(
                                        count,
                                        prev.occlusionGroups
                                      );
                                      const current = nextGroups[selectedOccMaskIdx];
                                      const nextVal = current >= count ? 1 : current + 1;
                                      nextGroups[selectedOccMaskIdx] = nextVal;
                                      return { ...prev, occlusionGroups: nextGroups };
                                    });
                                  }}
                                  title="Assign group — masks with the same G# share one card"
                                  aria-label={`Change group for mask ${selectedOccMaskIdx + 1}`}
                                  className="h-6 px-2 text-[10.5px] font-mono font-bold border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                  G
                                  {
                                    normalizeOcclusionGroups(
                                      pendingRegion.occlusionRects.length,
                                      pendingRegion.occlusionGroups
                                    )[selectedOccMaskIdx]
                                  }
                                </button>
                              )}
                            <input
                              type="text"
                              value={pendingRegion.occlusionLabels[selectedOccMaskIdx] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPendingRegion((prev) => {
                                  if (!prev) return prev;
                                  const nextLabels = prev.occlusionRects.map(
                                    (_, i) => prev.occlusionLabels[i] ?? ''
                                  );
                                  nextLabels[selectedOccMaskIdx] = val;
                                  return { ...prev, occlusionLabels: nextLabels };
                                });
                              }}
                              placeholder={`Optional answer/note for mask #${selectedOccMaskIdx + 1}...`}
                              className="flex-1 min-w-[140px] h-6 px-2 text-[11px] bg-metro-bg border border-amber-500/70 text-metro-ink rounded-[2px] focus:outline-none focus:border-amber-500"
                            />
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}

              <TagEditor
                tags={pendingRegion.selectedTags}
                availableTags={availableTags}
                onToggleTag={(tag) =>
                  setPendingRegion((prev) =>
                    prev
                      ? { ...prev, selectedTags: toggleCustomTag(prev.selectedTags, tag) }
                      : prev
                  )
                }
                compact
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {pendingRegion.mode === 'image' && (
                    <>
                      <button
                        type="button"
                        title="Send to draft front"
                        aria-label="Send to draft front"
                        onClick={() => {
                          onAttachSnipToDraft({
                            side: 'front',
                            page: pendingRegion.page,
                            bbox: pendingRegion.rect,
                            imageDataUrl: pendingRegion.imageDataUrl,
                            text: pendingRegion.text,
                          });
                          setPendingRegion(null);
                        }}
                        className="h-7 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer flex items-center gap-1 text-[11px] font-mono font-semibold"
                      >
                        <PanelTop className="w-3.5 h-3.5" />
                        <span>F</span>
                      </button>
                      <button
                        type="button"
                        title="Send to draft back"
                        aria-label="Send to draft back"
                        onClick={() => {
                          onAttachSnipToDraft({
                            side: 'back',
                            page: pendingRegion.page,
                            bbox: pendingRegion.rect,
                            imageDataUrl: pendingRegion.imageDataUrl,
                            text: pendingRegion.text,
                          });
                          setPendingRegion(null);
                        }}
                        className="h-7 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer flex items-center gap-1 text-[11px] font-mono font-semibold"
                      >
                        <PanelBottom className="w-3.5 h-3.5" />
                        <span>B</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleSavePendingAsMarkOnly}
                    title="Save as Mark"
                    aria-label="Save as Mark"
                    className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingRegion(null)}
                    title="Cancel"
                    aria-label="Cancel"
                    className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      pendingRegion.mode === 'occlusion' && pendingRegion.occlusionRects.length === 0
                    }
                    onClick={handleSavePendingRegion}
                    title="Save"
                    aria-label="Save"
                    className="h-7 px-3 text-xs font-semibold bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {pendingRegion.mode === 'occlusion' && pendingRegion.occlusionRects.length > 0 && (
                      <span className="font-mono tabular-nums text-[11px]">
                        {pendingRegion.occlusionRects.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact OCR Extraction Banner */}
      {(ocrBusy || ocrResult) && (
        <div className="px-3 py-1.5 bg-metro-surface border-b border-metro-border flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-mono text-metro-ink">
              {ocrBusy ? (
                <Loader2 className="w-3.5 h-3.5 text-metro-accent animate-spin" />
              ) : (
                <>
                  <ScanText className="w-3.5 h-3.5 text-metro-accent" />
                  <span className="tabular-nums text-[11px] text-metro-muted">
                    {ocrResult ? getStudyPageInfo(doc, ocrResult.page).label : ''}
                  </span>
                </>
              )}
            </div>
            {!ocrBusy && ocrResult && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Copy"
                  aria-label="Copy OCR text"
                  onClick={() => {
                    navigator.clipboard?.writeText(ocrResult.text);
                    setOcrCopied(true);
                    setTimeout(() => setOcrCopied(false), 1500);
                  }}
                  className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                >
                  {ocrCopied ? <Check className="w-3 h-3 text-metro-success" /> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  title="Set Front"
                  aria-label="Set as Flashcard Front"
                  onClick={() => {
                    onCaptureTextToFront(ocrResult.text, ocrResult.page, []);
                    setOcrResult(null);
                  }}
                  className="h-6 w-6 flex items-center justify-center text-[10px] font-mono font-bold border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                >
                  F
                </button>
                <button
                  type="button"
                  title="Set Back"
                  aria-label="Set as Flashcard Back"
                  onClick={() => {
                    onCaptureTextToBack(ocrResult.text, ocrResult.page, []);
                    setOcrResult(null);
                  }}
                  className="h-6 w-6 flex items-center justify-center text-[10px] font-mono font-bold border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                >
                  B
                </button>
                <button
                  type="button"
                  title="Make Cloze"
                  aria-label="Make Cloze card"
                  onClick={() => {
                    onQuickClozeFromSelection(ocrResult.text, ocrResult.page, []);
                    setOcrResult(null);
                  }}
                  className="h-6 w-6 flex items-center justify-center border border-metro-accent bg-metro-accent-soft text-metro-accent rounded-[2px] cursor-pointer"
                >
                  <TextCursorInput className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="Save Excerpt"
                  aria-label="Save as Excerpt"
                  onClick={() => {
                    onCreateExcerpt({ page: ocrResult.page, text: ocrResult.text });
                    setOcrResult(null);
                  }}
                  className="h-6 w-6 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-accent hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                >
                  <Quote className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setOcrResult(null)}
                  title="Close"
                  aria-label="Close OCR result"
                  className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {ocrResult && (
            <p className="text-xs text-metro-ink bg-metro-bg border border-metro-border p-2 max-h-20 overflow-y-auto select-text font-serif">
              {ocrResult.text}
            </p>
          )}
        </div>
      )}

      {/* Main Virtualized Scroll Surface (locked vertically when page fits width to prevent sideways drift) */}
      <div
        ref={scrollContainerRef}
        data-ui-id="pdf-render-surface"
        onScroll={handleContainerScroll}
        onMouseUp={handleMouseUpOrKeyUp}
        onKeyUp={handleMouseUpOrKeyUp}
        onContextMenu={handleReaderContextMenu}
        onTouchStartCapture={handleReaderTouchStartCapture}
        onTouchEndCapture={handleReaderTouchEndCapture}
        onTouchCancelCapture={handleReaderTouchEndCapture}
        onPointerDownCapture={handleReaderPointerDownCapture}
        onPointerUpCapture={handleReaderPointerUpCapture}
        onPointerCancelCapture={handleReaderPointerUpCapture}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          touchAction: needsHorizontalScroll ? 'pan-x pan-y pinch-zoom' : 'pan-y pinch-zoom',
          overscrollBehaviorX: 'none',
          overscrollBehaviorY: 'contain',
          scrollbarGutter: 'stable',
        }}
        className={`flex-1 relative bg-metro-surface-alt ${
          needsHorizontalScroll ? 'overflow-auto' : 'overflow-y-scroll overflow-x-hidden'
        }`}
      >
        {/* Selection Context Pill with Integrated AI & Inline Study Tags Right Next to Selection */}
        {selectionState && (
          <div
            data-ui-id="selection-context-pill"
            style={{
              left: `${Math.max(
                8,
                Math.min(
                  Math.max(8, (scrollContainerRef.current?.clientWidth ?? 700) - (selectionAiOpen ? 336 : 276)),
                  selectionState.x
                )
              )}px`,
              top: `${selectionState.y + (scrollContainerRef.current?.scrollTop ?? 0)}px`,
            }}
            onMouseDown={(e) => {
              const tag = (e.target as HTMLElement).tagName;
              if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
                e.preventDefault();
              }
            }}
            className={`absolute z-40 bg-metro-bg border border-metro-ink flex flex-col rounded-[2px] shadow-md ${
              selectionAiOpen ? 'w-[324px]' : ''
            }`}
          >
            {/* Compact Icon-First Selection Instrument Bar */}
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div
                  data-ui-id="ctx-highlight-colors"
                  className="flex items-center gap-1 px-1.5 h-7 border-r border-metro-border"
                >
                  {HIGHLIGHT_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      aria-label={sw.label}
                      onClick={() => {
                        onCreateHighlight({
                          page: selectionState.page,
                          text: selectionState.text,
                          color: sw.color,
                          rects: selectionState.rects,
                          tags: [],
                        });
                        clearNativeSelection();
                      }}
                      style={{ backgroundColor: sw.hex }}
                      className="w-3.5 h-3.5 border border-black/30 rounded-full cursor-pointer hover:scale-110"
                    />
                  ))}
                </div>

                <button
                  type="button"
                  data-ui-id="ctx-card-front"
                  title={activeDraftHint?.hasBack ? 'Front + Save' : 'Front'}
                  aria-label="Set as Flashcard Front"
                  onClick={() => {
                    onCaptureTextToFront(
                      selectionState.text,
                      selectionState.page,
                      selectionState.rects
                    );
                    clearNativeSelection();
                  }}
                  className={`h-7 w-7 text-[11px] font-mono font-bold border-r border-metro-border flex items-center justify-center cursor-pointer ${
                    activeDraftHint?.hasBack
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  F
                </button>

                <button
                  type="button"
                  data-ui-id="ctx-card-back"
                  title={activeDraftHint?.hasFront ? 'Back + Save' : 'Back'}
                  aria-label="Set as Flashcard Back"
                  onClick={() => {
                    onCaptureTextToBack(
                      selectionState.text,
                      selectionState.page,
                      selectionState.rects
                    );
                    clearNativeSelection();
                  }}
                  className={`h-7 w-7 text-[11px] font-mono font-bold border-r border-metro-border flex items-center justify-center cursor-pointer ${
                    activeDraftHint?.hasFront
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  B
                </button>

                <button
                  type="button"
                  data-ui-id="ctx-card-cloze"
                  title="Cloze"
                  aria-label="Create Cloze flashcard"
                  onClick={() => {
                    onQuickClozeFromSelection(
                      selectionState.text,
                      selectionState.page,
                      selectionState.rects
                    );
                    clearNativeSelection();
                  }}
                  className={`h-7 w-7 border-r border-metro-border flex items-center justify-center cursor-pointer ${
                    captureMode === 'cloze'
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'text-metro-accent hover:bg-metro-accent-soft'
                  }`}
                >
                  <TextCursorInput className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  data-ui-id="ctx-excerpt"
                  title="Excerpt"
                  aria-label="Save as Excerpt"
                  onClick={() => {
                    onCreateExcerpt({
                      page: selectionState.page,
                      text: selectionState.text,
                      bbox: selectionState.rects[0],
                    });
                    clearNativeSelection();
                  }}
                  className={`h-7 w-7 border-r border-metro-border flex items-center justify-center cursor-pointer ${
                    captureMode === 'excerpt'
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <Quote className="w-3 h-3 shrink-0" />
                </button>

                <button
                  type="button"
                  data-ui-id="ctx-note"
                  title="Note"
                  aria-label="Add note"
                  aria-expanded={selectionNoteOpen}
                  onClick={() => {
                    setSelectionNoteOpen((v) => !v);
                    setSelectionAiOpen(false);
                  }}
                  className={`h-7 w-7 flex items-center justify-center border-r border-metro-border cursor-pointer ${
                    selectionNoteOpen
                      ? 'bg-metro-accent text-metro-accent-ink'
                      : 'text-metro-ink hover:bg-metro-surface-alt'
                  }`}
                >
                  <MessageSquare className="w-3 h-3" />
                </button>

                {aiEnabled && (
                  <button
                    type="button"
                    data-ui-id="ctx-explain"
                    title="AI"
                    aria-label="Open AI for Selection"
                    aria-expanded={selectionAiOpen}
                    onClick={() => {
                      setSelectionAiOpen((v) => !v);
                      setSelectionNoteOpen(false);
                    }}
                    className={`h-7 w-7 flex items-center justify-center border-r border-metro-border cursor-pointer ${
                      selectionAiOpen
                        ? 'bg-metro-accent text-metro-accent-ink'
                        : 'text-metro-accent hover:bg-metro-surface-alt'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={clearNativeSelection}
                title="Close"
                aria-label="Close selection toolbar"
                className="h-7 w-7 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Minimal Inline Note Input for Selected Text */}
            {selectionNoteOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = selectionNoteText.trim();
                  if (!trimmed) return;
                  onCreateHighlight({
                    page: selectionState.page,
                    text: selectionState.text,
                    color: 'yellow',
                    rects: selectionState.rects,
                    note: trimmed,
                    tags: [],
                  });
                  clearNativeSelection();
                }}
                className="p-1.5 border-t border-metro-border bg-metro-bg flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={selectionNoteText}
                  onChange={(e) => setSelectionNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setSelectionNoteOpen(false);
                    }
                  }}
                  placeholder="Note..."
                  aria-label="Note text"
                  className="flex-1 min-w-[160px] h-7 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
                <button
                  type="submit"
                  disabled={!selectionNoteText.trim()}
                  title="Save note"
                  aria-label="Save note"
                  className="h-7 w-7 bg-metro-accent text-metro-accent-ink rounded-[2px] cursor-pointer disabled:opacity-40 flex items-center justify-center shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            {/* Integrated Inline AI Panel directly inside Selection Tool */}
            {aiEnabled && selectionAiOpen && (
              <div
                data-ui-id="selection-ai-panel"
                className="p-2 border-t border-metro-border bg-metro-bg space-y-2"
              >
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    title="Explain"
                    aria-label="Explain selection"
                    onClick={() => runSelectionAiAction('explain')}
                    className="h-7 flex items-center justify-center border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    title="Summarize"
                    aria-label="Summarize selection"
                    onClick={() => runSelectionAiAction('summarize')}
                    className="h-7 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    title="AI Card"
                    aria-label="Create AI card"
                    onClick={() => runSelectionAiAction('card')}
                    className="h-7 flex items-center justify-center border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    <Layers className="w-3.5 h-3.5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!selectionAiPrompt.trim() || selectionAiBusy) return;
                    const q = selectionAiPrompt.trim();
                    setSelectionAiPrompt('');
                    runSelectionAiAction('ask', q);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    data-ui-id="ctx-ask-ai"
                    value={selectionAiPrompt}
                    onChange={(e) => setSelectionAiPrompt(e.target.value)}
                    placeholder="Ask..."
                    aria-label="Ask AI about selection"
                    className="flex-1 min-w-0 h-7 px-2 text-xs bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                  />
                  <button
                    type="submit"
                    disabled={selectionAiBusy || !selectionAiPrompt.trim()}
                    aria-label="Send question to AI"
                    className="h-7 w-7 flex items-center justify-center border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    {selectionAiBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                  </button>
                </form>

                {selectionAiBusy && !selectionAiResponse && (
                  <div className="flex items-center justify-center py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-metro-accent" />
                  </div>
                )}

                {selectionAiStatus && (
                  <div className="px-2 py-1 text-[11px] font-mono text-metro-accent bg-metro-accent-soft border border-metro-accent/30 rounded-[2px]">
                    {selectionAiStatus}
                  </div>
                )}

                {selectionAiResponse && (
                  <div className="border border-metro-border bg-metro-surface rounded-[2px] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-metro-muted">
                      <span>{getStudyPageInfo(doc, selectionState.page).label}</span>
                      <span>{selectionAiResponse.engineLabel}</span>
                    </div>
                    <div className="text-xs text-metro-ink leading-relaxed max-h-44 overflow-y-auto whitespace-pre-wrap select-text">
                      {selectionAiResponse.content}
                    </div>
                    <div className="pt-1.5 border-t border-metro-border flex items-center justify-between">
                      <button
                        type="button"
                        title="Copy"
                        aria-label="Copy response"
                        onClick={() => {
                          navigator.clipboard?.writeText(selectionAiResponse.content);
                          setSelectionAiCopied(true);
                          setTimeout(() => setSelectionAiCopied(false), 1400);
                        }}
                        className="h-6 w-6 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center justify-center cursor-pointer"
                      >
                        {selectionAiCopied ? <Check className="w-3 h-3 text-metro-success" /> : <Copy className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        title="Clear"
                        aria-label="Clear response"
                        onClick={() => setSelectionAiResponse(null)}
                        className="h-6 w-6 text-metro-muted hover:text-metro-ink flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!doc ? (
          <div className="h-full flex items-center justify-center p-8 text-center">
            <div className="flex flex-col items-center gap-3 text-metro-muted">
              <FileText className="w-8 h-8 opacity-30" />
              <div className="flex items-center gap-1.5">
                {onOpenLibrary && (
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    title="Open Library"
                    aria-label="Open Library"
                    className="h-8 px-3 border border-metro-border bg-metro-surface text-metro-ink hover:border-metro-accent hover:text-metro-accent rounded-[2px] flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <Library className="w-3.5 h-3.5" />
                    <span>Library</span>
                  </button>
                )}
                {onOpenSearch && (
                  <button
                    type="button"
                    onClick={onOpenSearch}
                    title="Search documents (Ctrl/Cmd+F)"
                    aria-label="Search documents"
                    className="h-8 w-8 border border-metro-border bg-metro-surface text-metro-muted hover:border-metro-accent hover:text-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : !pdfProxy ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-metro-accent" />
          </div>
        ) : (
          (() => {
            // True windowed virtualization: only mount the 1–5 pages inside the viewport window
            // so even 2,000+ page textbooks keep React & DOM footprint O(1)
            const totalHeight =
              readerMode === 'single'
                ? undefined
                : (pageMetrics[pageMetrics.length - 1]?.bottom ?? 0) + 12;

            const windowMetrics =
              readerMode === 'single'
                ? pageMetrics.filter((m) => m.page === currentPage)
                : pageMetrics.slice(
                    Math.max(0, visibleRange.start - 1),
                    Math.min(pageMetrics.length, visibleRange.end)
                  );

            const minWidthPx =
              needsHorizontalScroll && pageMetrics[0] ? pageMetrics[0].width + 24 : undefined;

            return (
              <div
                className={
                  readerMode === 'single'
                    ? 'px-3 py-3 flex flex-col items-center'
                    : 'relative w-full'
                }
                style={{
                  height: totalHeight,
                  minWidth: minWidthPx,
                }}
              >
                {windowMetrics.map((metric) => {
                  const idx = metric.page - 1;
                  const info = getStudyPageInfo(doc, metric.page);
                  const badgeLabel = info.isFrontMatter ? `FM ${info.label}` : `p. ${info.label}`;

                  const tile = (
                    <PdfPageTile
                      key={`${doc.id}-p-${metric.page}`}
                      pdfProxy={pdfProxy}
                      docId={doc.id}
                      pageNumber={metric.page}
                      pageBadgeLabel={badgeLabel}
                      targetWidth={metric.width}
                      fullWidth={metric.fullWidth}
                      fullHeight={metric.fullHeight}
                      visibleHeight={metric.visibleHeight}
                      cropLeftPx={metric.cropLeftPx}
                      cropTopPx={metric.cropTopPx}
                      seamlessCrop={seamlessActive}
                      isFirstPage={idx === 0}
                      isLastPage={idx === pageMetrics.length - 1}
                      isMounted={true}
                      dragMode={dragMode}
                      writingMode={writingMode}
                      stylusAutoAnnotate={stylusAutoAnnotate}
                      inkTool={inkTool}
                      writingConfig={writingConfig}
                      highlights={highlightsByPage.get(metric.page) ?? EMPTY_HIGHLIGHTS}
                      zonePins={zonePinsByPage.get(metric.page) ?? EMPTY_PINS}
                      strokes={strokesByPage.get(metric.page) ?? EMPTY_STROKES}
                      activeSelectionRects={
                        selectionState && selectionState.page === metric.page
                          ? selectionState.rects
                          : undefined
                      }
                      pendingRegionForPage={
                        pendingRegion && pendingRegion.page === metric.page ? pendingRegion : null
                      }
                      activeFlash={pageJumpRequest}
                      onToggleHighlightTag={onToggleHighlightTag}
                      onUpdateHighlightNote={onUpdateHighlightNote}
                      onDeleteHighlight={onDeleteHighlight}
                      onTogglePinTag={onTogglePinTag}
                      onRemoveFocusPin={onRemoveFocusPin}
                      onOpenPinOcclusion={handleOpenPinOcclusion}
                      availableTags={availableTags}
                      onStylusInputEvent={handleStylusInputEvent}
                      onRangeSelected={handleRangeSelected}
                      onSaveInkStroke={onSaveInkStroke}
                      onDeleteInkStroke={onDeleteInkStroke}
                      onCompleteDragBox={handleCompleteDragBox}
                    />
                  );

                  if (readerMode === 'single') {
                    return tile;
                  }

                  return (
                    <div
                      key={`${doc.id}-slot-${metric.page}`}
                      className="absolute left-0 right-0 flex justify-center px-3"
                      style={{ top: metric.top }}
                    >
                      {tile}
                    </div>
                  );
                })}
              </div>
            );
          })()
        )}
      </div>

      {/* Minimal Bottom-Center Card Draft / Saved Confirmation Bar */}
      {(activeDraftHint || savedCardToast) && (
        <div
          data-ui-id="card-flow-bar"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-24px)] bg-metro-bg/95 border border-metro-ink rounded-[2px] px-2.5 py-1 shadow-md flex items-center gap-2 text-xs"
        >
          {activeDraftHint ? (
            <>
              <span className="font-mono font-bold text-[10.5px] text-metro-accent shrink-0">
                {activeDraftHint.hasFront && !activeDraftHint.hasBack
                  ? 'F'
                  : !activeDraftHint.hasFront && activeDraftHint.hasBack
                  ? 'B'
                  : '…'}
              </span>
              <span className="text-metro-muted truncate max-w-[200px] sm:max-w-[300px] text-[11px]">
                {activeDraftHint.preview}
              </span>
              <button
                type="button"
                title="Edit draft"
                aria-label="Edit draft"
                onClick={onOpenDraftEditor}
                className="h-6 w-6 border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink flex items-center justify-center rounded-[2px] shrink-0 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onDiscardDraft}
                title="Discard"
                aria-label="Discard card draft"
                className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : savedCardToast ? (
            <>
              <Check className="w-3.5 h-3.5 text-metro-success shrink-0" />
              <span className="text-[11px] font-mono tabular-nums text-metro-ink whitespace-nowrap">
                {savedCardToast.pageLabel}
              </span>
              <button
                type="button"
                title={savedCardToast.kind === 'excerpt' ? 'View' : 'Edit'}
                aria-label={savedCardToast.kind === 'excerpt' ? 'View excerpt' : 'Edit card'}
                onClick={() => onEditSavedCard?.(savedCardToast.cardId)}
                className="h-6 w-6 flex items-center justify-center text-metro-accent hover:bg-metro-accent-soft rounded-[2px] shrink-0 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Undo"
                aria-label="Undo"
                onClick={() => onUndoSavedCard?.(savedCardToast.cardId)}
                className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-danger rounded-[2px] shrink-0 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onDismissToast}
                title="Dismiss"
                aria-label="Dismiss notification"
                className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Movable Circular Mode Dial (Excerpt / Q&A / Cloze / Image / Occlusion / Annotate) */}
      {doc && (
        <CaptureDial
          mode={captureMode}
          snipActive={dragMode === 'snip-card'}
          openRequestNonce={dialOpenNonce}
          containerRef={readerMainRef}
          onSelectMode={onSelectCaptureMode}
        />
      )}
    </main>
  );
};
