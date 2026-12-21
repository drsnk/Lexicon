import type { InkStrokePoint, InkStrokeRecord } from '../../db/schema';

export function isPointInPolygon(
  x: number,
  y: number,
  polygon: Array<{ x: number; y: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Return IDs of all ink strokes whose points fall mostly inside the drawn lasso polygon. */
export function selectStrokesInLasso(
  strokes: InkStrokeRecord[],
  lasso: Array<{ x: number; y: number }>
): string[] {
  if (lasso.length < 3) return [];
  const selected: string[] = [];
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    let hits = 0;
    const step = Math.max(1, Math.floor(stroke.points.length / 16));
    let sampled = 0;
    for (let i = 0; i < stroke.points.length; i += step) {
      sampled += 1;
      if (isPointInPolygon(stroke.points[i].x, stroke.points[i].y, lasso)) {
        hits += 1;
      }
    }
    if (sampled > 0 && hits / sampled >= 0.45) {
      selected.push(stroke.id);
    }
  }
  return selected;
}

export function translateStrokePoints(
  points: InkStrokePoint[],
  dx: number,
  dy: number
): InkStrokePoint[] {
  return points.map((pt) => ({
    x: Math.max(0, Math.min(1, pt.x + dx)),
    y: Math.max(0, Math.min(1, pt.y + dy)),
    p: pt.p,
  }));
}
