import type {
  InkStrokePoint,
  InkStrokeRecord,
  LexiconDocument,
  NormalizedRect,
} from '../../db/schema';

export interface TextRunMetric {
  x: number;
  y: number;
  w: number;
  h: number;
  centerY: number;
}

export interface HighlighterBand {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

export interface TextCaretPoint {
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

export function buildSvgPathFromPoints(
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

export function mergeSameLineHighlightRects(raw: NormalizedRect[]): NormalizedRect[] {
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

export function buildHighlighterBands(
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

export function hitTestStroke(
  stroke: InkStrokeRecord,
  x: number,
  y: number,
  radius = 0.018
): boolean {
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

export function compareTextCarets(a: TextCaretPoint, b: TextCaretPoint): number {
  if (a.node === b.node) return a.offset - b.offset;
  const pos = a.node.compareDocumentPosition(b.node);
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
}

export function getOffsetInTextNode(textNode: Text, clientX: number): number {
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

export function resolveTextCaret(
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

export function resolveDirectTextCaret(
  clientX: number,
  clientY: number,
  textLayer: HTMLDivElement | null
): TextCaretPoint | null {
  if (!textLayer) return null;
  const spans = textLayer.children;
  const padX = 6;
  const padY = 5;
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

export function buildWordRangeAtCaret(caret: TextCaretPoint): Range | null {
  const text = caret.node.textContent ?? '';
  if (!text) return null;
  const wordChar = /[\p{L}\p{N}_'-]/u;
  const len = text.length;
  let start = Math.max(0, Math.min(len, caret.offset));
  let end = start;
  if (
    start > 0 &&
    (start >= len || !wordChar.test(text[start])) &&
    wordChar.test(text[start - 1])
  ) {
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

export function buildLineRangeAtCaret(
  caret: TextCaretPoint,
  textLayer: HTMLDivElement | null
): Range | null {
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

export function rectsOverlap(a: NormalizedRect, b: NormalizedRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function detectAutoCropMargins(doc: LexiconDocument): {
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
      last && last.bbox.y > 0.84 && last.text.length < 80 && sorted.length > 1;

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
