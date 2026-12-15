/**
 * Disk-backed PDF binary storage using Origin Private File System (OPFS) where
 * supported (Chrome, Edge, Firefox, iPadOS/Safari 15.2+), with automatic
 * transparent fallback to IndexedDB Blob storage.
 *
 * Why OPFS first?
 * - Streams large 100 MB - 500 MB+ files directly to disk without JS heap spikes.
 * - `fileHandle.getFile()` returns a lightweight disk-backed File reference so
 *   PDFDataRangeTransport reads strict 64 KB slices via `file.slice()` with zero
 *   full-file memory copies — especially critical on iPadOS Safari.
 */

const OPFS_DIR_NAME = 'lexicon-pdfs-v1';

async function getOpfsPdfDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.getDirectory !== 'function'
    ) {
      return null;
    }
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
  } catch {
    return null;
  }
}

function safeFileName(docId: string): string {
  return `${docId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
}

/**
 * Requests persistent browser storage so iPadOS / Safari and desktop browsers
 * do not evict imported textbooks under storage pressure.
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Non-fatal if browser denies or does not support persist()
  }
}

/**
 * Writes a PDF Blob/File into OPFS using streaming chunks (no full-file RAM copy).
 * Returns `true` if stored in OPFS, or `false` if caller should fall back to IndexedDB.
 */
export async function writePdfToOpfs(docId: string, source: Blob): Promise<boolean> {
  try {
    const dir = await getOpfsPdfDir();
    if (!dir) return false;

    const handle = await dir.getFileHandle(safeFileName(docId), { create: true });
    if (typeof handle.createWritable !== 'function') {
      return false;
    }

    const writable = await handle.createWritable();
    try {
      // Stream in 4 MB chunks so even a 500 MB file never spikes RAM
      const CHUNK_SIZE = 4 * 1024 * 1024;
      if (source.size <= CHUNK_SIZE) {
        await writable.write(source);
      } else {
        for (let offset = 0; offset < source.size; offset += CHUNK_SIZE) {
          const slice = source.slice(offset, Math.min(source.size, offset + CHUNK_SIZE));
          await writable.write(slice);
        }
      }
      await writable.close();
      return true;
    } catch {
      try {
        await writable.abort();
      } catch {
        // ignore abort error
      }
      return false;
    }
  } catch {
    return false;
  }
}

/**
 * Reads a disk-backed File handle from OPFS without loading its bytes into RAM.
 */
export async function readPdfFromOpfs(docId: string): Promise<File | null> {
  try {
    const dir = await getOpfsPdfDir();
    if (!dir) return null;
    const handle = await dir.getFileHandle(safeFileName(docId));
    return await handle.getFile();
  } catch {
    return null;
  }
}

export async function deletePdfFromOpfs(docId: string): Promise<void> {
  try {
    const dir = await getOpfsPdfDir();
    if (!dir) return;
    await dir.removeEntry(safeFileName(docId));
  } catch {
    // ignore if file was stored in IndexedDB fallback
  }
}
