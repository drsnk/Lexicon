import { create, insertMultiple, search, type AnyOrama } from '@orama/orama';
import type { NormalizedRect, RagScope } from '../db/schema';

export interface IndexedChunkInput {
  id: string;
  docId: string;
  docTitle: string;
  folder: string;
  page: number;
  paragraphId: string;
  text: string;
  bbox: NormalizedRect;
}

export interface RagSearchHit {
  id: string;
  docId: string;
  docTitle: string;
  folder: string;
  page: number;
  paragraphId: string;
  text: string;
  bbox: NormalizedRect;
  score: number;
}

interface WorkerRequest {
  requestId: string;
  type: 'INDEX_CHUNKS' | 'SEARCH' | 'ENABLE_NEURAL_EMBEDDINGS';
  payload: unknown;
}

let db: AnyOrama | null = null;
let allChunks: IndexedChunkInput[] = [];
let neuralExtractor: ((text: string, opts?: Record<string, unknown>) => Promise<{ data: Float32Array }>) | null = null;
let useNeural = false;

const VECTOR_DIM = 64;

/**
 * Fast, 100% offline deterministic feature-hashing embedding vector (64-dim)
 * combining word stems and character trigrams for hybrid Orama + cosine ranking.
 */
function computeLocalVector(text: string): number[] {
  const vec = new Float32Array(VECTOR_DIM);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % VECTOR_DIM;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * (token.length > 6 ? 1.5 : 1.0);

    // Character trigrams for morphological similarity
    for (let j = 0; j + 3 <= token.length; j++) {
      const tri = token.slice(j, j + 3);
      let th = 5381;
      for (let k = 0; k < tri.length; k++) {
        th = (th * 33) ^ tri.charCodeAt(k);
      }
      const tidx = Math.abs(th) % VECTOR_DIM;
      vec[tidx] += 0.35;
    }
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < VECTOR_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  return Array.from(vec, (v) => v / norm);
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

const chunkVectors = new Map<string, number[]>();

async function embedText(text: string): Promise<number[]> {
  if (useNeural && neuralExtractor) {
    try {
      const out = await neuralExtractor(text.slice(0, 512), {
        pooling: 'mean',
        normalize: true,
      });
      return Array.from(out.data);
    } catch {
      return computeLocalVector(text);
    }
  }
  return computeLocalVector(text);
}

async function rebuildIndex(chunks: IndexedChunkInput[]) {
  allChunks = chunks;
  chunkVectors.clear();

  db = await create({
    schema: {
      id: 'string',
      docId: 'string',
      docTitle: 'string',
      folder: 'string',
      page: 'number',
      paragraphId: 'string',
      text: 'string',
    },
  });

  if (chunks.length > 0) {
    await insertMultiple(
      db,
      chunks.map((c) => ({
        id: c.id,
        docId: c.docId,
        docTitle: c.docTitle,
        folder: c.folder,
        page: c.page,
        paragraphId: c.paragraphId,
        text: c.text,
      }))
    );

    for (const chunk of chunks) {
      chunkVectors.set(chunk.id, await embedText(chunk.text));
    }
  }
}

async function runSearch(params: {
  query: string;
  scope: RagScope;
  docId: string;
  folder: string;
  page: number;
  limit?: number;
}): Promise<RagSearchHit[]> {
  const limit = params.limit ?? 6;
  const queryVec = await embedText(params.query);

  // Filter candidate chunks by scope first
  const scopedChunks = allChunks.filter((c) => {
    if (params.scope === 'page') {
      return c.docId === params.docId && c.page === params.page;
    }
    if (params.scope === 'document') {
      return c.docId === params.docId;
    }
    // Course Folder mode: query across all PDFs in the folder (or all docs if folder empty)
    return params.folder ? c.folder === params.folder : true;
  });

  if (scopedChunks.length === 0) return [];

  // 1. Orama BM25 lexical search
  const bm25Scores = new Map<string, number>();
  if (db && params.query.trim().length > 0) {
    try {
      const oramaRes = await search(db, {
        term: params.query,
        limit: 40,
        tolerance: 1,
      });
      for (const hit of oramaRes.hits) {
        const cid = String(hit.document.id);
        bm25Scores.set(cid, hit.score);
      }
    } catch {
      // ignore lexical errors on punctuation-only queries
    }
  }

  // 2. Hybrid fusion: BM25 + Cosine Vector Similarity + Term Overlap
  const queryTerms = params.query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const scored: RagSearchHit[] = scopedChunks.map((chunk) => {
    const bm25 = bm25Scores.get(chunk.id) ?? 0;
    const cVec = chunkVectors.get(chunk.id) ?? computeLocalVector(chunk.text);
    const cos = Math.max(0, cosineSimilarity(queryVec, cVec));
    const lower = chunk.text.toLowerCase();
    let exactHits = 0;
    for (const qt of queryTerms) {
      if (lower.includes(qt)) exactHits += 1;
    }
    const overlap = queryTerms.length > 0 ? exactHits / queryTerms.length : 0;
    // Slight preference for substantive non-header paragraphs
    const lengthFactor = chunk.text.length > 80 ? 1.0 : 0.72;
    const score = (bm25 * 0.45 + cos * 0.35 + overlap * 0.65) * lengthFactor;
    return {
      ...chunk,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // In Course Folder mode, ensure diversity across documents if multiple docs match
  if (params.scope === 'folder') {
    const selected: RagSearchHit[] = [];
    const perDocCount = new Map<string, number>();
    for (const hit of scored) {
      if (selected.length >= limit) break;
      const count = perDocCount.get(hit.docId) ?? 0;
      if (count < Math.max(2, Math.ceil(limit / 2))) {
        selected.push(hit);
        perDocCount.set(hit.docId, count + 1);
      }
    }
    if (selected.length < limit) {
      for (const hit of scored) {
        if (selected.length >= limit) break;
        if (!selected.some((s) => s.id === hit.id)) selected.push(hit);
      }
    }
    return selected;
  }

  return scored.slice(0, limit);
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { requestId, type, payload } = event.data;
  try {
    if (type === 'INDEX_CHUNKS') {
      const start = performance.now();
      const chunks = payload as IndexedChunkInput[];
      await rebuildIndex(chunks);
      self.postMessage({
        requestId,
        ok: true,
        result: {
          indexedCount: chunks.length,
          durationMs: Math.round(performance.now() - start),
          neuralActive: useNeural,
        },
      });
      return;
    }

    if (type === 'SEARCH') {
      const hits = await runSearch(
        payload as {
          query: string;
          scope: RagScope;
          docId: string;
          folder: string;
          page: number;
          limit?: number;
        }
      );
      self.postMessage({ requestId, ok: true, result: hits });
      return;
    }

    if (type === 'ENABLE_NEURAL_EMBEDDINGS') {
      const enable = Boolean((payload as { enable?: boolean })?.enable);
      if (enable && !neuralExtractor) {
        const transformers = await import('@huggingface/transformers');
        transformers.env.allowLocalModels = false;
        neuralExtractor = (await transformers.pipeline(
          'feature-extraction',
          'Xenova/all-MiniLM-L6-v2'
        )) as unknown as typeof neuralExtractor;
      }
      useNeural = enable && Boolean(neuralExtractor);
      if (allChunks.length > 0) {
        await rebuildIndex(allChunks);
      }
      self.postMessage({
        requestId,
        ok: true,
        result: { neuralActive: useNeural },
      });
      return;
    }

    self.postMessage({ requestId, ok: false, error: `Unknown RAG message: ${type}` });
  } catch (err) {
    self.postMessage({
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
