import type {
  FocusPinRecord,
  HighlightColor,
  HighlightRecord,
  InkStrokeRecord,
} from '../../db/schema';

const HIGHLIGHT_RGB: Record<HighlightColor, [number, number, number]> = {
  yellow: [0.98, 0.8, 0.08],
  cyan: [0.22, 0.74, 0.97],
  magenta: [0.91, 0.47, 0.97],
  lime: [0.52, 0.8, 0.09],
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.11, 0.3, 0.85];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if ([r, g, b].some(Number.isNaN)) return [0.11, 0.3, 0.85];
  return [r, g, b];
}

/**
 * Dynamically loads pdf-lib so initial bundle size stays small, bakes highlights,
 * ink strokes, and focus pin markers directly into the PDF, and downloads the copy.
 */
export async function exportFlattenedAnnotatedPdf(params: {
  sourceBlob: Blob;
  fileName: string;
  highlights: HighlightRecord[];
  inkStrokes: InkStrokeRecord[];
  focusPins: FocusPinRecord[];
}): Promise<void> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const bytes = await params.sourceBlob.arrayBuffer();
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  // Bake Highlights
  for (const hl of params.highlights) {
    const page = pages[hl.page - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = HIGHLIGHT_RGB[hl.color] ?? HIGHLIGHT_RGB.yellow;
    for (const rect of hl.rects) {
      page.drawRectangle({
        x: rect.x * width,
        y: (1 - rect.y - rect.h) * height,
        width: rect.w * width,
        height: rect.h * height,
        color: rgb(r, g, b),
        opacity: 0.32,
        borderWidth: 0,
      });
    }
  }

  // Bake Ink Strokes (pen + highlighter)
  for (const stroke of params.inkStrokes) {
    const page = pages[stroke.page - 1];
    if (!page || stroke.points.length < 2) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = hexToRgb(stroke.color);
    const isHl = stroke.tool === 'highlighter';
    const thickness = Math.max(0.8, (stroke.width / 800) * width * (isHl ? 1.0 : 0.9));
    for (let i = 0; i < stroke.points.length - 1; i++) {
      const a = stroke.points[i];
      const c = stroke.points[i + 1];
      page.drawLine({
        start: { x: a.x * width, y: (1 - a.y) * height },
        end: { x: c.x * width, y: (1 - c.y) * height },
        thickness,
        color: rgb(r, g, b),
        opacity: isHl ? 0.32 : 0.92,
      });
    }
  }

  // Bake subtle Focus Pin markers
  for (const pin of params.focusPins) {
    if (!pin.bbox) continue;
    const page = pages[pin.page - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: pin.bbox.x * width,
      y: (1 - pin.bbox.y - pin.bbox.h) * height,
      width: pin.bbox.w * width,
      height: pin.bbox.h * height,
      borderColor: rgb(0.11, 0.3, 0.85),
      borderWidth: 1.2,
      opacity: 0.7,
    });
  }

  const outBytes = await pdfDoc.save();
  const safeBase = params.fileName.replace(/\.pdf$/i, '').replace(/[^a-z0-9\-_]+/gi, '_').slice(0, 60) || 'annotated';
  const blob = new Blob([outBytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}_annotated.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
