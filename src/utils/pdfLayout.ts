import type { PageCropConfig } from '../db/schema';

export interface PdfLayoutMetric {
  page: number;
  width: number;
  fullWidth: number;
  fullHeight: number;
  visibleHeight: number;
  cropLeftPx: number;
  cropTopPx: number;
  top: number;
  bottom: number;
}

export interface ComputePdfLayoutInput {
  pageAspects: number[];
  containerWidth: number;
  zoom: number;
  fitToWidth: boolean;
  readerMode: 'continuous' | 'single';
  pageCrop: PageCropConfig;
  /** Cap manual-zoom base width (main reader uses 820, split pane uses full pane width). */
  maxManualBaseWidth?: number;
  /** Minimum usable page width in px. */
  minWidth?: number;
  /** Horizontal total gutter subtracted from clientWidth when not fitToWidth. */
  normalSidePad?: number;
  /** Horizontal total gutter subtracted from clientWidth when fitToWidth. */
  fitSidePad?: number;
}

export interface ComputePdfLayoutOutput {
  metrics: PdfLayoutMetric[];
  totalHeight: number;
  sidePad: number;
  needsHorizontalScroll: boolean;
  seamlessActive: boolean;
  gap: number;
}

/**
 * Shared layout calculation used by both the main reader and Split View so
 * fit-to-width padding, vertical spacing, crop math, and seamless joins stay identical.
 */
export function computePdfPageLayout({
  pageAspects,
  containerWidth,
  zoom,
  fitToWidth,
  readerMode,
  pageCrop,
  maxManualBaseWidth,
  minWidth = 280,
  normalSidePad = 28,
  fitSidePad = 8,
}: ComputePdfLayoutInput): ComputePdfLayoutOutput {
  const seamlessActive = pageCrop.enabled && pageCrop.seamless && readerMode === 'continuous';
  const sidePad = fitToWidth ? fitSidePad : normalSidePad;
  const gap = seamlessActive ? 0 : fitToWidth ? 8 : 16;

  if (pageAspects.length === 0) {
    return {
      metrics: [],
      totalHeight: 0,
      sidePad,
      needsHorizontalScroll: false,
      seamlessActive,
      gap,
    };
  }

  const cropTop = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.top ?? 0)) : 0;
  const cropBottom = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.bottom ?? 0)) : 0;
  const cropLeft = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.left ?? 0)) : 0;
  const cropRight = pageCrop.enabled ? Math.max(0, Math.min(0.3, pageCrop.right ?? 0)) : 0;

  const usableWidth = Math.max(minWidth, containerWidth - sidePad);
  const manualBase =
    maxManualBaseWidth !== undefined ? Math.min(maxManualBaseWidth, usableWidth) : usableWidth;
  const targetWidth = Math.floor(
    fitToWidth ? usableWidth : Math.max(minWidth, manualBase * zoom)
  );

  const visibleWidthFraction = Math.max(0.4, 1 - cropLeft - cropRight);
  const visibleHeightFraction = Math.max(0.35, 1 - cropTop - cropBottom);
  const fullWidth = Math.floor(targetWidth / visibleWidthFraction);
  const cropLeftPx = Math.floor(fullWidth * cropLeft);

  const startOffsetY = fitToWidth ? (seamlessActive ? 4 : 6) : seamlessActive ? 10 : 12;
  const endOffsetY = fitToWidth ? 6 : 16;
  let offsetY = readerMode === 'single' ? 0 : startOffsetY;

  const metrics: PdfLayoutMetric[] = pageAspects.map((rawAspect, idx) => {
    const aspect = Number.isFinite(rawAspect) && rawAspect > 0 ? rawAspect : 1.294;
    const fullHeight = Math.floor(fullWidth * aspect);
    const cropTopPx = Math.floor(fullHeight * cropTop);
    const visibleHeight = Math.floor(Math.max(80, fullHeight * visibleHeightFraction));
    const top = readerMode === 'single' ? 0 : offsetY;
    const bottom = top + visibleHeight;
    if (readerMode !== 'single') {
      offsetY = bottom + gap;
    }
    return {
      page: idx + 1,
      width: targetWidth,
      fullWidth,
      fullHeight,
      visibleHeight,
      cropLeftPx,
      cropTopPx,
      top,
      bottom,
    };
  });

  const totalHeight =
    readerMode === 'single'
      ? metrics[0]?.visibleHeight ?? 0
      : Math.max(0, offsetY - gap + endOffsetY);

  const needsHorizontalScroll =
    !fitToWidth && metrics.length > 0 && metrics[0].width > containerWidth - normalSidePad + 8;

  return {
    metrics,
    totalHeight,
    sidePad,
    needsHorizontalScroll,
    seamlessActive,
    gap,
  };
}

/**
 * Shared LIFO priority render gate so main reader + Split View together cap
 * concurrent PDF.js GPU canvas allocations when scrolling rapidly.
 */
const MAX_CONCURRENT_PAGE_RENDERS = 3;
let activePageRenderCount = 0;
const pendingRenderWaiters: Array<{ grant: () => void; cancel: () => void }> = [];

export function acquireRenderSlot(): {
  promise: Promise<boolean>;
  cancel: () => void;
  release: () => void;
} {
  let released = false;
  let granted = false;
  let waiter: { grant: () => void; cancel: () => void } | null = null;

  const release = () => {
    if (released || !granted) return;
    released = true;
    activePageRenderCount = Math.max(0, activePageRenderCount - 1);
    while (activePageRenderCount < MAX_CONCURRENT_PAGE_RENDERS && pendingRenderWaiters.length > 0) {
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

/** Compute balanced DPR capped to avoid exhausting GPU backing-store memory on large zoomed pages. */
export function computeRenderDpr(fullWidth: number, fullHeight: number, maxPixels = 3_200_000): number {
  const rawDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const cssArea = Math.max(1, fullWidth * fullHeight);
  return Math.max(1, Math.min(rawDpr, Math.sqrt(maxPixels / cssArea)));
}
