import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  deletePdfFromOpfs,
  readPdfFromOpfs,
  requestPersistentStorage,
  writePdfToOpfs,
} from './pdfStorage';

export type AppTheme = 'high-contrast-light' | 'true-black-oled' | 'warm-paper';
export type PageTheme =
  | 'crisp-white'
  | 'soft-ivory'
  | 'warm-sepia'
  | 'sage-calm'
  | 'dim-slate'
  | 'warm-night'
  | 'oled-night';
export type ReaderMode = 'continuous' | 'single';
export type ToolbarPosition = 'fixed' | 'floating';
export type RagScope = 'page' | 'document' | 'folder';
export type HighlightColor = 'yellow' | 'cyan' | 'magenta' | 'lime';
export type StudyTag = string;
export type SrsRating = 0 | 1 | 2 | 3; // 0: Again, 1: Hard, 2: Good, 3: Easy

export const LEGACY_DEFAULT_TAGS = new Set<string>([
  'quiz',
  'cards',
  'table',
  'image-occlusion',
  'summary',
]);

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function stripLegacyDefaultTags(tags?: string[]): string[] {
  if (!tags || tags.length === 0) return [];
  return tags.filter((t) => !LEGACY_DEFAULT_TAGS.has(t.trim().toLowerCase()));
}

export function toggleCustomTag(tags: string[] | undefined, rawTag: string): string[] {
  const clean = normalizeTag(rawTag);
  if (!clean) return tags ?? [];
  const list = tags ?? [];
  const lower = clean.toLowerCase();
  if (list.some((t) => t.toLowerCase() === lower)) {
    return list.filter((t) => t.toLowerCase() !== lower);
  }
  return [...list, clean];
}

export interface NormalizedRect {
  x: number; // 0..1 from left
  y: number; // 0..1 from top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

export interface PageParagraph {
  id: string;
  page: number;
  text: string;
  bbox: NormalizedRect;
  isHeading?: boolean;
}

export interface PageTextData {
  page: number; // 1-based physical PDF sheet index
  width: number;
  height: number;
  fullText: string;
  paragraphs: PageParagraph[];
  isFrontMatter?: boolean; // true for cover/title, copyright, acknowledgements, preface, TOC
  studyPageNumber?: number | null; // logical study page number (1, 2, 3...) excluding front matter
}

export interface TocItem {
  id: string;
  title: string;
  page: number; // 1-based physical PDF sheet index (actual jump target)
  printedPage?: number; // logical study page number shown in UI (excludes front matter)
  matchedByText?: boolean; // true when matched against actual body page text
  level: number;
  source: 'pdf-outline' | 'toc-page' | 'index-page';
  bbox?: NormalizedRect;
}

export type OcclusionMode = 'hide-all-guess-one' | 'hide-one-guess-one' | 'all-at-once';

export interface FocusPinRecord {
  id: string;
  docId: string;
  kind: 'topic' | 'zone' | 'outline' | 'passage' | 'table' | 'image-occlusion' | 'excerpt';
  label: string;
  text: string;
  page: number;
  bbox?: NormalizedRect;
  tags?: StudyTag[];
  imageDataUrl?: string; // cropped figure/table snapshot for Image Occlusion / Table cards
  occlusionRects?: NormalizedRect[]; // normalized mask boxes inside imageDataUrl (0..1)
  occlusionMode?: OcclusionMode;
  occlusionLabels?: string[];
  occlusionGroups?: number[]; // 1-based group id aligned to occlusionRects
  createdAt: number;
}

export interface ConceptNode {
  id: string;
  label: string;
  weight: number;
  excerpt?: string;
  pages: { docId: string; docTitle: string; page: number; paragraphId: string; bbox: NormalizedRect }[];
}

export interface ConceptEdge {
  source: string;
  target: string;
  weight: number;
  sharedPages: { docId: string; page: number; bbox: NormalizedRect }[];
}

export interface ConceptGraphData {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface LexiconDocument {
  id: string; // Content fingerprint / SHA-256 hex digest
  title: string;
  fileName: string;
  folder: string;
  pageCount: number;
  pageOffset?: number; // number of front-matter pages before Study Page 1
  studyPageCount?: number; // number of actual study pages excluding front matter
  indexedPageCount?: number; // how many pages have been text-indexed across the full PDF
  indexingComplete?: boolean; // true once 100% of pages have been indexed
  sizeBytes: number;
  addedAt: number;
  lastOpenedAt: number;
  lastPage: number;
  /** Legacy inline buffer migrated automatically to disk-backed storage */
  pdfData?: ArrayBuffer;
  toc: TocItem[];
  pages: PageTextData[];
  concepts: ConceptGraphData;
}

export interface PdfBlobRecord {
  id: string;
  blob: Blob;
}

export interface PageTextRecord {
  key: string; // `${docId}:${page}`
  docId: string;
  page: number;
  width: number;
  height: number;
  fullText: string;
  paragraphs: PageParagraph[];
}

export interface HighlightRecord {
  id: string;
  docId: string;
  page: number;
  text: string;
  color: HighlightColor;
  rects: NormalizedRect[];
  note: string;
  tags?: StudyTag[];
  createdAt: number;
}

export interface InkStrokePoint {
  x: number; // 0..1 normalized page width
  y: number; // 0..1 normalized page height
  p: number; // pressure 0.1..1.0
}

export interface InkStrokeRecord {
  id: string;
  docId: string;
  page: number;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number; // base stroke width in px at 800px reference width
  points: InkStrokePoint[];
  createdAt: number;
}

export interface CornellNoteRecord {
  docId: string;
  cues: string;
  body: string;
  summary: string;
  updatedAt: number;
}

export type FlashcardType = 'qa' | 'cloze' | 'image' | 'image-occlusion' | 'table';

export interface FlashcardRecord {
  id: string;
  docId: string;
  page: number;
  type: FlashcardType;
  front: string;
  back: string;
  sourceQuote: string;
  bbox?: NormalizedRect;
  imageDataUrl?: string;
  imageSide?: 'front' | 'back';
  backImageDataUrl?: string;
  occlusionRects?: NormalizedRect[];
  occlusionMode?: OcclusionMode;
  occlusionTargetIndex?: number; // primary target mask index (legacy + convenience)
  occlusionTargetIndices?: number[]; // all target mask indices for grouped cards
  occlusionLabels?: string[]; // optional answer labels aligned to occlusionRects
  occlusionGroups?: number[]; // optional 1-based group ids aligned to occlusionRects
  occlusionGroupId?: string; // shared id for batch undo / grouping
  sourcePinId?: string; // linked PDF focus pin id so deleting cards cleans up the document mark
  deck?: string; // optional hierarchical deck path e.g. "Anatomy::Heart"
  tags?: StudyTag[];
  // SM-2 Spaced Repetition fields
  interval: number; // days
  repetitions: number;
  easeFactor: number;
  dueDate: number; // epoch ms
  lastReviewedAt: number | null;
  createdAt: number;
}

export interface MCQQuestion {
  id: string;
  docId: string;
  docTitle: string;
  page: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  sourceQuote: string;
  bbox?: NormalizedRect;
  rationale: string;
  selectedIndex: number | null;
  wrongExplanation: string | null;
  createdAt: number;
}

export interface CitationRef {
  id: string;
  docId: string;
  docTitle: string;
  page: number;
  snippet: string;
  bbox: NormalizedRect;
}

export interface ChatMessageRecord {
  id: string;
  scopeKey: string; // docId or '__folder__:' + folder
  role: 'user' | 'assistant';
  content: string;
  citations: CitationRef[];
  engineLabel: string;
  createdAt: number;
}

export interface CloudByokConfig {
  enabled: boolean;
  provider: 'openai' | 'anthropic' | 'gemini';
  endpoint: string;
  apiKey: string;
  model: string;
}

export interface CustomMlcModelRecord {
  id: string;
  label: string;
  hfModelUrl: string;
  modelLibUrl: string;
  vram: string;
  context: string;
  supportsThinking?: boolean;
  supportsVision?: boolean;
  recommendedFor: string;
}

export interface PageCropConfig {
  enabled: boolean;
  top: number; // 0..0.30 normalized header crop ratio
  bottom: number; // 0..0.30 normalized footer crop ratio
  left: number; // 0..0.30 normalized left margin crop ratio
  right: number; // 0..0.30 normalized right margin crop ratio
  seamless: boolean; // remove page gaps so document flows continuously
}

export type StylusDefaultMode = 'select' | 'annotate';

export interface WritingConfig {
  palmRejection: boolean;
  stylusOnly: boolean;
  stylusDefaultMode: StylusDefaultMode;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
}

export type ShortcutActionId =
  // Basics
  | 'prevPage'
  | 'nextPage'
  | 'zoomIn'
  | 'zoomOut'
  | 'toggleFitWidth'
  | 'toggleReaderMode'
  | 'toggleLeftPane'
  | 'toggleRightPane'
  | 'openLibrary'
  | 'openSearch'
  | 'openSettings'
  | 'revealCard'
  | 'rateAgain'
  | 'rateHard'
  | 'rateGood'
  | 'rateEasy'
  // Advanced
  | 'openCommandPalette'
  | 'openStudyMode'
  | 'newCard'
  | 'openTagManager'
  | 'toggleAnnotate'
  | 'toggleDial'
  | 'toggleCrop';

export type KeyboardShortcutsConfig = Record<ShortcutActionId, string>;

export const DEFAULT_SHORTCUTS: KeyboardShortcutsConfig = {
  prevPage: 'arrowleft',
  nextPage: 'arrowright',
  zoomIn: '=',
  zoomOut: '-',
  toggleFitWidth: 'w',
  toggleReaderMode: 'v',
  toggleLeftPane: '[',
  toggleRightPane: ']',
  openLibrary: 'l',
  openSearch: 'mod+f',
  openSettings: ',',
  revealCard: 'space',
  rateAgain: '1',
  rateHard: '2',
  rateGood: '3',
  rateEasy: '4',
  openCommandPalette: 'mod+k',
  openStudyMode: 's',
  newCard: 'n',
  openTagManager: 't',
  toggleAnnotate: 'a',
  toggleDial: 'd',
  toggleCrop: 'c',
};

export interface AppSettings {
  id: 'global';
  theme: AppTheme;
  pageTheme: PageTheme;
  readerMode: ReaderMode;
  toolbarPosition?: ToolbarPosition;
  zoom: number;
  fitToWidth: boolean;
  pageCrop: PageCropConfig;
  writing: WritingConfig;
  shortcuts: KeyboardShortcutsConfig;
  webllmModel: string;
  aiEnabled: boolean;
  aiDefaultOffMigrated?: boolean;
  useWebLLM: boolean;
  useTransformersEmbeddings: boolean;
  customMlcModels: CustomMlcModelRecord[];
  cloudByok: CloudByokConfig;
  explanationDepth: number; // 1..5
  socraticMode: boolean;
  ragScope: RagScope;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'global',
  theme: 'high-contrast-light',
  pageTheme: 'crisp-white',
  readerMode: 'continuous',
  toolbarPosition: 'fixed',
  zoom: 1.0,
  fitToWidth: false,
  pageCrop: {
    enabled: false,
    top: 0.08,
    bottom: 0.08,
    left: 0,
    right: 0,
    seamless: true,
  },
  writing: {
    palmRejection: true,
    stylusOnly: false,
    stylusDefaultMode: 'annotate',
    penColor: '#1d4ed8',
    penWidth: 2.2,
    highlighterColor: '#facc15',
    highlighterWidth: 16,
  },
  shortcuts: { ...DEFAULT_SHORTCUTS },
  webllmModel: '',
  aiEnabled: false,
  aiDefaultOffMigrated: true,
  useWebLLM: false,
  useTransformersEmbeddings: false,
  customMlcModels: [],
  cloudByok: {
    enabled: false,
    provider: 'openai',
    endpoint: '',
    apiKey: '',
    model: '',
  },
  explanationDepth: 3,
  socraticMode: false,
  ragScope: 'document',
};

interface LexiconDB extends DBSchema {
  documents: {
    key: string;
    value: LexiconDocument;
    indexes: { 'by-folder': string; 'by-opened': number };
  };
  pdfBlobs: {
    key: string;
    value: PdfBlobRecord;
  };
  pageTexts: {
    key: string;
    value: PageTextRecord;
    indexes: { 'by-doc': string };
  };
  highlights: {
    key: string;
    value: HighlightRecord;
    indexes: { 'by-doc': string };
  };
  focusPins: {
    key: string;
    value: FocusPinRecord;
    indexes: { 'by-doc': string };
  };
  inkStrokes: {
    key: string;
    value: InkStrokeRecord;
    indexes: { 'by-doc': string };
  };
  cornellNotes: {
    key: string;
    value: CornellNoteRecord;
  };
  flashcards: {
    key: string;
    value: FlashcardRecord;
    indexes: { 'by-doc': string; 'by-due': number };
  };
  mcqs: {
    key: string;
    value: MCQQuestion;
    indexes: { 'by-doc': string };
  };
  chatMessages: {
    key: string;
    value: ChatMessageRecord;
    indexes: { 'by-scope': string };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<LexiconDB>> | null = null;

export function getLexiconDB(): Promise<IDBPDatabase<LexiconDB>> {
  if (!dbPromise) {
    dbPromise = openDB<LexiconDB>('lexicon-local-workspace-v1', 5, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const docStore = db.createObjectStore('documents', { keyPath: 'id' });
          docStore.createIndex('by-folder', 'folder');
          docStore.createIndex('by-opened', 'lastOpenedAt');
        }
        if (!db.objectStoreNames.contains('pdfBlobs')) {
          db.createObjectStore('pdfBlobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pageTexts')) {
          const ptStore = db.createObjectStore('pageTexts', { keyPath: 'key' });
          ptStore.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const hlStore = db.createObjectStore('highlights', { keyPath: 'id' });
          hlStore.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('focusPins')) {
          const fpStore = db.createObjectStore('focusPins', { keyPath: 'id' });
          fpStore.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('inkStrokes')) {
          const inkStore = db.createObjectStore('inkStrokes', { keyPath: 'id' });
          inkStore.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('cornellNotes')) {
          db.createObjectStore('cornellNotes', { keyPath: 'docId' });
        }
        if (!db.objectStoreNames.contains('flashcards')) {
          const fcStore = db.createObjectStore('flashcards', { keyPath: 'id' });
          fcStore.createIndex('by-doc', 'docId');
          fcStore.createIndex('by-due', 'dueDate');
        }
        if (!db.objectStoreNames.contains('mcqs')) {
          const mcqStore = db.createObjectStore('mcqs', { keyPath: 'id' });
          mcqStore.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('chatMessages')) {
          const chatStore = db.createObjectStore('chatMessages', { keyPath: 'id' });
          chatStore.createIndex('by-scope', 'scopeKey');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Helper to format logical study page label (skips front-matter cover/acknowledgements/TOC).
 */
export function getStudyPageInfo(
  doc: LexiconDocument | null,
  pdfPage: number
): { label: string; isFrontMatter: boolean; studyNum: number | null; totalStudyPages: number } {
  if (!doc) {
    return { label: String(pdfPage), isFrontMatter: false, studyNum: pdfPage, totalStudyPages: 0 };
  }
  const offset = doc.pageOffset ?? 0;
  const totalStudyPages = doc.studyPageCount ?? Math.max(1, doc.pageCount - offset);
  // O(1) indexed access (falls back to find only if pages array is sparse)
  const direct = doc.pages[pdfPage - 1];
  const pageData =
    direct && direct.page === pdfPage ? direct : doc.pages.find((p) => p.page === pdfPage);
  if (pageData?.isFrontMatter) {
    const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
    return {
      label: roman[pdfPage - 1] ?? `FM${pdfPage}`,
      isFrontMatter: true,
      studyNum: null,
      totalStudyPages,
    };
  }
  const studyNum = pageData?.studyPageNumber ?? Math.max(1, pdfPage - offset);
  return {
    label: String(studyNum),
    isFrontMatter: false,
    studyNum,
    totalStudyPages,
  };
}

export function resolveStudyPageToPdfPage(doc: LexiconDocument, studyPageNum: number): number {
  const offset = doc.pageOffset ?? 0;
  const guessIdx = studyPageNum + offset - 1;
  const direct = doc.pages[guessIdx];
  if (direct && !direct.isFrontMatter && direct.studyPageNumber === studyPageNum) {
    return direct.page;
  }
  const match = doc.pages.find((p) => !p.isFrontMatter && p.studyPageNumber === studyPageNum);
  if (match) return match.page;
  return Math.max(1, Math.min(doc.pageCount, studyPageNum + offset));
}

/**
 * Computes content-addressable SHA-256 hex digest completely in-browser.
 */
export async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Memory-safe content fingerprint for arbitrarily large PDF files (100 MB - 1 GB+).
 * Never reads the entire file into JS RAM for files larger than 16 MB; hashes
 * exact byte length + head, middle, and tail 1 MB slices instead.
 */
export async function computeFileFingerprint(source: Blob | ArrayBuffer): Promise<string> {
  const CHUNK_LIMIT = 16 * 1024 * 1024; // 16 MB
  if (source instanceof ArrayBuffer) {
    if (source.byteLength <= CHUNK_LIMIT) {
      return computeSha256(source);
    }
    return computeFileFingerprint(new Blob([source], { type: 'application/pdf' }));
  }

  if (source.size <= CHUNK_LIMIT) {
    const buf = await source.arrayBuffer();
    return computeSha256(buf);
  }

  const sampleSize = 1024 * 1024; // 1 MB per sample
  const midStart = Math.max(0, Math.floor(source.size / 2 - sampleSize / 2));
  const tailStart = Math.max(0, source.size - sampleSize);
  const [headBuf, midBuf, tailBuf] = await Promise.all([
    source.slice(0, sampleSize).arrayBuffer(),
    source.slice(midStart, midStart + sampleSize).arrayBuffer(),
    source.slice(tailStart, source.size).arrayBuffer(),
  ]);

  const sizeHeader = new TextEncoder().encode(`lexicon-blob-v1:${source.size}:`);
  const combined = new Uint8Array(
    sizeHeader.byteLength + headBuf.byteLength + midBuf.byteLength + tailBuf.byteLength
  );
  let offset = 0;
  combined.set(sizeHeader, offset);
  offset += sizeHeader.byteLength;
  combined.set(new Uint8Array(headBuf), offset);
  offset += headBuf.byteLength;
  combined.set(new Uint8Array(midBuf), offset);
  offset += midBuf.byteLength;
  combined.set(new Uint8Array(tailBuf), offset);

  return computeSha256(combined.buffer);
}

/**
 * SuperMemo-2 (SM-2) spaced repetition scheduler.
 * rating: 0 = Again (q=1), 1 = Hard (q=3), 2 = Good (q=4), 3 = Easy (q=5)
 */
export function calculateSM2(
  card: Pick<FlashcardRecord, 'interval' | 'repetitions' | 'easeFactor'>,
  rating: SrsRating
): { interval: number; repetitions: number; easeFactor: number; dueDate: number } {
  const qualityMap: Record<SrsRating, number> = { 0: 1, 1: 3, 2: 4, 3: 5 };
  const q = qualityMap[rating];

  let repetitions = card.repetitions;
  let interval = card.interval;
  let easeFactor = card.easeFactor;

  if (q < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = rating === 3 ? 6 : 4;
    } else {
      const multiplier = rating === 1 ? 1.2 : rating === 3 ? easeFactor * 1.3 : easeFactor;
      interval = Math.max(1, Math.round(interval * multiplier));
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  easeFactor = Math.round(easeFactor * 100) / 100;

  const now = Date.now();
  const dueDate =
    rating === 0
      ? now + 10 * 60 * 1000 // 10 minutes for Again
      : now + interval * 24 * 60 * 60 * 1000;

  return { interval, repetitions, easeFactor, dueDate };
}

export function formatIntervalLabel(
  card: Pick<FlashcardRecord, 'interval' | 'repetitions' | 'easeFactor'>,
  rating: SrsRating
): string {
  if (rating === 0) return '10m';
  const next = calculateSM2(card, rating);
  if (next.interval < 30) return `${next.interval}d`;
  const months = (next.interval / 30).toFixed(1).replace(/\.0$/, '');
  return `${months}mo`;
}

// CRUD helpers (binary PDF blobs are stored separately from lightweight document metadata)
export async function getAllDocuments(): Promise<LexiconDocument[]> {
  const db = await getLexiconDB();
  const docs = await db.getAll('documents');
  const cleanDocs: LexiconDocument[] = [];

  for (const doc of docs) {
    if (doc.pdfData) {
      // One-time transparent migration from inline ArrayBuffer to disk-backed Blob store
      const existingBlob = await db.get('pdfBlobs', doc.id);
      if (!existingBlob) {
        await db.put('pdfBlobs', {
          id: doc.id,
          blob: new Blob([doc.pdfData], { type: 'application/pdf' }),
        });
      }
      const { pdfData: _legacyBuffer, ...lightDoc } = doc;
      await db.put('documents', lightDoc);
      cleanDocs.push(lightDoc);
    } else {
      cleanDocs.push(doc);
    }
  }

  return cleanDocs.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
}

export async function savePdfBlob(docId: string, source: Blob | ArrayBuffer): Promise<void> {
  const blob =
    source instanceof Blob ? source : new Blob([source], { type: 'application/pdf' });
  requestPersistentStorage().catch(() => {});

  // Prefer OPFS for disk-backed streaming storage (avoids IndexedDB blob transaction spikes on 100 MB+ files)
  const storedInOpfs = await writePdfToOpfs(docId, blob);
  if (storedInOpfs) {
    const db = await getLexiconDB();
    await db.delete('pdfBlobs', docId).catch(() => {});
    return;
  }

  // Fallback to IndexedDB Blob store (e.g. restricted/private browser sessions)
  const db = await getLexiconDB();
  await db.put('pdfBlobs', { id: docId, blob });
}

export async function getPdfBlob(docId: string): Promise<Blob | null> {
  // 1. Fast path: zero-copy OPFS File handle
  const opfsFile = await readPdfFromOpfs(docId);
  if (opfsFile) return opfsFile;

  // 2. IndexedDB Blob store fallback
  const db = await getLexiconDB();
  const rec = await db.get('pdfBlobs', docId);
  if (rec?.blob) return rec.blob;

  // 3. Legacy inline pdfData migration fallback
  const doc = await db.get('documents', docId);
  if (doc?.pdfData) {
    const blob = new Blob([doc.pdfData], { type: 'application/pdf' });
    await savePdfBlob(docId, blob);
    const { pdfData: _legacyBuffer, ...lightDoc } = doc;
    await db.put('documents', lightDoc);
    return blob;
  }
  return null;
}

export async function savePageTextBatch(docId: string, pages: PageTextData[]): Promise<void> {
  if (pages.length === 0) return;
  const db = await getLexiconDB();
  const tx = db.transaction('pageTexts', 'readwrite');
  for (const p of pages) {
    await tx.store.put({
      key: `${docId}:${p.page}`,
      docId,
      page: p.page,
      width: p.width,
      height: p.height,
      fullText: p.fullText,
      paragraphs: p.paragraphs,
    });
  }
  await tx.done;
}

export async function getPageText(docId: string, page: number): Promise<PageTextRecord | null> {
  const db = await getLexiconDB();
  return (await db.get('pageTexts', `${docId}:${page}`)) ?? null;
}

export async function getPageTextsByDoc(docId: string): Promise<PageTextRecord[]> {
  const db = await getLexiconDB();
  return db.getAllFromIndex('pageTexts', 'by-doc', docId);
}

export async function getAllPageTexts(): Promise<PageTextRecord[]> {
  const db = await getLexiconDB();
  return db.getAll('pageTexts');
}

export async function getIndexedPageNumbers(docId: string): Promise<Set<number>> {
  const db = await getLexiconDB();
  const set = new Set<number>();
  const tx = db.transaction('pageTexts', 'readonly');
  const index = tx.store.index('by-doc');
  let cursor = await index.openKeyCursor(docId);
  while (cursor) {
    const keyStr = String(cursor.primaryKey);
    const sep = keyStr.lastIndexOf(':');
    if (sep >= 0) {
      const pNum = parseInt(keyStr.slice(sep + 1), 10);
      if (!Number.isNaN(pNum)) set.add(pNum);
    }
    cursor = await cursor.continue();
  }
  return set;
}

export async function saveDocument(doc: LexiconDocument): Promise<void> {
  const db = await getLexiconDB();
  if (doc.pdfData) {
    await savePdfBlob(doc.id, doc.pdfData);
    const { pdfData: _stripped, ...lightDoc } = doc;
    await db.put('documents', lightDoc);
    return;
  }
  await db.put('documents', doc);
}

export async function updateDocumentMeta(
  docId: string,
  patch: Partial<
    Pick<
      LexiconDocument,
      | 'lastPage'
      | 'lastOpenedAt'
      | 'toc'
      | 'title'
      | 'concepts'
      | 'indexedPageCount'
      | 'indexingComplete'
      | 'pages'
      | 'folder'
    >
  >
): Promise<void> {
  const db = await getLexiconDB();
  const existing = await db.get('documents', docId);
  if (!existing) return;
  await db.put('documents', { ...existing, ...patch });
}

export async function deleteDocument(docId: string): Promise<void> {
  const db = await getLexiconDB();
  const tx = db.transaction(
    [
      'documents',
      'pdfBlobs',
      'cornellNotes',
      'pageTexts',
      'highlights',
      'focusPins',
      'inkStrokes',
      'flashcards',
      'mcqs',
    ],
    'readwrite'
  );

  tx.objectStore('documents').delete(docId);
  tx.objectStore('pdfBlobs').delete(docId);
  tx.objectStore('cornellNotes').delete(docId);

  const indexedStores = [
    'pageTexts',
    'highlights',
    'focusPins',
    'inkStrokes',
    'flashcards',
    'mcqs',
  ] as const;

  for (const storeName of indexedStores) {
    let cursor = await tx.objectStore(storeName).index('by-doc').openCursor(docId);
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
  }

  await tx.done;
  await deletePdfFromOpfs(docId);
}

export async function getAllHighlights(): Promise<HighlightRecord[]> {
  const db = await getLexiconDB();
  return db.getAll('highlights');
}

export async function getHighlightsByDoc(docId: string): Promise<HighlightRecord[]> {
  const db = await getLexiconDB();
  const items = await db.getAllFromIndex('highlights', 'by-doc', docId);
  return items.sort((a, b) => a.page - b.page || b.createdAt - a.createdAt);
}

export async function saveHighlight(hl: HighlightRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('highlights', hl);
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('highlights', id);
}

export async function getAllFocusPins(): Promise<FocusPinRecord[]> {
  const db = await getLexiconDB();
  return db.getAll('focusPins');
}

export async function getFocusPinsByDoc(docId: string): Promise<FocusPinRecord[]> {
  const db = await getLexiconDB();
  const items = await db.getAllFromIndex('focusPins', 'by-doc', docId);
  return items.sort((a, b) => a.page - b.page || b.createdAt - a.createdAt);
}

export async function saveFocusPin(pin: FocusPinRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('focusPins', pin);
}

export async function deleteFocusPin(id: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('focusPins', id);
}

export async function getInkStrokesByDoc(docId: string): Promise<InkStrokeRecord[]> {
  const db = await getLexiconDB();
  const items = await db.getAllFromIndex('inkStrokes', 'by-doc', docId);
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getAllInkStrokes(): Promise<InkStrokeRecord[]> {
  const db = await getLexiconDB();
  return db.getAll('inkStrokes');
}

export async function saveInkStroke(stroke: InkStrokeRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('inkStrokes', stroke);
}

export async function deleteInkStroke(id: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('inkStrokes', id);
}

export async function clearInkStrokesOnPage(docId: string, page: number): Promise<void> {
  const db = await getLexiconDB();
  const items = await db.getAllFromIndex('inkStrokes', 'by-doc', docId);
  for (const item of items) {
    if (item.page === page) {
      await db.delete('inkStrokes', item.id);
    }
  }
}

export async function getCornellNote(docId: string): Promise<CornellNoteRecord> {
  const db = await getLexiconDB();
  const existing = await db.get('cornellNotes', docId);
  return (
    existing ?? {
      docId,
      cues: '',
      body: '',
      summary: '',
      updatedAt: Date.now(),
    }
  );
}

export async function saveCornellNote(note: CornellNoteRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('cornellNotes', note);
}

export async function getAllFlashcards(): Promise<FlashcardRecord[]> {
  const db = await getLexiconDB();
  const cards = await db.getAll('flashcards');
  return cards.sort((a, b) => a.dueDate - b.dueDate);
}

export async function getFlashcardsByDoc(docId: string): Promise<FlashcardRecord[]> {
  const db = await getLexiconDB();
  const cards = await db.getAllFromIndex('flashcards', 'by-doc', docId);
  return cards.sort((a, b) => a.dueDate - b.dueDate);
}

export async function saveFlashcard(card: FlashcardRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('flashcards', card);
}

export async function deleteFlashcard(id: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('flashcards', id);
}

export async function getMCQsByDoc(docId: string): Promise<MCQQuestion[]> {
  const db = await getLexiconDB();
  const items = await db.getAllFromIndex('mcqs', 'by-doc', docId);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveMCQ(mcq: MCQQuestion): Promise<void> {
  const db = await getLexiconDB();
  await db.put('mcqs', mcq);
}

export async function deleteMCQ(id: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('mcqs', id);
}

export async function getChatMessages(scopeKey: string): Promise<ChatMessageRecord[]> {
  const db = await getLexiconDB();
  const msgs = await db.getAllFromIndex('chatMessages', 'by-scope', scopeKey);
  return msgs.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveChatMessage(msg: ChatMessageRecord): Promise<void> {
  const db = await getLexiconDB();
  await db.put('chatMessages', msg);
}

export async function clearChatMessages(scopeKey: string): Promise<void> {
  const db = await getLexiconDB();
  const msgs = await db.getAllFromIndex('chatMessages', 'by-scope', scopeKey);
  for (const m of msgs) await db.delete('chatMessages', m.id);
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await getLexiconDB();
  const saved = await db.get('settings', 'global');
  if (!saved) return DEFAULT_SETTINGS;

  const needsAiDefaultMigration = !saved.aiDefaultOffMigrated;
  const derivedPageTheme: PageTheme =
    saved.pageTheme ??
    (saved.theme === 'true-black-oled'
      ? 'oled-night'
      : saved.theme === 'warm-paper'
      ? 'warm-sepia'
      : 'crisp-white');
  const merged: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...saved,
    pageTheme: derivedPageTheme,
    toolbarPosition: saved.toolbarPosition === 'floating' ? 'floating' : 'fixed',
    aiEnabled: needsAiDefaultMigration ? false : Boolean(saved.aiEnabled),
    aiDefaultOffMigrated: true,
    pageCrop: { ...DEFAULT_SETTINGS.pageCrop, ...(saved.pageCrop ?? {}) },
    writing: { ...DEFAULT_SETTINGS.writing, ...(saved.writing ?? {}) },
    shortcuts: { ...DEFAULT_SHORTCUTS, ...(saved.shortcuts ?? {}) },
    customMlcModels: Array.isArray(saved.customMlcModels) ? saved.customMlcModels : [],
    cloudByok: { ...DEFAULT_SETTINGS.cloudByok, ...saved.cloudByok },
  };
  if (needsAiDefaultMigration) {
    await db.put('settings', merged).catch(() => {});
  }
  return merged;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getLexiconDB();
  await db.put('settings', { ...settings, aiDefaultOffMigrated: true });
}

export interface TagUsageSummary {
  tag: string;
  key: string; // lowercase canonical key
  highlights: number;
  flashcards: number;
  pins: number;
  total: number;
}

export interface TagMutationResult {
  highlightsUpdated: number;
  flashcardsUpdated: number;
  pinsUpdated: number;
}

function dedupeTags(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const clean = normalizeTag(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export async function getAllTagUsage(): Promise<TagUsageSummary[]> {
  const [highlights, flashcards, pins] = await Promise.all([
    getAllHighlights(),
    getAllFlashcards(),
    getAllFocusPins(),
  ]);
  const map = new Map<string, TagUsageSummary>();
  const bump = (raw: string, bucket: 'highlights' | 'flashcards' | 'pins') => {
    const clean = normalizeTag(raw);
    if (!clean) return;
    const key = clean.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = { tag: clean, key, highlights: 0, flashcards: 0, pins: 0, total: 0 };
      map.set(key, entry);
    }
    entry[bucket] += 1;
    entry.total += 1;
  };
  for (const h of highlights) {
    for (const t of dedupeTags(h.tags ?? [])) bump(t, 'highlights');
  }
  for (const c of flashcards) {
    for (const t of dedupeTags(c.tags ?? [])) bump(t, 'flashcards');
  }
  for (const p of pins) {
    for (const t of dedupeTags(p.tags ?? [])) bump(t, 'pins');
  }
  return Array.from(map.values()).sort((a, b) => a.tag.localeCompare(b.tag));
}

async function rewriteTagsGlobally(
  transform: (tags: string[]) => string[] | null
): Promise<TagMutationResult> {
  const db = await getLexiconDB();
  const tx = db.transaction(['highlights', 'flashcards', 'focusPins'], 'readwrite');
  const hlStore = tx.objectStore('highlights');
  const fcStore = tx.objectStore('flashcards');
  const pinStore = tx.objectStore('focusPins');

  const [highlights, flashcards, pins] = await Promise.all([
    hlStore.getAll(),
    fcStore.getAll(),
    pinStore.getAll(),
  ]);

  let highlightsUpdated = 0;
  let flashcardsUpdated = 0;
  let pinsUpdated = 0;

  for (const h of highlights) {
    if (!h.tags || h.tags.length === 0) continue;
    const next = transform(h.tags);
    if (next !== null) {
      await hlStore.put({ ...h, tags: next });
      highlightsUpdated += 1;
    }
  }
  for (const c of flashcards) {
    if (!c.tags || c.tags.length === 0) continue;
    const next = transform(c.tags);
    if (next !== null) {
      await fcStore.put({ ...c, tags: next });
      flashcardsUpdated += 1;
    }
  }
  for (const p of pins) {
    if (!p.tags || p.tags.length === 0) continue;
    const next = transform(p.tags);
    if (next !== null) {
      await pinStore.put({ ...p, tags: next });
      pinsUpdated += 1;
    }
  }

  await tx.done;
  return { highlightsUpdated, flashcardsUpdated, pinsUpdated };
}

export async function renameTagGlobally(
  fromTag: string,
  toTag: string
): Promise<TagMutationResult> {
  const fromKey = normalizeTag(fromTag).toLowerCase();
  const cleanTo = normalizeTag(toTag);
  if (!fromKey || !cleanTo) {
    return { highlightsUpdated: 0, flashcardsUpdated: 0, pinsUpdated: 0 };
  }
  return rewriteTagsGlobally((tags) => {
    let changed = false;
    const mapped = tags.map((t) => {
      if (normalizeTag(t).toLowerCase() === fromKey) {
        if (t !== cleanTo) changed = true;
        return cleanTo;
      }
      return t;
    });
    if (!changed) return null;
    return dedupeTags(mapped);
  });
}

export async function mergeTagsGlobally(
  sourceTags: string[],
  targetTag: string
): Promise<TagMutationResult> {
  const cleanTarget = normalizeTag(targetTag);
  const sourceKeys = new Set(
    sourceTags.map((t) => normalizeTag(t).toLowerCase()).filter(Boolean)
  );
  if (!cleanTarget || sourceKeys.size === 0) {
    return { highlightsUpdated: 0, flashcardsUpdated: 0, pinsUpdated: 0 };
  }
  return rewriteTagsGlobally((tags) => {
    let matched = false;
    const mapped = tags.map((t) => {
      if (sourceKeys.has(normalizeTag(t).toLowerCase())) {
        matched = true;
        return cleanTarget;
      }
      return t;
    });
    if (!matched) return null;
    return dedupeTags(mapped);
  });
}

export async function deleteTagGlobally(tagToDelete: string): Promise<TagMutationResult> {
  const targetKey = normalizeTag(tagToDelete).toLowerCase();
  if (!targetKey) {
    return { highlightsUpdated: 0, flashcardsUpdated: 0, pinsUpdated: 0 };
  }
  return rewriteTagsGlobally((tags) => {
    const filtered = tags.filter((t) => normalizeTag(t).toLowerCase() !== targetKey);
    if (filtered.length === tags.length) return null;
    return filtered;
  });
}

function normalizeDeckKey(raw?: string): string {
  if (!raw) return '';
  return raw
    .split('::')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('::');
}

export async function renameDeckGlobally(oldPath: string, newPath: string): Promise<number> {
  const from = normalizeDeckKey(oldPath);
  const to = normalizeDeckKey(newPath);
  if (!from || !to) return 0;
  const fromLower = from.toLowerCase();
  const db = await getLexiconDB();
  const tx = db.transaction('flashcards', 'readwrite');
  const all = await tx.store.getAll();
  let updated = 0;
  for (const card of all) {
    const cur = normalizeDeckKey(card.deck);
    if (!cur) continue;
    const curLower = cur.toLowerCase();
    if (curLower === fromLower) {
      if (card.deck !== to) {
        await tx.store.put({ ...card, deck: to });
        updated += 1;
      }
    } else if (curLower.startsWith(`${fromLower}::`)) {
      const nextDeck = `${to}${cur.slice(from.length)}`;
      if (card.deck !== nextDeck) {
        await tx.store.put({ ...card, deck: nextDeck });
        updated += 1;
      }
    }
  }
  await tx.done;
  return updated;
}

export async function deleteDeckGlobally(deckPath: string): Promise<number> {
  const target = normalizeDeckKey(deckPath);
  if (!target) return 0;
  const targetLower = target.toLowerCase();
  const parts = target.split('::');
  const fallbackParent = parts.length > 1 ? parts.slice(0, -1).join('::') : '';
  const db = await getLexiconDB();
  const tx = db.transaction('flashcards', 'readwrite');
  const all = await tx.store.getAll();
  let updated = 0;
  for (const card of all) {
    const cur = normalizeDeckKey(card.deck);
    if (!cur) continue;
    const curLower = cur.toLowerCase();
    if (curLower === targetLower || curLower.startsWith(`${targetLower}::`)) {
      await tx.store.put({ ...card, deck: fallbackParent || undefined });
      updated += 1;
    }
  }
  await tx.done;
  return updated;
}
