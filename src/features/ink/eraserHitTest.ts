import type {
  FocusPinRecord,
  HighlightRecord,
  InkStrokeRecord,
  NormalizedRect,
} from '../../db/schema';
import { hitTestStroke } from '../../components/reader/readerHelpers';

export type EraserTarget = 'all' | 'ink' | 'marks';

export type EraseHitResult =
  | { kind: 'stroke'; id: string }
  | { kind: 'highlight'; id: string }
  | { kind: 'pin'; id: string };

/**
 * Checks whether a normalized pointer coordinate hits a rectangle with optional padding.
 */
export function hitTestNormalizedRect(
  rect: NormalizedRect,
  x: number,
  y: number,
  pad = 0.004
): boolean {
  return (
    x >= rect.x - pad &&
    x <= rect.x + rect.w + pad &&
    y >= rect.y - pad &&
    y <= rect.y + rect.h + pad
  );
}

/**
 * Checks whether a normalized pointer coordinate hits any line rect of a text highlight.
 */
export function hitTestHighlight(
  hl: HighlightRecord,
  x: number,
  y: number,
  pad = 0.004
): boolean {
  if (!hl.rects || hl.rects.length === 0) return false;
  return hl.rects.some((r) => hitTestNormalizedRect(r, x, y, pad));
}

/**
 * Checks whether a normalized pointer coordinate hits a saved section/excerpt/occlusion box.
 * Uses the same minimum rendered dimensions as PdfPageTile so hits always match what you see.
 */
export function hitTestFocusPin(
  pin: FocusPinRecord,
  x: number,
  y: number,
  pad = 0.006
): boolean {
  if (!pin.bbox) return false;
  const renderedRect: NormalizedRect = {
    x: pin.bbox.x,
    y: pin.bbox.y,
    w: Math.max(0.06, pin.bbox.w),
    h: Math.max(0.03, pin.bbox.h),
  };
  return hitTestNormalizedRect(renderedRect, x, y, pad);
}

/**
 * Detects a stylus hardware tail-eraser or barrel-eraser button press.
 */
export function isHardwareStylusEraser(e: {
  pointerType: string;
  button: number;
  buttons: number;
}): boolean {
  if (e.pointerType !== 'pen') return false;
  return e.button === 5 || (e.buttons & 32) !== 0;
}

/**
 * Finds the topmost erasable annotation at (x, y) according to the active eraser filter.
 * Priority: ink strokes first (newest first), then text highlights, then saved section boxes.
 */
export function findEraseTargetAt(params: {
  x: number;
  y: number;
  strokes: InkStrokeRecord[];
  highlights: HighlightRecord[];
  pins: FocusPinRecord[];
  target: EraserTarget;
  skipKeys?: Set<string>;
}): EraseHitResult | null {
  const { x, y, strokes, highlights, pins, target, skipKeys } = params;

  if (target === 'all' || target === 'ink') {
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i];
      if (skipKeys?.has(`stroke:${s.id}`)) continue;
      if (hitTestStroke(s, x, y)) {
        return { kind: 'stroke', id: s.id };
      }
    }
  }

  if (target === 'all' || target === 'marks') {
    for (let i = highlights.length - 1; i >= 0; i--) {
      const hl = highlights[i];
      if (skipKeys?.has(`highlight:${hl.id}`)) continue;
      if (hitTestHighlight(hl, x, y)) {
        return { kind: 'highlight', id: hl.id };
      }
    }

    for (let i = pins.length - 1; i >= 0; i--) {
      const pin = pins[i];
      if (skipKeys?.has(`pin:${pin.id}`)) continue;
      if (hitTestFocusPin(pin, x, y)) {
        return { kind: 'pin', id: pin.id };
      }
    }
  }

  return null;
}
