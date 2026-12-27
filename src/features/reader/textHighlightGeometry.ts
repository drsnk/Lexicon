import type { NormalizedRect } from '../../db/schema';
import { mergeSameLineHighlightRects } from '../../components/reader/readerHelpers';

let cachedMeasureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (cachedMeasureCtx) return cachedMeasureCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  cachedMeasureCtx = c.getContext('2d');
  return cachedMeasureCtx;
}

/**
 * Computes the horizontal scaleX factor so an invisible sans-serif text-layer span
 * matches the exact rendered PDF glyph advance width down to the sub-pixel.
 * Prevents selection offset drift (e.g. stray leading punctuation or clipped endings).
 */
export function computeSpanScaleX(
  text: string,
  fontHeightPx: number,
  targetWidthPx: number
): number {
  if (!text || fontHeightPx <= 0 || targetWidthPx <= 0) return 1;
  const ctx = getMeasureContext();
  if (!ctx) return 1;
  ctx.font = `${fontHeightPx}px sans-serif`;
  const measured = ctx.measureText(text).width;
  if (!Number.isFinite(measured) || measured <= 0.5) return 1;
  const ratio = targetWidthPx / measured;
  return Math.max(0.35, Math.min(3.0, ratio));
}

/**
 * Computes normalized cap-height-to-descender vertical bounds for a PDF text item
 * so highlights hug headings, body text, and footnotes accurately at every font size.
 */
export function computeNormalizedGlyphBounds(
  baselineYPx: number,
  fontHeightPx: number,
  viewportHeightPx: number
): { top: number; height: number; centerY: number } {
  // Typical PDF glyph ink spans ~0.78em above baseline to ~0.20em below baseline.
  // Small 0.04em padding keeps descenders/ascenders clean without floating above text.
  const glyphTopPx = baselineYPx - fontHeightPx * 0.82;
  const glyphBottomPx = baselineYPx + fontHeightPx * 0.22;
  const top = Math.max(0, Math.min(1, glyphTopPx / viewportHeightPx));
  const bottom = Math.max(top, Math.min(1, glyphBottomPx / viewportHeightPx));
  const height = Math.max(0.004, bottom - top);
  return { top, height, centerY: top + height * 0.5 };
}

/**
 * Converts a DOM Range inside a PDF `.pdf-text-layer` into tight, font-size-adapted
 * normalized highlight rectangles.
 *
 * Uses each intersecting span's exact PDF glyph metrics (`data-gt` / `data-gh`) for `y`/`h`,
 * while using the character-sliced `Range.getClientRects()` for exact `x`/`w` bounds.
 */
export function getNormalizedRangeRects(
  range: Range,
  pageBox: DOMRect
): NormalizedRect[] {
  if (pageBox.width <= 0 || pageBox.height <= 0) return [];

  const root = range.commonAncestorContainer;
  const rawRects: NormalizedRect[] = [];

  const pushSliceRects = (textNode: Text, startOff: number, endOff: number) => {
    const content = textNode.textContent ?? '';
    if (endOff <= startOff || !content.slice(startOff, endOff).trim()) return;

    const slice = document.createRange();
    try {
      slice.setStart(textNode, Math.max(0, Math.min(content.length, startOff)));
      slice.setEnd(textNode, Math.max(0, Math.min(content.length, endOff)));
    } catch {
      return;
    }

    const parent = textNode.parentElement;
    const dataGt = parent?.dataset.gt;
    const dataGh = parent?.dataset.gh;
    const parsedGt = dataGt !== undefined ? parseFloat(dataGt) : NaN;
    const parsedGh = dataGh !== undefined ? parseFloat(dataGh) : NaN;
    const hasGlyphMetrics =
      Number.isFinite(parsedGt) && Number.isFinite(parsedGh) && parsedGh > 0;

    // Trim leading/trailing whitespace-only client rect edges using slice text
    const clientRects = Array.from(slice.getClientRects()).filter(
      (r) => r.width > 0.75 && r.height > 0.75
    );
    for (const r of clientRects) {
      const left = Math.max(pageBox.left, r.left);
      const right = Math.min(pageBox.right, r.right);
      if (right - left <= 0.75) continue;

      const x = (left - pageBox.left) / pageBox.width;
      const w = (right - left) / pageBox.width;
      const y = hasGlyphMetrics
        ? Math.max(0, Math.min(1, parsedGt))
        : Math.max(0, Math.min(1, (r.top - pageBox.top) / pageBox.height));
      const h = hasGlyphMetrics
        ? Math.max(0.004, Math.min(1 - y, parsedGh))
        : Math.max(0.004, Math.min(1 - y, r.height / pageBox.height));

      rawRects.push({ x, y, w, h });
    }
  };

  if (root.nodeType === Node.TEXT_NODE) {
    pushSliceRects(root as Text, range.startOffset, range.endOffset);
  } else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    while (node) {
      if (range.intersectsNode(node)) {
        const len = node.textContent?.length ?? 0;
        const startOff = node === range.startContainer ? range.startOffset : 0;
        const endOff = node === range.endContainer ? range.endOffset : len;
        pushSliceRects(node, startOff, endOff);
      }
      node = walker.nextNode() as Text | null;
    }
  }

  // Fallback for unexpected DOM shapes
  if (rawRects.length === 0) {
    for (const r of Array.from(range.getClientRects())) {
      if (r.width <= 0.75 || r.height <= 0.75) continue;
      rawRects.push({
        x: Math.max(0, Math.min(1, (r.left - pageBox.left) / pageBox.width)),
        y: Math.max(0, Math.min(1, (r.top - pageBox.top) / pageBox.height)),
        w: Math.max(0.004, Math.min(1, r.width / pageBox.width)),
        h: Math.max(0.004, Math.min(1, r.height / pageBox.height)),
      });
    }
  }

  return mergeSameLineHighlightRects(rawRects);
}
