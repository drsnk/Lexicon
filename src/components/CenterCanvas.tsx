import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ScanText,
  BoxSelect,
  Sparkles,
  Layers,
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
  HelpCircle,
  Table2,
  Image as ImageIcon,
  FileText,
  Plus,
  Eye,
  EyeOff,
  Tag,
  Send,
} from 'lucide-react';
import { pdfjsLib } from '../utils/pdfProcessor';
import {
  ALL_STUDY_TAGS,
  getStudyPageInfo,
  resolveStudyPageToPdfPage,
  STUDY_TAG_LABELS,
  type FocusPinRecord,
  type HighlightColor,
  type HighlightRecord,
  type InkStrokePoint,
  type InkStrokeRecord,
  type LexiconDocument,
  type NormalizedRect,
  type PageCropConfig,
  type ReaderMode,
  type StudyTag,
  type WritingConfig,
} from '../db/schema';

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
  zoom: number;
  fitToWidth: boolean;
  pageCrop: PageCropConfig;
  writingConfig: WritingConfig;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  inkStrokes: InkStrokeRecord[];
  pageJumpRequest: PageJumpRequest | null;
  requestedDragTool?: 'none' | 'select-region' | 'image-occlusion' | 'ocr';
  onClearRequestedDragTool?: () => void;
  onPageChange: (page: number) => void;
  onJumpPage: (page: number) => void;
  onChangeZoom: (zoom: number) => void;
  onToggleFitToWidth: () => void;
  onChangePageCrop: (crop: PageCropConfig) => void;
  onChangeWritingConfig: (writing: WritingConfig) => void;
  onOpenToolsInfo: () => void;
  onCreateHighlight: (payload: {
    page: number;
    text: string;
    color: HighlightColor;
    rects: NormalizedRect[];
    tags?: StudyTag[];
  }) => void;
  onToggleHighlightTag?: (id: string, tag: StudyTag) => void;
  onDeleteHighlight?: (id: string) => void;
  onAddFocusPin: (payload: {
    kind: FocusPinRecord['kind'];
    label: string;
    text: string;
    page: number;
    bbox?: NormalizedRect;
    tags?: StudyTag[];
    imageDataUrl?: string;
    occlusionRects?: NormalizedRect[];
  }) => void;
  onTogglePinTag?: (id: string, tag: StudyTag) => void;
  onRemoveFocusPin?: (id: string) => void;
  onCreateOcclusionCard?: (payload: {
    page: number;
    label: string;
    text: string;
    bbox: NormalizedRect;
    imageDataUrl: string;
    occlusionRects: NormalizedRect[];
  }) => void;
  onSaveInkStroke: (stroke: InkStrokeRecord) => void;
  onDeleteInkStroke: (id: string) => void;
  onClearInkPage: (page: number) => void;
  onContextFlashcard: (text: string, page: number, rects: NormalizedRect[]) => void;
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
  onSelectionAiMakeMcq: (payload: {
    text: string;
    page: number;
    rects: NormalizedRect[];
  }) => Promise<number>;
  onSwipeEdgeLeft?: () => void;
  onSwipeEdgeRight?: () => void;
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

type DragToolMode = 'none' | 'ocr' | 'select-region' | 'image-occlusion';
type InkTool = 'pen' | 'highlighter' | 'eraser';

interface PendingRegionCapture {
  mode: 'region' | 'occlusion';
  page: number;
  rect: NormalizedRect;
  text: string;
  imageDataUrl: string;
  selectedTags: StudyTag[];
  occlusionRects: NormalizedRect[];
  label: string;
}

const INLINE_TEXT_TAGS: Array<{ tag: StudyTag; label: string; color: HighlightColor }> = [
  { tag: 'quiz', label: 'Quiz', color: 'yellow' },
  { tag: 'cards', label: 'Cards', color: 'cyan' },
  { tag: 'table', label: 'Table', color: 'lime' },
  { tag: 'summary', label: 'Summary', color: 'magenta' },
];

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

function hitTestStroke(stroke: InkStrokeRecord, x: number, y: number, radius = 0.018): boolean {
  for (const pt of stroke.points) {
    const dx = pt.x - x;
    const dy = pt.y - y;
    if (dx * dx + dy * dy <= radius * radius) return true;
  }
  return false;
}

interface PdfPageCanvasProps {
  pdfProxy: PDFDocumentProxy;
  docId: string;
  pageNumber: number;
  pageBadgeLabel: string;
  targetWidth: number;
  fullHeight: number;
  visibleHeight: number;
  cropTopPx: number;
  seamlessCrop: boolean;
  isFirstPage: boolean;
  isLastPage: boolean;
  isMounted: boolean;
  dragMode: DragToolMode;
  writingMode: boolean;
  inkTool: InkTool;
  writingConfig: WritingConfig;
  highlights: HighlightRecord[];
  zonePins: FocusPinRecord[];
  strokes: InkStrokeRecord[];
  pendingRegionForPage: PendingRegionCapture | null;
  activeFlash: PageJumpRequest | null;
  onToggleHighlightTag?: (id: string, tag: StudyTag) => void;
  onDeleteHighlight?: (id: string) => void;
  onTogglePinTag?: (id: string, tag: StudyTag) => void;
  onRemoveFocusPin?: (id: string) => void;
  onOpenPinOcclusion?: (pin: FocusPinRecord) => void;
  onTogglePendingTag?: (tag: StudyTag) => void;
  onUpdatePendingLabel?: (label: string) => void;
  onSavePendingRegion?: () => void;
  onCancelPendingRegion?: () => void;
  onSwitchPendingToOcclusion?: () => void;
  aiEnabled: boolean;
  regionAiBusy?: boolean;
  regionAiResponse?: { content: string; engineLabel: string } | null;
  regionAiStatus?: string | null;
  onRunRegionAi?: (mode: 'explain' | 'summarize' | 'ask' | 'card' | 'mcq', question?: string) => void;
  onStylusInputEvent: (pointerType: string, pressure: number) => void;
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
    fullHeight,
    visibleHeight,
    cropTopPx,
    seamlessCrop,
    isFirstPage,
    isLastPage,
    isMounted,
    dragMode,
    writingMode,
    inkTool,
    writingConfig,
    highlights,
    zonePins,
    strokes,
    pendingRegionForPage,
    activeFlash,
    onToggleHighlightTag,
    onDeleteHighlight,
    onTogglePinTag,
    onRemoveFocusPin,
    onOpenPinOcclusion,
    onTogglePendingTag,
    onUpdatePendingLabel,
    onSavePendingRegion,
    onCancelPendingRegion,
    onSwitchPendingToOcclusion,
    aiEnabled,
    regionAiBusy,
    regionAiResponse,
    regionAiStatus,
    onRunRegionAi,
    onStylusInputEvent,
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
    const [regionAiPrompt, setRegionAiPrompt] = useState('');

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
    const lastRenderedRef = useRef<{ proxy: PDFDocumentProxy; page: number; width: number } | null>(
      null
    );

    // Aspect-true SVG coordinate frame (always scales in lockstep with PDF page zoom)
    const svgWidth = 1000;
    const svgHeight = Math.max(200, Math.round(1000 * (fullHeight / Math.max(1, targetWidth))));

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
    }, [isMounted, dragMode, writingMode, writingConfig.palmRejection, writingConfig.stylusOnly]);

    useEffect(() => {
      if (!isMounted) {
        lastRenderedRef.current = null;
        return;
      }
      if (
        lastRenderedRef.current &&
        lastRenderedRef.current.proxy === pdfProxy &&
        lastRenderedRef.current.page === pageNumber &&
        Math.abs(lastRenderedRef.current.width - targetWidth) < 2
      ) {
        return;
      }

      let cancelled = false;
      let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

      (async () => {
        try {
          const page = await pdfProxy.getPage(pageNumber);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1.0 });
          const scale = targetWidth / baseViewport.width;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale });
          const renderViewport = page.getViewport({ scale: scale * dpr });

          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          canvas.width = Math.floor(renderViewport.width);
          canvas.height = Math.floor(renderViewport.height);

          renderTask = page.render({
            canvasContext: ctx,
            viewport: renderViewport,
            canvas,
          });
          await renderTask.promise;
          if (cancelled) return;

          lastRenderedRef.current = { proxy: pdfProxy, page: pageNumber, width: targetWidth };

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
              const normY = top / viewport.height;
              const normH = fontHeight / viewport.height;
              const normX = left / viewport.width;
              const normW = spanW / viewport.width;
              runs.push({
                x: normX,
                y: normY,
                w: normW,
                h: normH,
                centerY: normY + normH * 0.54,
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
        } catch {
          // Ignore cancellation on rapid scroll/zoom
        }
      })();

      return () => {
        cancelled = true;
        if (renderTask) {
          try {
            renderTask.cancel();
          } catch {
            // ignore
          }
        }
      };
    }, [pdfProxy, pageNumber, targetWidth, isMounted]);

    // Match the PDF text run beneath (x, y) so the highlighter adapts automatically to text size
    const findTextRunAt = (x: number, y: number): TextRunMetric | null => {
      let best: TextRunMetric | null = null;
      let bestDist = Infinity;
      for (const run of textRunsRef.current) {
        const yPad = Math.max(0.008, run.h * 0.65);
        const xPad = 0.035;
        if (
          x >= run.x - xPad &&
          x <= run.x + run.w + xPad &&
          y >= run.y - yPad &&
          y <= run.y + run.h + yPad
        ) {
          const dist = Math.abs(y - run.centerY);
          if (dist < bestDist) {
            bestDist = dist;
            best = run;
          }
        }
      }
      return best;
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
        return false; // Always allow active stylus / Apple Pencil immediately
      }
      if (!writingMode) {
        return true; // Without manual Writing Mode, only stylus draws; fingers scroll & mouse selects text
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

    const handleInkPointerDown = (e: React.PointerEvent) => {
      if (dragMode !== 'none' || !surfaceRef.current) return;
      if ((e.target as HTMLElement).closest('button, input, textarea')) return;

      if (e.pointerType === 'touch') {
        activeTouchCountRef.current.add(e.pointerId);
      }

      const isPen = e.pointerType === 'pen';
      if (isPen) {
        // Automatically detect stylus & activate ink controls without losing the first stroke!
        onStylusInputEvent('pen', e.pressure || 0.5);
      } else if (writingMode) {
        onStylusInputEvent(e.pointerType, e.pressure || 0.5);
      }

      if (isRejectedByPalmOrStylusFilter(e)) {
        return; // Let fingers scroll vertically & palm rest harmlessly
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

      if (inkTool === 'eraser') {
        const hit = strokes.find((s) => hitTestStroke(s, x, y));
        if (hit) onDeleteInkStroke(hit.id);
        return;
      }

      let startY = y;
      if (inkTool === 'highlighter') {
        const matched = findTextRunAt(x, y);
        const normH = matched ? matched.h : medianTextHeightRef.current;
        const adaptedSvgWidth = Math.max(12, Math.min(72, normH * svgHeight * 1.24));
        liveHighlightWidthRef.current = adaptedSvgWidth;
        setLiveHighlightWidth(adaptedSvgWidth);
        if (matched) {
          lockedLineRef.current = { centerY: matched.centerY, height: matched.h };
          startY = matched.centerY;
        } else {
          lockedLineRef.current = null;
        }
      } else {
        lockedLineRef.current = null;
      }

      const startPt: InkStrokePoint = { x, y: startY, p: pressure };
      livePointsRef.current = [startPt];
      setLivePoints([startPt]);
    };

    const handleInkPointerMove = (e: React.PointerEvent) => {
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
      if (inkTool === 'highlighter') {
        const locked = lockedLineRef.current;
        if (locked && Math.abs(rawY - locked.centerY) <= Math.max(0.014, locked.height * 0.95)) {
          // Keep highlight crisp and straight along the matched line of text
          y = locked.centerY;
        } else {
          const matched = findTextRunAt(x, rawY);
          if (matched) {
            lockedLineRef.current = { centerY: matched.centerY, height: matched.h };
            y = matched.centerY;
            const adaptedSvgWidth = Math.max(12, Math.min(72, matched.h * svgHeight * 1.24));
            if (Math.abs(adaptedSvgWidth - liveHighlightWidthRef.current) > 2) {
              liveHighlightWidthRef.current = adaptedSvgWidth;
              setLiveHighlightWidth(adaptedSvgWidth);
            }
          } else {
            lockedLineRef.current = null;
          }
        }
      }

      const prev = livePointsRef.current[livePointsRef.current.length - 1];
      if (prev && Math.hypot(x - prev.x, y - prev.y) < 0.0022) return;

      const nextPts = [...livePointsRef.current, { x, y, p: pressure }];
      livePointsRef.current = nextPts;
      setLivePoints(nextPts);
    };

    const finishInkStroke = (e: React.PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouchCountRef.current.delete(e.pointerId);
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
        }}
        className={`relative mx-auto bg-white shrink-0 overflow-hidden ${borderClass}`}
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
              width: `${targetWidth}px`,
              height: `${fullHeight}px`,
              top: `-${cropTopPx}px`,
            }}
            className="relative"
          >
            <canvas
              ref={canvasRef}
              style={{ filter: 'var(--metro-pdf-filter)' }}
              className="block w-full h-full"
            />

            {/* Saved Highlight & Tagged Selection Overlays */}
            <div className="absolute inset-0 pointer-events-none">
              {highlights.map((hl) =>
                hl.rects.map((r, rIdx) => (
                  <div
                    key={`${hl.id}-${rIdx}`}
                    style={{
                      left: `${r.x * 100}%`,
                      top: `${r.y * 100}%`,
                      width: `${r.w * 100}%`,
                      height: `${r.h * 100}%`,
                      backgroundColor: HIGHLIGHT_FILLS[hl.color],
                    }}
                    className="absolute"
                  />
                ))
              )}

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

              {/* Active Pending Region Selection Box (shows inline tag popover right next to it) */}
              {pendingRegionForPage && pendingRegionForPage.mode === 'region' && (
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
                  const hlTags = hl.tags ?? [];
                  return (
                    <div
                      key={`tag-hl-${hl.id}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      style={
                        placeRight
                          ? {
                              left: `${Math.min(0.96, rightEdge + 0.008) * 100}%`,
                              top: `${Math.max(0.005, anchorRect.y - 0.004) * 100}%`,
                            }
                          : {
                              right: `${Math.max(1, (1 - rightEdge) * 100)}%`,
                              top: `${Math.max(0.005, anchorRect.y - 0.028) * 100}%`,
                            }
                      }
                      className="absolute pointer-events-auto flex flex-col items-start gap-0.5"
                    >
                      <div className="flex items-center gap-0.5 bg-metro-bg/95 border border-metro-border rounded-[2px] px-1 py-0.5 shadow-none">
                        {hlTags.length > 0 ? (
                          hlTags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`)
                              }
                              title={`Tagged ${STUDY_TAG_LABELS[tag]} — Click to edit tags`}
                              className="px-1 py-0 text-[9px] font-mono font-semibold bg-metro-accent text-metro-accent-ink rounded-[1px] leading-tight cursor-pointer whitespace-nowrap"
                            >
                              {STUDY_TAG_LABELS[tag]}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`)
                            }
                            title="Add study tag to highlight"
                            className="px-1 py-0 text-[9px] font-mono text-metro-muted hover:text-metro-ink flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                          >
                            <Tag className="w-2.5 h-2.5" />
                            <span>Tag</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenInlineTagId(isEditing ? null : `hl-${hl.id}`)
                          }
                          title="Edit tags on this highlight"
                          aria-label="Edit highlight tags"
                          className="w-3.5 h-3.5 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      {isEditing && (
                        <div className="bg-metro-bg border border-metro-ink rounded-[2px] p-1 flex items-center gap-1 flex-wrap max-w-[220px] z-40">
                          {ALL_STUDY_TAGS.filter((t) => t !== 'image-occlusion').map((tag) => {
                            const active = hlTags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => onToggleHighlightTag?.(hl.id, tag)}
                                className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                                    : 'bg-metro-surface text-metro-ink border-metro-border hover:bg-metro-surface-alt'
                                }`}
                              >
                                {STUDY_TAG_LABELS[tag]}
                              </button>
                            );
                          })}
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
                      className="absolute pointer-events-auto flex flex-col items-start gap-0.5"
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
                              title={`Tagged ${STUDY_TAG_LABELS[tag]} — Click to edit tags`}
                              className="px-1 py-0 text-[9px] font-mono font-semibold bg-metro-accent text-metro-accent-ink rounded-[1px] leading-tight cursor-pointer whitespace-nowrap"
                            >
                              {STUDY_TAG_LABELS[tag]}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenInlineTagId(isEditing ? null : `pin-${pin.id}`)
                            }
                            className="px-1 py-0 text-[9px] font-mono text-metro-accent font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {pin.kind}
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
                        <div className="bg-metro-bg border border-metro-ink rounded-[2px] p-1 flex items-center gap-1 flex-wrap max-w-[235px] z-40">
                          {ALL_STUDY_TAGS.map((tag) => {
                            const active = pinTags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => onTogglePinTag?.(pin.id, tag)}
                                className={`h-5 px-1.5 text-[10px] font-mono border rounded-[2px] cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'bg-metro-accent text-metro-accent-ink border-metro-accent font-semibold'
                                    : 'bg-metro-surface text-metro-ink border-metro-border hover:bg-metro-surface-alt'
                                }`}
                              >
                                {STUDY_TAG_LABELS[tag]}
                              </button>
                            );
                          })}
                          {pin.imageDataUrl && onOpenPinOcclusion && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenPinOcclusion(pin);
                                setOpenInlineTagId(null);
                              }}
                              title="Mask sections manually for Image Occlusion card"
                              className="h-5 px-1.5 text-[10px] font-mono border border-metro-accent bg-metro-accent-soft text-metro-accent font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
                            >
                              Mask Image
                            </button>
                          )}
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
                      )}
                    </div>
                  );
                })}

                {/* Inline Tag Popover Anchored Right Next to Newly Drawn Region Selection */}
                {pendingRegionForPage && pendingRegionForPage.mode === 'region' && (
                  <div
                    data-ui-id="region-tag-editor"
                    onMouseDown={(e) => e.stopPropagation()}
                    style={
                      pendingRegionForPage.rect.x + pendingRegionForPage.rect.w < 0.62
                        ? {
                            left: `${Math.min(
                              0.68,
                              pendingRegionForPage.rect.x + pendingRegionForPage.rect.w + 0.012
                            ) * 100}%`,
                            top: `${Math.max(0.02, Math.min(0.75, pendingRegionForPage.rect.y)) * 100}%`,
                          }
                        : {
                            left: `${Math.max(0.02, Math.min(0.56, pendingRegionForPage.rect.x)) * 100}%`,
                            top: `${
                              pendingRegionForPage.rect.y + pendingRegionForPage.rect.h < 0.72
                                ? (pendingRegionForPage.rect.y + pendingRegionForPage.rect.h + 0.012) * 100
                                : Math.max(0.02, pendingRegionForPage.rect.y - 0.16) * 100
                            }%`,
                          }
                    }
                    className="absolute pointer-events-auto z-40 w-[268px] bg-metro-bg border border-metro-ink rounded-[2px] p-2 space-y-1.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-semibold text-metro-accent uppercase">
                        {aiEnabled ? 'Selection · AI & Tags' : 'Tag Selection'}
                      </span>
                      <button
                        type="button"
                        onClick={onCancelPendingRegion}
                        aria-label="Cancel selection"
                        className="text-metro-muted hover:text-metro-ink cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Integrated AI Quick Actions for Drawn Region (hidden when AI is off) */}
                    {aiEnabled && (
                      <div className="space-y-1.5 pb-1.5 border-b border-metro-border">
                        <div className="flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            disabled={regionAiBusy}
                            onClick={() => onRunRegionAi?.('explain')}
                            className="h-6 px-1.5 text-[10px] font-semibold border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] flex items-center gap-1 cursor-pointer disabled:opacity-45"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Explain</span>
                          </button>
                          <button
                            type="button"
                            disabled={regionAiBusy}
                            onClick={() => onRunRegionAi?.('summarize')}
                            className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                          >
                            Summarize
                          </button>
                          <button
                            type="button"
                            disabled={regionAiBusy}
                            onClick={() => onRunRegionAi?.('card')}
                            className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                          >
                            +Card
                          </button>
                          <button
                            type="button"
                            disabled={regionAiBusy}
                            onClick={() => onRunRegionAi?.('mcq')}
                            className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                          >
                            +Quiz
                          </button>
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!regionAiPrompt.trim() || regionAiBusy) return;
                            onRunRegionAi?.('ask', regionAiPrompt.trim());
                            setRegionAiPrompt('');
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={regionAiPrompt}
                            onChange={(e) => setRegionAiPrompt(e.target.value)}
                            placeholder="Ask AI about this selection..."
                            className="flex-1 min-w-0 h-6 px-1.5 text-[11px] bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                          />
                          <button
                            type="submit"
                            disabled={regionAiBusy || !regionAiPrompt.trim()}
                            aria-label="Ask AI"
                            className="h-6 w-6 flex items-center justify-center border border-metro-accent bg-metro-accent text-metro-accent-ink rounded-[2px] cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            {regionAiBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                          </button>
                        </form>

                        {regionAiStatus && (
                          <div className="text-[10px] font-mono text-metro-accent bg-metro-accent-soft px-1.5 py-0.5 rounded-[2px]">
                            {regionAiStatus}
                          </div>
                        )}

                        {regionAiResponse && (
                          <div className="border border-metro-border bg-metro-surface p-1.5 rounded-[2px] space-y-1">
                            <div className="flex items-center justify-between text-[9px] font-mono text-metro-muted">
                              <span>AI Response</span>
                              <span>{regionAiResponse.engineLabel}</span>
                            </div>
                            <div className="text-[11px] text-metro-ink leading-relaxed max-h-32 overflow-y-auto whitespace-pre-wrap select-text">
                              {regionAiResponse.content}
                            </div>
                            <div className="flex items-center gap-1 pt-1 border-t border-metro-border">
                              <button
                                type="button"
                                onClick={() => navigator.clipboard?.writeText(regionAiResponse.content)}
                                className="h-5 px-1.5 text-[10px] border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
                              >
                                Copy
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1 flex-wrap">
                      {(
                        [
                          { tag: 'quiz' as StudyTag, label: 'Quiz', icon: HelpCircle },
                          { tag: 'cards' as StudyTag, label: 'Cards', icon: Layers },
                          { tag: 'table' as StudyTag, label: 'Table', icon: Table2 },
                          { tag: 'summary' as StudyTag, label: 'Summary', icon: FileText },
                        ] as const
                      ).map((item) => {
                        const Icon = item.icon;
                        const active = pendingRegionForPage.selectedTags.includes(item.tag);
                        return (
                          <button
                            key={item.tag}
                            type="button"
                            onClick={() => onTogglePendingTag?.(item.tag)}
                            className={`h-6 px-1.5 text-[10px] font-medium border rounded-[2px] flex items-center gap-1 cursor-pointer ${
                              active
                                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                                : 'bg-metro-surface text-metro-ink border-metro-border hover:bg-metro-surface-alt'
                            }`}
                          >
                            <Icon className="w-2.5 h-2.5" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={onSwitchPendingToOcclusion}
                        title="Open manual Image Occlusion masking editor for this captured selection"
                        className="h-6 px-1.5 text-[10px] font-medium border border-metro-accent bg-metro-accent-soft text-metro-accent rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <ImageIcon className="w-2.5 h-2.5" />
                        <span>Mask Occlusion</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      value={pendingRegionForPage.label}
                      onChange={(e) => onUpdatePendingLabel?.(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onSavePendingRegion?.();
                        } else if (e.key === 'Escape') {
                          onCancelPendingRegion?.();
                        }
                      }}
                      placeholder="Optional label..."
                      className="w-full h-6 px-1.5 text-[11px] bg-metro-surface border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                    />

                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={onCancelPendingRegion}
                        className="h-6 px-2 text-[10px] border border-metro-border bg-metro-surface text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={onSavePendingRegion}
                        className="h-6 px-2 text-[10px] font-semibold bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Persisted Stylus & Ink Annotations Vector Layer (aspect-true, zoom-synchronized) */}
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none z-15"
            >
              {/* Render highlighter strokes underneath pen ink so writing stays crisp */}
              {strokes
                .filter((s) => s.tool === 'highlighter')
                .map((stroke) => (
                  <path
                    key={stroke.id}
                    d={buildSvgPathFromPoints(stroke.points, svgWidth, svgHeight)}
                    fill="none"
                    stroke={stroke.color}
                    strokeWidth={stroke.width}
                    strokeLinecap="butt"
                    strokeLinejoin="round"
                    strokeOpacity={0.34}
                  />
                ))}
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
              {livePoints && livePoints.length > 0 && (
                <path
                  d={buildSvgPathFromPoints(livePoints, svgWidth, svgHeight)}
                  fill="none"
                  stroke={liveColor}
                  strokeWidth={
                    inkTool === 'highlighter' ? liveHighlightWidth : liveWidth * 1.4
                  }
                  strokeLinecap={inkTool === 'highlighter' ? 'butt' : 'round'}
                  strokeLinejoin="round"
                  strokeOpacity={inkTool === 'highlighter' ? 0.34 : 0.92}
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

function detectAutoCropMargins(doc: LexiconDocument): { top: number; bottom: number } {
  const topCandidates: number[] = [];
  const bottomCandidates: number[] = [];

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
  }

  const median = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  const clamp = (v: number) => Math.round(Math.max(0.04, Math.min(0.24, v)) * 100) / 100;
  return {
    top: clamp(median(topCandidates, 0.08)),
    bottom: clamp(median(bottomCandidates, 0.08)),
  };
}

export const CenterCanvas: React.FC<CenterCanvasProps> = ({
  doc,
  aiEnabled,
  currentPage,
  pageCount,
  readerMode,
  zoom,
  fitToWidth,
  pageCrop,
  writingConfig,
  highlights,
  focusPins,
  inkStrokes,
  pageJumpRequest,
  requestedDragTool,
  onClearRequestedDragTool,
  onPageChange,
  onJumpPage,
  onChangeZoom,
  onToggleFitToWidth,
  onChangePageCrop,
  onChangeWritingConfig,
  onOpenToolsInfo,
  onCreateHighlight,
  onToggleHighlightTag,
  onDeleteHighlight,
  onAddFocusPin,
  onTogglePinTag,
  onRemoveFocusPin,
  onCreateOcclusionCard,
  onSaveInkStroke,
  onDeleteInkStroke,
  onClearInkPage,
  onContextFlashcard,
  onSelectionAiQuery,
  onSelectionAiMakeCard,
  onSelectionAiMakeMcq,
  onSwipeEdgeLeft,
  onSwipeEdgeRight,
}) => {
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

  // Clear floating selection bar cleanly when zoom, crop, or AI visibility changes
  useEffect(() => {
    setSelectionState(null);
    setSelectionAiOpen(false);
    setSelectionAiResponse(null);
    setSelectionAiStatus(null);
  }, [zoom, fitToWidth, pageCrop.enabled, pageCrop.top, pageCrop.bottom]);

  useEffect(() => {
    if (!aiEnabled) {
      setSelectionAiOpen(false);
      setSelectionAiResponse(null);
      setSelectionAiStatus(null);
      setRegionAiResponse(null);
      setRegionAiStatus(null);
    }
  }, [aiEnabled]);

  const [dragMode, setDragMode] = useState<DragToolMode>('none');
  const [pendingRegion, setPendingRegion] = useState<PendingRegionCapture | null>(null);
  const [regionAiBusy, setRegionAiBusy] = useState(false);
  const [regionAiResponse, setRegionAiResponse] = useState<{
    content: string;
    engineLabel: string;
  } | null>(null);
  const [regionAiStatus, setRegionAiStatus] = useState<string | null>(null);

  useEffect(() => {
    setRegionAiResponse(null);
    setRegionAiStatus(null);
    setRegionAiBusy(false);
  }, [pendingRegion?.page, pendingRegion?.rect.x, pendingRegion?.rect.y]);
  const [occMaskDrag, setOccMaskDrag] = useState<NormalizedRect | null>(null);
  const [occPreviewPeek, setOccPreviewPeek] = useState(false);
  const occImgRef = useRef<HTMLDivElement>(null);
  const occDragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState<{ text: string; page: number } | null>(null);
  const [ocrCopied, setOcrCopied] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const programmaticScrollRef = useRef(false);
  const handledJumpNonceRef = useRef<number | null>(null);

  // Honor external tool activation requests from the Selection & Highlight Studio
  useEffect(() => {
    if (requestedDragTool && requestedDragTool !== 'none') {
      setWritingMode(false);
      setDragMode(requestedDragTool);
      setSelectionState(null);
      onClearRequestedDragTool?.();
    }
  }, [requestedDragTool, onClearRequestedDragTool]);

  // Automatic stylus detection: immediately activates stylus ink mode & keeps
  // Palm Rejection enabled so fingers continue scrolling pages smoothly.
  const handleStylusInputEvent = useCallback(
    (pointerType: string, _pressure: number) => {
      if (pointerType === 'pen') {
        setWritingMode(true);
        if (!writingConfig.palmRejection) {
          onChangeWritingConfig({ ...writingConfig, palmRejection: true });
        }
      }
    },
    [writingConfig, onChangeWritingConfig]
  );

  // Load PDFDocumentProxy whenever active doc changes
  useEffect(() => {
    let active = true;
    let taskRef: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    setPdfProxy(null);
    setSelectionState(null);
    setPendingRegion(null);

    if (!doc) return;

    (async () => {
      try {
        const bytes = new Uint8Array(doc.pdfData.slice(0));
        const task = pdfjsLib.getDocument({ data: bytes });
        taskRef = task;
        const loaded = await task.promise;
        if (!active) {
          await task.destroy();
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
  const scrollRatioRef = useRef<number | null>(null);
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const update = () => {
      const nextWidth = Math.max(280, Math.floor(el.clientWidth - 28));
      setContainerWidth((prev) => {
        if (Math.abs(nextWidth - prev) < 4) return prev;
        if (el.scrollHeight > el.clientHeight && el.scrollTop > 0) {
          scrollRatioRef.current = el.scrollTop / el.scrollHeight;
        }
        return nextWidth;
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeCropTop = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.top)) : 0;
  const activeCropBottom = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.bottom)) : 0;
  const seamlessActive = pageCrop.enabled && pageCrop.seamless && readerMode === 'continuous';

  // Precompute exact integer page layout metrics (0px cumulative drift across multi-page PDFs)
  const pageMetrics = useMemo(() => {
    if (!doc) return [];
    const targetWidth = Math.floor(
      fitToWidth
        ? Math.max(280, containerWidth)
        : Math.max(280, Math.min(820, containerWidth) * zoom)
    );
    const gap = seamlessActive ? 0 : 16;
    let offsetY = 12;
    return doc.pages.map((p) => {
      const aspect = p.height / (p.width || 612);
      const fullHeight = Math.floor(targetWidth * aspect);
      const cropTopPx = Math.floor(fullHeight * activeCropTop);
      const visibleHeight = Math.floor(
        Math.max(80, fullHeight * Math.max(0.35, 1 - activeCropTop - activeCropBottom))
      );
      const metric = {
        page: p.page,
        width: targetWidth,
        fullHeight,
        visibleHeight,
        cropTopPx,
        top: offsetY,
        bottom: offsetY + visibleHeight,
      };
      offsetY += visibleHeight + gap;
      return metric;
    });
  }, [doc, containerWidth, zoom, fitToWidth, activeCropTop, activeCropBottom, seamlessActive]);

  // Restore exact reading scroll position after pane resize so resizing sidebars never jumps pages
  useEffect(() => {
    if (scrollRatioRef.current === null) return;
    const el = scrollContainerRef.current;
    if (!el || pageMetrics.length === 0) return;
    const ratio = scrollRatioRef.current;
    scrollRatioRef.current = null;
    programmaticScrollRef.current = true;
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = Math.round(
          ratio * scrollContainerRef.current.scrollHeight
        );
      }
      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 120);
    });
  }, [pageMetrics]);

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

  // Ref-backed currentPage + rAF-throttled scroll tracker with hysteresis (zero feedback jitter)
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const scrollRafRef = useRef<number | null>(null);
  const jumpTimerRef = useRef<number | null>(null);

  const runVisiblePageCalculation = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || pageMetrics.length === 0) return;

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

    let firstVis = pageMetrics.length;
    let lastVis = 1;
    let activePage = currentPageRef.current;

    for (const m of pageMetrics) {
      if (m.bottom >= scrollTop && m.top <= viewBottom) {
        if (m.page < firstVis) firstVis = m.page;
        if (m.page > lastVis) lastVis = m.page;
      }
    }

    // Hysteresis: only switch activePage when viewAnchor cleanly enters another page by >= 20px
    const currentMetric = pageMetrics.find((m) => m.page === activePage);
    const stillOnCurrent =
      currentMetric &&
      viewAnchor >= currentMetric.top - 20 &&
      viewAnchor <= currentMetric.bottom + 20;

    if (!stillOnCurrent) {
      for (const m of pageMetrics) {
        if (viewAnchor >= m.top && viewAnchor <= m.bottom + (seamlessActive ? 2 : 16)) {
          activePage = m.page;
          break;
        }
      }
    }

    if (firstVis > lastVis) {
      firstVis = activePage;
      lastVis = activePage;
    }

    const bufferedStart = Math.max(1, firstVis - 2);
    const bufferedEnd = Math.min(pageMetrics.length, lastVis + 2);

    setVisibleRange((prev) =>
      prev.start === bufferedStart && prev.end === bufferedEnd
        ? prev
        : { start: bufferedStart, end: bufferedEnd }
    );

    if (!programmaticScrollRef.current && activePage !== currentPageRef.current) {
      currentPageRef.current = activePage;
      onPageChange(activePage);
    }
  }, [pageMetrics, readerMode, onPageChange, seamlessActive, needsHorizontalScroll]);

  const handleContainerScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      runVisiblePageCalculation();
    });
  }, [runVisiblePageCalculation]);

  useEffect(() => {
    runVisiblePageCalculation();
  }, [runVisiblePageCalculation]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
      if (jumpTimerRef.current !== null) window.clearTimeout(jumpTimerRef.current);
    };
  }, []);

  const scrollToPage = useCallback(
    (targetPage: number, bboxY?: number) => {
      if (readerMode === 'single') {
        setVisibleRange({ start: targetPage, end: targetPage });
        return;
      }
      const el = scrollContainerRef.current;
      const metric = pageMetrics.find((m) => m.page === targetPage);
      if (!el || !metric) return;

      const visibleYOffset =
        bboxY !== undefined ? Math.max(0, (bboxY - activeCropTop) * metric.fullHeight) : 0;

      const targetY = Math.round(
        bboxY !== undefined
          ? Math.max(0, metric.top + visibleYOffset - Math.min(140, el.clientHeight * 0.2))
          : Math.max(0, metric.top - 10)
      );

      programmaticScrollRef.current = true;
      currentPageRef.current = targetPage;
      setVisibleRange({
        start: Math.max(1, targetPage - 2),
        end: Math.min(pageMetrics.length, targetPage + 2),
      });

      el.scrollTop = targetY;
      if (!needsHorizontalScroll) {
        el.scrollLeft = 0;
      }

      if (jumpTimerRef.current !== null) window.clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 280);
    },
    [pageMetrics, readerMode, activeCropTop, needsHorizontalScroll]
  );

  useEffect(() => {
    if (!pageJumpRequest || !doc || pageJumpRequest.docId !== doc.id) return;
    if (!pdfProxy || pageMetrics.length === 0) return;
    if (handledJumpNonceRef.current === pageJumpRequest.nonce) return;

    handledJumpNonceRef.current = pageJumpRequest.nonce;
    scrollToPage(pageJumpRequest.page, pageJumpRequest.bbox?.y);
  }, [pageJumpRequest, doc?.id, pdfProxy, pageMetrics, scrollToPage]);

  // Handle native text selection to position selection-context-pill (with integrated AI)
  const handleMouseUpOrKeyUp = useCallback(
    (e?: React.SyntheticEvent) => {
      if (dragMode !== 'none' || writingMode) return;
      const targetEl = e?.target as HTMLElement | null;
      if (
        targetEl?.closest('[data-ui-id="selection-context-pill"]') ||
        targetEl?.closest('[data-ui-id="region-tag-editor"]')
      ) {
        return;
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        setSelectionAiResponse(null);
        setSelectionAiStatus(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 2) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        return;
      }

      const range = sel.getRangeAt(0);
      const anchorEl =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as HTMLElement)
          : range.commonAncestorContainer.parentElement;
      const surfaceEl = (anchorEl?.closest('[data-page-surface]') ??
        anchorEl?.closest('[data-page-number]')) as HTMLElement | null;
      if (!surfaceEl) {
        setSelectionState(null);
        setSelectionAiOpen(false);
        return;
      }

      const pageNum = parseInt(
        surfaceEl.dataset.pageSurface || surfaceEl.dataset.pageNumber || '1',
        10
      );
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

      setSelectionState({ text, page: pageNum, rects, x: pillX, y: pillY });
      setSelectionAiOpen(false);
      setSelectionAiResponse(null);
      setSelectionAiStatus(null);
      setSelectionAiPrompt('');
    },
    [dragMode, writingMode]
  );

  // Execute Region Selection, Image Occlusion Capture, or Region OCR
  const handleCompleteDragBox = useCallback(
    async (
      sourceCanvas: HTMLCanvasElement,
      rect: NormalizedRect,
      pageNumber: number,
      mode: DragToolMode
    ) => {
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
      const imageDataUrl = cropCanvas.toDataURL('image/png');

      if ((mode === 'select-region' || mode === 'image-occlusion') && doc) {
        const pageData = doc.pages.find((p) => p.page === pageNumber);
        const overlapping =
          pageData?.paragraphs.filter((para) => rectsOverlap(para.bbox, rect)) ?? [];
        const capturedText = overlapping.map((p) => p.text).join('\n\n').trim();
        const studyLabel = getStudyPageInfo(doc, pageNumber).label;
        const firstWords = capturedText
          ? capturedText.replace(/\s+/g, ' ').split(' ').slice(0, 6).join(' ')
          : mode === 'image-occlusion'
          ? `Figure Occlusion (p. ${studyLabel})`
          : `Selected Region (p. ${studyLabel})`;

        const defaultTags: StudyTag[] =
          mode === 'image-occlusion'
            ? ['image-occlusion', 'cards']
            : ['quiz', 'cards'];

        // Start with 0 masks in Image Occlusion mode so the user draws every mask manually
        setOccPreviewPeek(false);
        setPendingRegion({
          mode: mode === 'image-occlusion' ? 'occlusion' : 'region',
          page: pageNumber,
          rect,
          text: capturedText || `Visual selection on p. ${studyLabel}`,
          imageDataUrl,
          selectedTags: defaultTags,
          occlusionRects: [],
          label: firstWords,
        });
        setDragMode('none');
        return;
      }

      // Region OCR mode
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
        setOcrBusy(false);
        setDragMode('none');
      }
    },
    [doc]
  );

  const togglePendingTag = useCallback((tag: StudyTag) => {
    setPendingRegion((prev) => {
      if (!prev) return prev;
      const exists = prev.selectedTags.includes(tag);
      const nextTags = exists
        ? prev.selectedTags.filter((t) => t !== tag)
        : [...prev.selectedTags, tag];
      return { ...prev, selectedTags: nextTags };
    });
  }, []);

  const handleOpenPinOcclusion = useCallback((pin: FocusPinRecord) => {
    if (!pin.imageDataUrl || !pin.bbox) return;
    setOccPreviewPeek(false);
    setPendingRegion({
      mode: 'occlusion',
      page: pin.page,
      rect: pin.bbox,
      text: pin.text,
      imageDataUrl: pin.imageDataUrl,
      selectedTags: Array.from(new Set([...(pin.tags ?? []), 'image-occlusion', 'cards'])),
      occlusionRects: pin.occlusionRects ? [...pin.occlusionRects] : [],
      label: pin.label,
    });
  }, []);

  const handleSavePendingRegion = useCallback(() => {
    if (!pendingRegion) return;
    const isOcclusion =
      pendingRegion.mode === 'occlusion' ||
      pendingRegion.selectedTags.includes('image-occlusion');
    if (isOcclusion && pendingRegion.occlusionRects.length === 0) {
      return;
    }

    const baseTags: StudyTag[] =
      pendingRegion.selectedTags.length > 0 ? pendingRegion.selectedTags : ['quiz', 'cards'];
    const tags: StudyTag[] = isOcclusion
      ? Array.from(new Set([...baseTags, 'image-occlusion', 'cards']))
      : baseTags;
    const isTable = tags.includes('table');

    onAddFocusPin({
      kind: isOcclusion ? 'image-occlusion' : isTable ? 'table' : 'zone',
      label: pendingRegion.label.trim() || `Selection p.${pendingRegion.page}`,
      text: pendingRegion.text,
      page: pendingRegion.page,
      bbox: pendingRegion.rect,
      tags,
      imageDataUrl: pendingRegion.imageDataUrl,
      occlusionRects: isOcclusion ? pendingRegion.occlusionRects : undefined,
    });

    if (isOcclusion && onCreateOcclusionCard && pendingRegion.occlusionRects.length > 0) {
      onCreateOcclusionCard({
        page: pendingRegion.page,
        label: pendingRegion.label.trim() || `Image Occlusion p.${pendingRegion.page}`,
        text: pendingRegion.text,
        bbox: pendingRegion.rect,
        imageDataUrl: pendingRegion.imageDataUrl,
        occlusionRects: pendingRegion.occlusionRects,
      });
    }

    setPendingRegion(null);
  }, [pendingRegion, onAddFocusPin, onCreateOcclusionCard]);

  const removeOcclusionMask = (index: number) => {
    setPendingRegion((prev) =>
      prev
        ? { ...prev, occlusionRects: prev.occlusionRects.filter((_, i) => i !== index) }
        : prev
    );
  };

  const undoOcclusionMask = () => {
    setPendingRegion((prev) =>
      prev && prev.occlusionRects.length > 0
        ? { ...prev, occlusionRects: prev.occlusionRects.slice(0, -1) }
        : prev
    );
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
    if (rect && rect.w > 0.025 && rect.h > 0.025) {
      setPendingRegion((prev) =>
        prev
          ? {
              ...prev,
              selectedTags: prev.selectedTags.includes('image-occlusion')
                ? prev.selectedTags
                : [...prev.selectedTags, 'image-occlusion'],
              occlusionRects: [...prev.occlusionRects, rect],
            }
          : prev
      );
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

  const currentPageStrokes = strokesByPage.get(currentPage) ?? [];

  const handleUndoCurrentPageInk = () => {
    if (currentPageStrokes.length === 0) return;
    const last = currentPageStrokes[currentPageStrokes.length - 1];
    onDeleteInkStroke(last.id);
  };

  const clearNativeSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelectionState(null);
    setSelectionAiOpen(false);
    setSelectionAiResponse(null);
    setSelectionAiStatus(null);
    setSelectionAiPrompt('');
  };

  const runSelectionAiAction = async (
    mode: 'explain' | 'summarize' | 'ask' | 'card' | 'mcq',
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
          count > 0 ? `Added ${count} card${count > 1 ? 's' : ''} to Left Recall panel.` : 'Could not create card.'
        );
        return;
      }
      if (mode === 'mcq') {
        const count = await onSelectionAiMakeMcq({
          text: selectionState.text,
          page: selectionState.page,
          rects: selectionState.rects,
        });
        setSelectionAiStatus(
          count > 0 ? `Added ${count} quiz question${count > 1 ? 's' : ''} to Left Recall panel.` : 'Could not generate quiz.'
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

  const runRegionAiAction = async (
    mode: 'explain' | 'summarize' | 'ask' | 'card' | 'mcq',
    question?: string
  ) => {
    if (!pendingRegion) return;
    const text = pendingRegion.text.trim() || pendingRegion.label.trim();
    if (!text) return;
    setRegionAiBusy(true);
    setRegionAiStatus(null);
    try {
      if (mode === 'card') {
        const count = await onSelectionAiMakeCard({
          text,
          page: pendingRegion.page,
          rects: [pendingRegion.rect],
        });
        setRegionAiStatus(
          count > 0 ? `Added ${count} card${count > 1 ? 's' : ''} to Recall.` : 'Could not create card.'
        );
        return;
      }
      if (mode === 'mcq') {
        const count = await onSelectionAiMakeMcq({
          text,
          page: pendingRegion.page,
          rects: [pendingRegion.rect],
        });
        setRegionAiStatus(
          count > 0 ? `Added ${count} quiz Q${count > 1 ? 's' : ''} to Recall.` : 'Could not generate quiz.'
        );
        return;
      }
      const res = await onSelectionAiQuery({
        text,
        page: pendingRegion.page,
        mode,
        question,
        bbox: pendingRegion.rect,
      });
      setRegionAiResponse(res);
    } catch (err) {
      setRegionAiResponse({
        content: `AI Error: ${err instanceof Error ? err.message : String(err)}`,
        engineLabel: 'System',
      });
    } finally {
      setRegionAiBusy(false);
    }
  };

  const handleCropToolClick = () => {
    if (!pageCrop.enabled) {
      const detected = doc
        ? detectAutoCropMargins(doc)
        : { top: pageCrop.top, bottom: pageCrop.bottom };
      onChangePageCrop({
        enabled: true,
        top: detected.top,
        bottom: detected.bottom,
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
      data-ui-id="pane-center-reader"
      className="flex-1 min-w-[260px] h-full flex flex-col bg-metro-bg relative overflow-hidden overscroll-none"
    >
      {/* Streamlined Icon-Only Reader Toolbar */}
      <div className="h-10 px-2 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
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

          {/* Selection, Table & Image Occlusion Capture Tools (Icon-only) */}
          <div className="h-7 flex items-center border border-metro-border bg-metro-bg rounded-[2px] shrink-0">
            <button
              type="button"
              data-ui-id="tool-focus-zone"
              onClick={() => {
                setWritingMode(false);
                setDragMode((m) => (m === 'select-region' ? 'none' : 'select-region'));
                setSelectionState(null);
              }}
              aria-pressed={dragMode === 'select-region'}
              title={
                dragMode === 'select-region'
                  ? 'Cancel Region Selection'
                  : 'Select & Tag Region (Quiz, Cards, Table, Summary)'
              }
              aria-label="Select and Tag Region"
              className={`h-full w-7 flex items-center justify-center cursor-pointer ${
                dragMode === 'select-region'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <BoxSelect className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-ui-id="tool-image-occlusion"
              onClick={() => {
                setWritingMode(false);
                setDragMode((m) => (m === 'image-occlusion' ? 'none' : 'image-occlusion'));
                setSelectionState(null);
              }}
              aria-pressed={dragMode === 'image-occlusion'}
              title={
                dragMode === 'image-occlusion'
                  ? 'Cancel Image Occlusion'
                  : 'Image Occlusion Capture — Drag over a figure or table to mask & create occlusion cards'
              }
              aria-label="Image Occlusion Tool"
              className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                dragMode === 'image-occlusion'
                  ? 'bg-metro-accent text-metro-accent-ink'
                  : 'text-metro-ink hover:bg-metro-surface-alt'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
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
                  : 'Region OCR — Drag across any PDF area to extract text locally'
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

          {/* Writing & Stylus Annotation Mode Toggle (Icon-only) */}
          <button
            type="button"
            data-ui-id="tool-writing-mode"
            onClick={() => {
              setDragMode('none');
              setSelectionState(null);
              setWritingMode((v) => !v);
            }}
            aria-pressed={writingMode}
            title={
              writingMode
                ? 'Exit Writing & Stylus Annotation Mode'
                : 'Writing Mode — Pen, Ink Highlighter, Eraser, Stylus Detection & Palm Rejection'
            }
            aria-label="Writing and Annotation Mode"
            className={`h-7 w-7 flex items-center justify-center border rounded-[2px] shrink-0 cursor-pointer ${
              writingMode
                ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                : 'bg-metro-bg text-metro-ink border-metro-border hover:bg-metro-surface-alt'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right side: Active drag cue + Info Guide button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {dragMode !== 'none' && (
            <span className="hidden sm:inline text-[11px] font-medium text-metro-accent whitespace-nowrap">
              {dragMode === 'ocr'
                ? 'Drag box for OCR'
                : dragMode === 'image-occlusion'
                ? 'Drag figure for Occlusion'
                : 'Drag region to Tag'}
            </span>
          )}

          <button
            type="button"
            data-ui-id="btn-tools-info"
            onClick={onOpenToolsInfo}
            title="Tool Guide — Explain all workspace, annotation & selection tools"
            aria-label="Explain all tools"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-metro-accent"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Streamlined Annotation Strip (Pen, Auto-Sizing Highlighter, Eraser, Colors, Undo/Clear) */}
      {writingMode && (
        <div
          data-ui-id="writing-annotation-bar"
          className="h-9 px-2 bg-metro-surface-alt border-b border-metro-border flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Core Ink Tools */}
            <div className="h-7 flex items-center border border-metro-border bg-metro-bg rounded-[2px]">
              <button
                type="button"
                onClick={() => setInkTool('pen')}
                aria-pressed={inkTool === 'pen'}
                title="Pen"
                aria-label="Pen Tool"
                className={`h-full w-7 flex items-center justify-center cursor-pointer ${
                  inkTool === 'pen'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'text-metro-ink hover:bg-metro-surface-alt'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInkTool('highlighter')}
                aria-pressed={inkTool === 'highlighter'}
                title="Smart Highlighter (auto-adapts to text size)"
                aria-label="Smart Highlighter Tool"
                className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                  inkTool === 'highlighter'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'text-metro-ink hover:bg-metro-surface-alt'
                }`}
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInkTool('eraser')}
                aria-pressed={inkTool === 'eraser'}
                title="Eraser"
                aria-label="Eraser Tool"
                className={`h-full w-7 flex items-center justify-center border-l border-metro-border cursor-pointer ${
                  inkTool === 'eraser'
                    ? 'bg-metro-accent text-metro-accent-ink'
                    : 'text-metro-ink hover:bg-metro-surface-alt'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Color Dots */}
            {inkTool !== 'eraser' && (
              <div className="h-7 px-1.5 flex items-center gap-1.5 border border-metro-border bg-metro-bg rounded-[2px]">
                {activeStrokeColors.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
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
                className="h-7 px-2 flex items-center gap-2 border border-metro-border bg-metro-bg rounded-[2px]"
              >
                <span
                  aria-hidden="true"
                  className="w-4 h-4 flex items-center justify-center shrink-0"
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
                  className="w-24 sm:w-28 h-1 accent-metro-accent cursor-pointer"
                />
                <span
                  data-ui-id="pen-size-readout"
                  className="w-7 text-right text-[10px] font-mono tabular-nums text-metro-muted select-none shrink-0"
                >
                  {writingConfig.penWidth.toFixed(1)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleUndoCurrentPageInk}
              disabled={currentPageStrokes.length === 0}
              title="Undo last stroke"
              aria-label="Undo ink stroke"
              className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface disabled:opacity-35 rounded-[2px] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onClearInkPage(currentPage)}
              disabled={currentPageStrokes.length === 0}
              title="Clear annotations on this page"
              aria-label="Clear ink on page"
              className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-danger hover:bg-metro-surface disabled:opacity-35 rounded-[2px] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setWritingMode(false)}
              title="Close annotation bar"
              aria-label="Close annotation bar"
              className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Realtime True-to-Scale Pen Stroke Preview while sliding */}
      {writingMode && inkTool === 'pen' && isAdjustingPenSize && (
        <div
          data-ui-id="pen-size-live-preview"
          className="absolute top-[84px] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center gap-3 px-3.5 py-2 bg-metro-bg/95 border border-metro-border shadow-md rounded-[2px]"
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

      {/* Header & Footer Continuous Crop Adjuster Bar */}
      {cropPanelOpen && (
        <div
          data-ui-id="crop-adjuster-bar"
          className="px-2.5 py-1.5 bg-metro-surface-alt border-b border-metro-border flex items-center justify-between gap-2 flex-wrap shrink-0 text-[11px]"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() =>
                onChangePageCrop({ ...pageCrop, enabled: !pageCrop.enabled })
              }
              className={`h-6 px-2 border rounded-[2px] font-semibold cursor-pointer ${
                pageCrop.enabled
                  ? 'bg-metro-accent text-metro-accent-ink border-metro-accent'
                  : 'bg-metro-bg text-metro-muted border-metro-border'
              }`}
            >
              {pageCrop.enabled ? 'Crop ON' : 'Crop OFF'}
            </button>

            <label className="flex items-center gap-1.5 text-metro-ink">
              <span className="text-metro-muted">Header</span>
              <input
                type="range"
                min={0}
                max={25}
                step={1}
                value={Math.round(pageCrop.top * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    top: Number(e.target.value) / 100,
                  })
                }
                className="w-20 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-7 text-right">
                {Math.round(pageCrop.top * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-1.5 text-metro-ink">
              <span className="text-metro-muted">Footer</span>
              <input
                type="range"
                min={0}
                max={25}
                step={1}
                value={Math.round(pageCrop.bottom * 100)}
                onChange={(e) =>
                  onChangePageCrop({
                    ...pageCrop,
                    enabled: true,
                    bottom: Number(e.target.value) / 100,
                  })
                }
                className="w-20 accent-metro-accent cursor-pointer"
              />
              <span className="font-mono tabular-nums w-7 text-right">
                {Math.round(pageCrop.bottom * 100)}%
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
              title="Remove vertical gaps between pages for seamless continuous reading"
              className={`h-6 px-2 border rounded-[2px] font-medium cursor-pointer ${
                pageCrop.seamless
                  ? 'bg-metro-accent-soft text-metro-accent border-metro-accent'
                  : 'bg-metro-bg text-metro-muted border-metro-border'
              }`}
            >
              Seamless Flow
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
                    seamless: true,
                  });
                }}
                title="Auto-detect header and footer heights from PDF layout"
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
                  seamless: true,
                })
              }
              title="Reset and disable Header/Footer Crop"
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

      {/* Dedicated Manual Image Occlusion Masking Modal */}
      {pendingRegion && pendingRegion.mode === 'occlusion' && (
        <div
          data-ui-id="image-occlusion-modal"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPendingRegion(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manual Image Occlusion Masking Editor"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] bg-metro-bg border border-metro-ink rounded-[2px] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="h-11 px-3.5 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-4 h-4 text-metro-accent shrink-0" />
                <span className="text-xs font-bold text-metro-ink truncate">
                  Image Occlusion Masker · p. {getStudyPageInfo(doc, pendingRegion.page).label}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setOccPreviewPeek((v) => !v)}
                  title={occPreviewPeek ? 'Solid masks' : 'Peek underneath masks'}
                  className={`h-7 px-2 text-[11px] border rounded-[2px] flex items-center gap-1 cursor-pointer ${
                    occPreviewPeek
                      ? 'bg-metro-accent-soft text-metro-accent border-metro-accent font-medium'
                      : 'bg-metro-bg text-metro-ink border-metro-border hover:bg-metro-surface-alt'
                  }`}
                >
                  {occPreviewPeek ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{occPreviewPeek ? 'Peeking' : 'Peek'}</span>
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
                      prev ? { ...prev, occlusionRects: [] } : prev
                    )
                  }
                  disabled={pendingRegion.occlusionRects.length === 0}
                  title="Clear all masks"
                  aria-label="Clear all masks"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-danger hover:bg-metro-surface-alt disabled:opacity-35 rounded-[2px] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRegion(null)}
                  aria-label="Close Image Occlusion Editor"
                  className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Instruction Strip */}
            <div className="px-3.5 py-1.5 bg-metro-surface-alt border-b border-metro-border flex items-center justify-between gap-2 text-[11px] shrink-0">
              <span className="text-metro-ink">
                Click and drag directly over any label, cell, or region on the captured image to mask it manually.
              </span>
              <span className="font-mono font-semibold text-metro-accent whitespace-nowrap">
                {pendingRegion.occlusionRects.length} mask{pendingRegion.occlusionRects.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Pixel-Accurate Interactive Captured Image Surface */}
            <div className="flex-1 overflow-auto p-4 bg-metro-surface-alt flex items-center justify-center min-h-[220px]">
              <div
                ref={occImgRef}
                onPointerDown={handleOccPointerDown}
                onPointerMove={handleOccPointerMove}
                onPointerUp={handleOccPointerUp}
                onPointerCancel={handleOccPointerUp}
                className="relative inline-block border border-metro-ink bg-white select-none cursor-crosshair touch-none leading-none"
              >
                <img
                  src={pendingRegion.imageDataUrl}
                  alt="Captured PDF image for manual occlusion masking"
                  draggable={false}
                  className="block max-w-full max-h-[50dvh] w-auto h-auto pointer-events-none"
                />

                {pendingRegion.occlusionRects.map((mask, idx) => (
                  <div
                    key={idx}
                    style={{
                      left: `${mask.x * 100}%`,
                      top: `${mask.y * 100}%`,
                      width: `${mask.w * 100}%`,
                      height: `${mask.h * 100}%`,
                    }}
                    className={`absolute border flex items-center justify-center text-[10px] font-mono font-bold ${
                      occPreviewPeek
                        ? 'bg-metro-accent/25 border-metro-accent text-metro-accent'
                        : 'bg-metro-accent border-white text-white'
                    }`}
                  >
                    <span>#{idx + 1}</span>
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
                ))}

                {occMaskDrag && (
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

            {/* Footer Controls */}
            <div className="p-3 bg-metro-surface border-t border-metro-border space-y-2 shrink-0">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={pendingRegion.label}
                  onChange={(e) =>
                    setPendingRegion((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                  }
                  placeholder="Card title (e.g. Brachial Plexus Branches)"
                  className="flex-1 h-8 px-2.5 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingRegion(null)}
                    className="h-8 px-3 text-xs border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={pendingRegion.occlusionRects.length === 0}
                    onClick={handleSavePendingRegion}
                    className="h-8 px-3.5 text-xs font-semibold bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {pendingRegion.occlusionRects.length === 0
                        ? 'Draw at least 1 mask'
                        : `Save Occlusion Card (${pendingRegion.occlusionRects.length})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OCR Extraction Banner */}
      {(ocrBusy || ocrResult) && (
        <div className="px-3 py-2 bg-metro-surface border-b border-metro-border flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
              {ocrBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-metro-accent animate-spin" />
                  <span>Running local Tesseract.js OCR...</span>
                </>
              ) : (
                <span>
                  Region OCR Result · p.{' '}
                  {ocrResult ? getStudyPageInfo(doc, ocrResult.page).label : ''}
                </span>
              )}
            </div>
            {!ocrBusy && (
              <button
                type="button"
                onClick={() => setOcrResult(null)}
                aria-label="Close OCR result"
                className="p-0.5 text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {ocrResult && (
            <>
              <p className="text-xs text-metro-ink bg-metro-bg border border-metro-border p-2 max-h-24 overflow-y-auto select-text font-serif">
                {ocrResult.text}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(ocrResult.text);
                    setOcrCopied(true);
                    setTimeout(() => setOcrCopied(false), 1500);
                  }}
                  className="h-6 px-2 text-[11px] border border-metro-border bg-metro-bg hover:bg-metro-surface-alt flex items-center gap-1 cursor-pointer"
                >
                  {ocrCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{ocrCopied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddFocusPin({
                      kind: 'passage',
                      label: `OCR p.${getStudyPageInfo(doc, ocrResult.page).label}: ${ocrResult.text.slice(0, 32)}…`,
                      text: ocrResult.text,
                      page: ocrResult.page,
                      tags: ['quiz', 'cards'],
                    });
                    setOcrResult(null);
                  }}
                  className="h-6 px-2 text-[11px] border border-metro-accent bg-metro-accent-soft text-metro-accent font-medium cursor-pointer"
                >
                  Save as Tagged Selection
                </button>
              </div>
            </>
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
                  Math.max(8, (scrollContainerRef.current?.clientWidth ?? 700) - (selectionAiOpen ? 336 : 300)),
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
            {/* Row 1: Highlight Swatches + Integrated AI Trigger + Quick Actions */}
            <div className="flex items-center justify-between border-b border-metro-border">
              <div className="flex items-center">
                <div
                  data-ui-id="ctx-highlight-colors"
                  className="flex items-center gap-1 px-1.5 h-7 border-r border-metro-border"
                >
                  {HIGHLIGHT_SWATCHES.map((sw) => (
                    <button
                      key={sw.color}
                      type="button"
                      title={`${sw.label} (saves for Recall)`}
                      aria-label={sw.label}
                      onClick={() => {
                        onCreateHighlight({
                          page: selectionState.page,
                          text: selectionState.text,
                          color: sw.color,
                          rects: selectionState.rects,
                          tags: ['quiz', 'cards'],
                        });
                        clearNativeSelection();
                      }}
                      style={{ backgroundColor: sw.hex }}
                      className="w-3.5 h-3.5 border border-black/30 rounded-full cursor-pointer hover:scale-110"
                    />
                  ))}
                </div>

                {aiEnabled && (
                  <button
                    type="button"
                    data-ui-id="ctx-explain"
                    title="Integrated AI Assistant for this Selection"
                    aria-label="Open Integrated AI for Selection"
                    aria-expanded={selectionAiOpen}
                    onClick={() => {
                      if (!selectionAiOpen) {
                        setSelectionAiOpen(true);
                      } else {
                        setSelectionAiOpen(false);
                      }
                    }}
                    className={`h-7 px-2 flex items-center gap-1 text-[11px] font-semibold border-r border-metro-border cursor-pointer ${
                      selectionAiOpen
                        ? 'bg-metro-accent text-metro-accent-ink'
                        : 'text-metro-accent hover:bg-metro-surface-alt'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI</span>
                  </button>
                )}

                <button
                  type="button"
                  data-ui-id="ctx-flashcard"
                  title="Highlight & Create Flashcard in Recall"
                  aria-label="Highlight and Create Flashcard"
                  onClick={() => {
                    onCreateHighlight({
                      page: selectionState.page,
                      text: selectionState.text,
                      color: 'cyan',
                      rects: selectionState.rects,
                      tags: ['cards'],
                    });
                    onContextFlashcard(selectionState.text, selectionState.page, selectionState.rects);
                    clearNativeSelection();
                  }}
                  className="h-7 w-7 flex items-center justify-center text-metro-ink hover:bg-metro-surface-alt border-r border-metro-border cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-metro-accent" />
                </button>
              </div>

              <button
                type="button"
                onClick={clearNativeSelection}
                title="Close selection toolbar"
                aria-label="Close selection toolbar"
                className="h-7 w-7 flex items-center justify-center text-metro-muted hover:text-metro-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Row 2: One-Tap Study Tags Right Next to Selection */}
            <div className="flex items-center gap-1 px-1.5 py-1 bg-metro-surface">
              {INLINE_TEXT_TAGS.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  data-ui-id={`ctx-tag-${item.tag}`}
                  title={`Highlight & Tag as ${item.label}`}
                  onClick={() => {
                    onCreateHighlight({
                      page: selectionState.page,
                      text: selectionState.text,
                      color: item.color,
                      rects: selectionState.rects,
                      tags: [item.tag],
                    });
                    clearNativeSelection();
                  }}
                  className="h-5 px-1.5 text-[10px] font-mono font-semibold border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer whitespace-nowrap"
                >
                  +{item.label}
                </button>
              ))}
            </div>

            {/* Integrated Inline AI Panel directly inside Selection Tool */}
            {aiEnabled && selectionAiOpen && (
              <div
                data-ui-id="selection-ai-panel"
                className="p-2 border-t border-metro-border bg-metro-bg space-y-2"
              >
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    onClick={() => runSelectionAiAction('explain')}
                    className="h-6 px-1.5 text-[10px] font-semibold border border-metro-accent bg-metro-accent-soft text-metro-accent hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    Explain
                  </button>
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    onClick={() => runSelectionAiAction('summarize')}
                    className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    Summary
                  </button>
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    onClick={() => runSelectionAiAction('card')}
                    className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    AI Card
                  </button>
                  <button
                    type="button"
                    disabled={selectionAiBusy}
                    onClick={() => runSelectionAiAction('mcq')}
                    className="h-6 px-1.5 text-[10px] font-medium border border-metro-border bg-metro-surface text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer disabled:opacity-45"
                  >
                    AI Quiz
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
                    placeholder="Ask AI about this selection..."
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
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-metro-muted py-1">
                    <Loader2 className="w-3 h-3 animate-spin text-metro-accent" />
                    <span>Thinking on selected passage...</span>
                  </div>
                )}

                {selectionAiStatus && (
                  <div className="px-2 py-1 text-[11px] font-mono text-metro-accent bg-metro-accent-soft border border-metro-accent/30 rounded-[2px]">
                    {selectionAiStatus}
                  </div>
                )}

                {selectionAiResponse && (
                  <div className="border border-metro-border bg-metro-surface rounded-[2px] p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-metro-muted">
                      <span className="font-semibold text-metro-ink">AI · p. {getStudyPageInfo(doc, selectionState.page).label}</span>
                      <span>{selectionAiResponse.engineLabel}</span>
                    </div>
                    <div className="text-xs text-metro-ink leading-relaxed max-h-44 overflow-y-auto whitespace-pre-wrap select-text">
                      {selectionAiResponse.content}
                    </div>
                    <div className="pt-1.5 border-t border-metro-border flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(selectionAiResponse.content);
                          setSelectionAiCopied(true);
                          setTimeout(() => setSelectionAiCopied(false), 1400);
                        }}
                        className="h-6 px-2 text-[10px] border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        {selectionAiCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{selectionAiCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectionAiResponse(null)}
                        className="ml-auto h-6 px-1.5 text-[10px] text-metro-muted hover:text-metro-ink cursor-pointer"
                      >
                        Clear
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
            <div className="max-w-sm border border-metro-border bg-metro-surface p-5 space-y-2">
              <p className="text-sm font-semibold text-metro-ink">No Document Open</p>
              <p className="text-xs text-metro-muted">
                Open the Library drawer from the top toolbar to import a local PDF or switch to an
                indexed study document.
              </p>
            </div>
          </div>
        ) : !pdfProxy ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-metro-muted">
            <Loader2 className="w-4 h-4 animate-spin text-metro-accent" />
            <span>Rendering PDF locally with PDF.js...</span>
          </div>
        ) : (
          <div
            className={`px-3 flex flex-col items-center ${
              seamlessActive ? 'py-3 gap-0' : 'py-3 gap-4'
            }`}
          >
            {pageMetrics.map((metric, idx) => {
              if (readerMode === 'single' && metric.page !== currentPage) {
                return null;
              }
              const isMounted =
                readerMode === 'single'
                  ? metric.page === currentPage
                  : metric.page >= visibleRange.start && metric.page <= visibleRange.end;

              const info = getStudyPageInfo(doc, metric.page);
              const badgeLabel = info.isFrontMatter ? `FM ${info.label}` : `p. ${info.label}`;

              return (
                <PdfPageTile
                  key={`${doc.id}-p-${metric.page}`}
                  pdfProxy={pdfProxy}
                  docId={doc.id}
                  pageNumber={metric.page}
                  pageBadgeLabel={badgeLabel}
                  targetWidth={metric.width}
                  fullHeight={metric.fullHeight}
                  visibleHeight={metric.visibleHeight}
                  cropTopPx={metric.cropTopPx}
                  seamlessCrop={seamlessActive}
                  isFirstPage={idx === 0}
                  isLastPage={idx === pageMetrics.length - 1}
                  isMounted={isMounted}
                  dragMode={dragMode}
                  writingMode={writingMode}
                  inkTool={inkTool}
                  writingConfig={writingConfig}
                  highlights={highlightsByPage.get(metric.page) ?? []}
                  zonePins={zonePinsByPage.get(metric.page) ?? []}
                  strokes={strokesByPage.get(metric.page) ?? []}
                  pendingRegionForPage={
                    pendingRegion && pendingRegion.page === metric.page ? pendingRegion : null
                  }
                  activeFlash={pageJumpRequest}
                  onToggleHighlightTag={onToggleHighlightTag}
                  onDeleteHighlight={onDeleteHighlight}
                  onTogglePinTag={onTogglePinTag}
                  onRemoveFocusPin={onRemoveFocusPin}
                  onOpenPinOcclusion={handleOpenPinOcclusion}
                  onTogglePendingTag={togglePendingTag}
                  onUpdatePendingLabel={(label) =>
                    setPendingRegion((prev) => (prev ? { ...prev, label } : prev))
                  }
                  onSavePendingRegion={handleSavePendingRegion}
                  onCancelPendingRegion={() => setPendingRegion(null)}
                  onSwitchPendingToOcclusion={() => {
                    setOccPreviewPeek(false);
                    setPendingRegion((prev) =>
                      prev
                        ? {
                            ...prev,
                            mode: 'occlusion',
                            selectedTags: Array.from(
                              new Set([...prev.selectedTags, 'image-occlusion', 'cards'])
                            ),
                          }
                        : prev
                    );
                  }}
                  aiEnabled={aiEnabled}
                  regionAiBusy={regionAiBusy}
                  regionAiResponse={regionAiResponse}
                  regionAiStatus={regionAiStatus}
                  onRunRegionAi={runRegionAiAction}
                  onStylusInputEvent={handleStylusInputEvent}
                  onSaveInkStroke={onSaveInkStroke}
                  onDeleteInkStroke={onDeleteInkStroke}
                  onCompleteDragBox={handleCompleteDragBox}
                />
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};
