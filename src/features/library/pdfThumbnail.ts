import { getPdfBlob } from '../../db/schema';
import { openPdfLoadingTask } from '../../utils/pdfProcessor';

const thumbnailCache = new Map<string, string>();
const inflightMap = new Map<string, Promise<string | null>>();

/**
 * Lightweight cached first-page PDF cover thumbnail generator for Library Grid view.
 * Renders at small width (160px) and immediately releases the PDF proxy to keep memory low.
 */
export function getCachedPdfThumbnail(docId: string): string | null {
  return thumbnailCache.get(docId) ?? null;
}

export async function generatePdfThumbnail(docId: string): Promise<string | null> {
  if (!docId) return null;
  const cached = thumbnailCache.get(docId);
  if (cached) return cached;

  const existing = inflightMap.get(docId);
  if (existing) return existing;

  const taskPromise = (async () => {
    let loadingTask: Awaited<ReturnType<typeof openPdfLoadingTask>> | null = null;
    try {
      const blob = await getPdfBlob(docId);
      if (!blob) return null;
      loadingTask = await openPdfLoadingTask(blob);
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(0.6, 160 / Math.max(1, vp1.width));
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvas, viewport: vp }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.68);

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      thumbnailCache.set(docId, dataUrl);
      return dataUrl;
    } catch {
      return null;
    } finally {
      if (loadingTask) {
        await loadingTask.destroy().catch(() => {});
      }
      inflightMap.delete(docId);
    }
  })();

  inflightMap.set(docId, taskPromise);
  return taskPromise;
}
