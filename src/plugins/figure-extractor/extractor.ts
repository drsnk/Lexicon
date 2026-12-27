import type { FocusPinRecord, NormalizedRect, PageTextRecord } from '../../db/schema';
import { getPdfBlob } from '../../db/schema';
import { openPdfLoadingTask } from '../../utils/pdfProcessor';

export type VisualKind = 'table' | 'figure' | 'box' | 'pinned';

export interface ExtractedVisualItem {
  id: string;
  kind: VisualKind;
  label: string;
  caption: string;
  page: number;
  bbox?: NormalizedRect;
  imageDataUrl?: string;
  source: 'detected' | 'pin';
  pinId?: string;
}

const CAPTION_REGEX =
  /^(Table|Tab\.?|Figure|Fig\.?|Box|Algorithm|Chart|Diagram|Scheme|Plate)\s+([A-Za-z0-9]+(?:[.\-][A-Za-z0-9]+)*)\s*[:.\-–—]?\s*(.*)$/i;

function classifyKind(prefix: string): 'table' | 'figure' | 'box' {
  const low = prefix.toLowerCase();
  if (low.startsWith('tab')) return 'table';
  if (low.startsWith('box') || low.startsWith('alg')) return 'box';
  return 'figure';
}

function normalizePrefix(prefix: string): string {
  const low = prefix.toLowerCase();
  if (low.startsWith('tab')) return 'Table';
  if (low.startsWith('fig')) return 'Figure';
  if (low.startsWith('box')) return 'Box';
  if (low.startsWith('alg')) return 'Algorithm';
  if (low.startsWith('chart')) return 'Chart';
  if (low.startsWith('diag')) return 'Diagram';
  if (low.startsWith('scheme')) return 'Scheme';
  if (low.startsWith('plate')) return 'Plate';
  return prefix;
}

function cleanText(raw: string): string {
  return raw.replace(/-\s+/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Extract table, figure, box, and algorithm captions from indexed PDF pages
 * and combine them with manually pinned table/image-occlusion focus pins.
 */
export function extractVisualsFromDoc(
  pages: PageTextRecord[],
  focusPins: FocusPinRecord[]
): ExtractedVisualItem[] {
  const items: ExtractedVisualItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Pinned crops/tables come first so user-curated images are immediately visible
  for (const pin of focusPins) {
    if (pin.kind !== 'table' && pin.kind !== 'image-occlusion' && pin.kind !== 'zone') continue;
    const item: ExtractedVisualItem = {
      id: `pin:${pin.id}`,
      kind: 'pinned',
      label: pin.label || (pin.kind === 'table' ? 'Pinned Table' : 'Pinned Figure'),
      caption: cleanText(pin.text || '').slice(0, 180),
      page: pin.page,
      bbox: pin.bbox,
      imageDataUrl: pin.imageDataUrl,
      source: 'pin',
      pinId: pin.id,
    };
    items.push(item);
    seenKeys.add(`${pin.page}:${item.label.toLowerCase()}`);
  }

  // 2. Scan indexed page paragraphs for caption lines
  const sorted = [...pages].sort((a, b) => a.page - b.page);
  for (const page of sorted) {
    for (const para of page.paragraphs ?? []) {
      const text = cleanText(para.text || '');
      if (text.length < 5 || text.length > 500) continue;
      const m = text.match(CAPTION_REGEX);
      if (!m) continue;

      const label = `${normalizePrefix(m[1])} ${m[2]}`.trim();
      const rest = cleanText(m[3] ?? '');
      // Ignore pure inline references like "Table 2 shows that..." or "Figure 1 is..."
      if (/^(shows?|illustrates?|depicts?|summarizes?|lists?|compares?|gives?|demonstrates?|is|are|was|were|can|may|presents?)\b/i.test(rest)) {
        continue;
      }

      const key = `${page.page}:${label.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      items.push({
        id: `det:${page.page}:${label.toLowerCase()}`,
        kind: classifyKind(m[1]),
        label,
        caption: rest.slice(0, 180) || text.slice(0, 180),
        page: page.page,
        bbox: para.bbox,
        source: 'detected',
      });
    }
  }

  return items.sort((a, b) => a.page - b.page || a.label.localeCompare(b.label));
}

export function visualsToMarkdown(docTitle: string, items: ExtractedVisualItem[]): string {
  const lines = [`# Tables & Figures — ${docTitle}`, ''];
  for (const item of items) {
    const cap = item.caption && item.caption !== item.label ? ` — ${item.caption}` : '';
    lines.push(`- **${item.label}**${cap} (p. ${item.page})`);
  }
  return lines.join('\n').trim();
}

// Lightweight pooled PDF thumbnail renderer so we open a large PDF once per gallery view
const thumbCache = new Map<string, string>();
let activeDocId: string | null = null;
let activeTask: Awaited<ReturnType<typeof openPdfLoadingTask>> | null = null;
let activePdfPromise: Promise<any> | null = null;
let releaseTimer: number | null = null;
let renderQueue: Promise<unknown> = Promise.resolve();

function scheduleRelease() {
  if (releaseTimer !== null) window.clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => {
    releaseFigureThumbCache();
  }, 4000);
}

export function releaseFigureThumbCache(): void {
  if (releaseTimer !== null) {
    window.clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  const task = activeTask;
  activeDocId = null;
  activeTask = null;
  activePdfPromise = null;
  if (task) {
    task.destroy().catch(() => {});
  }
}

export function getCachedFigureThumb(docId: string, page: number): string | null {
  return thumbCache.get(`${docId}:${page}`) ?? null;
}

export function renderFigurePageThumb(docId: string, page: number): Promise<string | null> {
  const key = `${docId}:${page}`;
  const cached = thumbCache.get(key);
  if (cached) return Promise.resolve(cached);

  const job = renderQueue.then(async () => {
    const again = thumbCache.get(key);
    if (again) return again;

    try {
      if (activeDocId !== docId || !activePdfPromise) {
        releaseFigureThumbCache();
        const blob = await getPdfBlob(docId);
        if (!blob) return null;
        activeDocId = docId;
        activeTask = await openPdfLoadingTask(blob);
        activePdfPromise = activeTask.promise;
      }

      const pdf = await activePdfPromise;
      const pdfPage = await pdf.getPage(page);
      const vp1 = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min(0.65, 280 / Math.max(1, vp1.width));
      const vp = pdfPage.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await pdfPage.render({ canvas, viewport: vp }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      canvas.width = 0;
      canvas.height = 0;
      pdfPage.cleanup();

      // Keep cache bounded
      if (thumbCache.size > 60) {
        const firstKey = thumbCache.keys().next().value;
        if (firstKey) thumbCache.delete(firstKey);
      }
      thumbCache.set(key, dataUrl);
      scheduleRelease();
      return dataUrl;
    } catch {
      return null;
    }
  });

  renderQueue = job.catch(() => undefined);
  return job;
}
