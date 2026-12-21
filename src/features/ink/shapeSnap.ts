import type { InkStrokePoint } from '../../db/schema';

export type SnappedShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse';

export interface SnappedShapeResult {
  kind: SnappedShapeKind;
  points: InkStrokePoint[];
}

function dist(a: InkStrokePoint, b: InkStrokePoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function strokeLength(points: InkStrokePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Lightweight geometric recognizer that snaps freehand strokes into clean
 * straight lines, rectangles, or ellipses when the user pauses/holds or draws cleanly.
 */
export function trySnapStrokeToShape(points: InkStrokePoint[]): SnappedShapeResult | null {
  if (points.length < 6) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const pressure = points[Math.floor(points.length / 2)]?.p ?? 0.5;
  const totalLen = strokeLength(points);
  if (totalLen < 0.035) return null;

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  const endGap = dist(first, last);

  // 1. Straight line check (small max perpendicular deviation)
  const chordLen = endGap;
  if (chordLen >= 0.04 && chordLen / totalLen >= 0.9) {
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    let maxDev = 0;
    for (const pt of points) {
      const dev = Math.abs(dy * pt.x - dx * pt.y + last.x * first.y - last.y * first.x) / chordLen;
      if (dev > maxDev) maxDev = dev;
    }
    if (maxDev <= Math.max(0.014, chordLen * 0.06)) {
      return {
        kind: 'line',
        points: [
          { x: first.x, y: first.y, p: pressure },
          { x: last.x, y: last.y, p: pressure },
        ],
      };
    }
  }

  // Only closed shapes below
  if (diag < 0.05 || endGap > Math.max(0.055, diag * 0.28)) return null;

  // 2. Rectangle check vs Ellipse check
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(0.005, w / 2);
  const ry = Math.max(0.005, h / 2);

  let rectErr = 0;
  let ellipseErr = 0;
  for (const pt of points) {
    const dLeft = Math.abs(pt.x - minX);
    const dRight = Math.abs(pt.x - maxX);
    const dTop = Math.abs(pt.y - minY);
    const dBottom = Math.abs(pt.y - maxY);
    rectErr += Math.min(dLeft, dRight, dTop, dBottom);

    const ex = (pt.x - cx) / rx;
    const ey = (pt.y - cy) / ry;
    ellipseErr += Math.abs(Math.hypot(ex, ey) - 1) * Math.min(rx, ry);
  }
  rectErr /= points.length;
  ellipseErr /= points.length;

  if (rectErr < ellipseErr && rectErr <= Math.max(0.014, diag * 0.07)) {
    return {
      kind: 'rect',
      points: [
        { x: minX, y: minY, p: pressure },
        { x: maxX, y: minY, p: pressure },
        { x: maxX, y: maxY, p: pressure },
        { x: minX, y: maxY, p: pressure },
        { x: minX, y: minY, p: pressure },
      ],
    };
  }

  if (ellipseErr <= Math.max(0.016, diag * 0.08)) {
    const segs = 32;
    const out: InkStrokePoint[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      out.push({
        x: Math.max(0, Math.min(1, cx + Math.cos(a) * rx)),
        y: Math.max(0, Math.min(1, cy + Math.sin(a) * ry)),
        p: pressure,
      });
    }
    return { kind: 'ellipse', points: out };
  }

  return null;
}

/** Build an arrow polyline from start -> end in normalized coordinates. */
export function buildArrowPoints(
  start: InkStrokePoint,
  end: InkStrokePoint,
  headLen = 0.024
): InkStrokePoint[] {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const wing = Math.PI / 6;
  return [
    start,
    end,
    {
      x: end.x - headLen * Math.cos(angle - wing),
      y: end.y - headLen * Math.sin(angle - wing),
      p: end.p,
    },
    end,
    {
      x: end.x - headLen * Math.cos(angle + wing),
      y: end.y - headLen * Math.sin(angle + wing),
      p: end.p,
    },
  ];
}
