/**
 * Lightweight client-side image input helpers for flashcard attachments.
 * Supports file upload, drag-and-drop, clipboard paste, and smart downscaling
 * so large photos never bloat IndexedDB while small diagrams stay crisp.
 */

const COMPRESS_BYTE_THRESHOLD = 350 * 1024; // 350 KB
const DEFAULT_MAX_DIM = 1600;
const DEFAULT_QUALITY = 0.86;

function readFileRawDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image data.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = src;
  });
}

/**
 * Converts an image File/Blob into a data URL, downscaling oversized raster
 * images cleanly to keep local IndexedDB storage fast and compact.
 */
export async function readImageFileAsDataUrl(
  file: Blob,
  opts?: { maxDim?: number; quality?: number }
): Promise<string> {
  const maxDim = opts?.maxDim ?? DEFAULT_MAX_DIM;
  const quality = opts?.quality ?? DEFAULT_QUALITY;
  const rawUrl = await readFileRawDataUrl(file);

  // Keep SVGs and small PNGs/diagrams untouched for maximum crispness
  if (file.type === 'image/svg+xml' || file.size <= COMPRESS_BYTE_THRESHOLD) {
    return rawUrl;
  }

  try {
    const img = await loadHtmlImage(rawUrl);
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return rawUrl;

    const longest = Math.max(w, h);
    const scale = longest > maxDim ? maxDim / longest : 1;
    if (scale === 1 && file.size <= 750 * 1024) {
      return rawUrl;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;

    // White backing prevents transparent PNGs turning black if encoded as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webp = canvas.toDataURL('image/webp', quality);
    const encoded = webp.startsWith('data:image/webp')
      ? webp
      : canvas.toDataURL('image/jpeg', quality);

    return encoded.length < rawUrl.length ? encoded : rawUrl;
  } catch {
    return rawUrl;
  }
}

/**
 * Extracts the first image File from a DragEvent or ClipboardEvent DataTransfer.
 */
export function extractImageFileFromDataTransfer(
  dt: DataTransfer | null | undefined
): File | null {
  if (!dt) return null;
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i += 1) {
      const item = dt.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) return f;
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i += 1) {
      const f = dt.files[i];
      if (f.type.startsWith('image/')) return f;
    }
  }
  return null;
}

/**
 * Reads an image from the system clipboard via the async Clipboard API.
 * Returns null gracefully if unsupported, denied, or no image is present.
 */
export async function readImageFromClipboard(): Promise<Blob | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.read !== 'function'
  ) {
    return null;
  }
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imageType = item.types.find((t) => t.startsWith('image/'));
      if (imageType) {
        return await item.getType(imageType);
      }
    }
  } catch {
    return null;
  }
  return null;
}
