/**
 * Local PDF page management helpers backed by lazy-loaded pdf-lib.
 * Supports extracting a page range, deleting selected pages, and merging PDFs.
 */
export function parsePageRange(raw: string, maxPage: number): number[] {
  const result = new Set<number>();
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((s) => s.trim());
      const a = Math.max(1, Math.min(maxPage, parseInt(aStr, 10) || 1));
      const b = Math.max(1, Math.min(maxPage, parseInt(bStr, 10) || maxPage));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let i = lo; i <= hi; i++) result.add(i);
    } else {
      const n = parseInt(part, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= maxPage) {
        result.add(n);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export async function extractPdfPagesToFile(
  sourceBlob: Blob,
  pages1Based: number[],
  outputName: string
): Promise<File> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(await sourceBlob.arrayBuffer(), { ignoreEncryption: true });
  const dst = await PDFDocument.create();
  const validIndices = pages1Based
    .map((p) => p - 1)
    .filter((idx) => idx >= 0 && idx < src.getPageCount());
  const copied = await dst.copyPages(src, validIndices);
  for (const page of copied) dst.addPage(page);
  const bytes = await dst.save();
  const name = outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`;
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type: 'application/pdf' });
}

export async function deletePdfPagesToFile(
  sourceBlob: Blob,
  pagesToDelete1Based: number[],
  outputName: string
): Promise<File> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(await sourceBlob.arrayBuffer(), { ignoreEncryption: true });
  const drop = new Set(pagesToDelete1Based);
  const keepIndices: number[] = [];
  for (let i = 0; i < src.getPageCount(); i++) {
    if (!drop.has(i + 1)) keepIndices.push(i);
  }
  if (keepIndices.length === 0) {
    throw new Error('Cannot delete every page in the document.');
  }
  const dst = await PDFDocument.create();
  const copied = await dst.copyPages(src, keepIndices);
  for (const page of copied) dst.addPage(page);
  const bytes = await dst.save();
  const name = outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`;
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type: 'application/pdf' });
}

export async function mergePdfBlobsToFile(
  blobs: Blob[],
  outputName = 'merged_document.pdf'
): Promise<File> {
  const { PDFDocument } = await import('pdf-lib');
  const dst = await PDFDocument.create();
  for (const blob of blobs) {
    const src = await PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copied = await dst.copyPages(src, indices);
    for (const page of copied) dst.addPage(page);
  }
  const bytes = await dst.save();
  const name = outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`;
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type: 'application/pdf' });
}
