import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type AppTheme = 'high-contrast-light' | 'true-black-oled' | 'warm-paper';
export type ReaderMode = 'continuous' | 'single';
export type RagScope = 'page' | 'document' | 'folder';
export type HighlightColor = 'yellow' | 'cyan' | 'magenta' | 'lime';
export type StudyTag = 'quiz' | 'cards' | 'table' | 'image-occlusion' | 'summary';
export type SrsRating = 0 | 1 | 2 | 3; // 0: Again, 1: Hard, 2: Good, 3: Easy

export const ALL_STUDY_TAGS: StudyTag[] = [
  'quiz',
  'cards',
  'table',
  'image-occlusion',
  'summary',
];

export const STUDY_TAG_LABELS: Record<StudyTag, string> = {
  quiz: 'Quiz',
  cards: 'Cards',
  table: 'Table',
  'image-occlusion': 'Occlusion',
  summary: 'Summary',
};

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

export interface FocusPinRecord {
  id: string;
  docId: string;
  kind: 'topic' | 'zone' | 'outline' | 'passage' | 'table' | 'image-occlusion';
  label: string;
  text: string;
  page: number;
  bbox?: NormalizedRect;
  tags?: StudyTag[];
  imageDataUrl?: string; // cropped figure/table snapshot for Image Occlusion / Table cards
  occlusionRects?: NormalizedRect[]; // normalized mask boxes inside imageDataUrl (0..1)
  createdAt: number;
}

export interface ConceptNode {
  id: string;
  label: string;
  weight: number;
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
  id: string; // SHA-256 hex digest
  title: string;
  fileName: string;
  folder: string;
  pageCount: number;
  pageOffset?: number; // number of front-matter pages before Study Page 1
  studyPageCount?: number; // number of actual study pages excluding front matter
  sizeBytes: number;
  addedAt: number;
  lastOpenedAt: number;
  lastPage: number;
  pdfData: ArrayBuffer;
  toc: TocItem[];
  pages: PageTextData[];
  concepts: ConceptGraphData;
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

export interface FlashcardRecord {
  id: string;
  docId: string;
  page: number;
  type: 'cloze' | 'qa' | 'table' | 'image-occlusion';
  front: string;
  back: string;
  sourceQuote: string;
  bbox?: NormalizedRect;
  imageDataUrl?: string;
  occlusionRects?: NormalizedRect[];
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
  seamless: boolean; // remove page gaps so document flows continuously
}

export interface WritingConfig {
  palmRejection: boolean;
  stylusOnly: boolean;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
}

export interface AppSettings {
  id: 'global';
  theme: AppTheme;
  readerMode: ReaderMode;
  zoom: number;
  fitToWidth: boolean;
  pageCrop: PageCropConfig;
  writing: WritingConfig;
  webllmModel: string;
  aiEnabled: boolean;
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
  readerMode: 'continuous',
  zoom: 1.0,
  fitToWidth: false,
  pageCrop: {
    enabled: false,
    top: 0.08,
    bottom: 0.08,
    seamless: true,
  },
  writing: {
    palmRejection: true,
    stylusOnly: false,
    penColor: '#1d4ed8',
    penWidth: 2.2,
    highlighterColor: '#facc15',
    highlighterWidth: 16,
  },
  webllmModel: '',
  aiEnabled: true,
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
    dbPromise = openDB<LexiconDB>('lexicon-local-workspace-v1', 3, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const docStore = db.createObjectStore('documents', { keyPath: 'id' });
          docStore.createIndex('by-folder', 'folder');
          docStore.createIndex('by-opened', 'lastOpenedAt');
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
  const pageData = doc.pages.find((p) => p.page === pdfPage);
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
  const match = doc.pages.find((p) => !p.isFrontMatter && p.studyPageNumber === studyPageNum);
  if (match) return match.page;
  const offset = doc.pageOffset ?? 0;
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

// CRUD helpers
export async function getAllDocuments(): Promise<LexiconDocument[]> {
  const db = await getLexiconDB();
  const docs = await db.getAll('documents');
  return docs.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
}

export async function saveDocument(doc: LexiconDocument): Promise<void> {
  const db = await getLexiconDB();
  await db.put('documents', doc);
}

export async function deleteDocument(docId: string): Promise<void> {
  const db = await getLexiconDB();
  await db.delete('documents', docId);
  await db.delete('cornellNotes', docId);
  const hls = await db.getAllFromIndex('highlights', 'by-doc', docId);
  for (const h of hls) await db.delete('highlights', h.id);
  const pins = await db.getAllFromIndex('focusPins', 'by-doc', docId);
  for (const p of pins) await db.delete('focusPins', p.id);
  const strokes = await db.getAllFromIndex('inkStrokes', 'by-doc', docId);
  for (const s of strokes) await db.delete('inkStrokes', s.id);
  const fcs = await db.getAllFromIndex('flashcards', 'by-doc', docId);
  for (const f of fcs) await db.delete('flashcards', f.id);
  const mcqs = await db.getAllFromIndex('mcqs', 'by-doc', docId);
  for (const m of mcqs) await db.delete('mcqs', m.id);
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
  return saved
    ? {
        ...DEFAULT_SETTINGS,
        ...saved,
        pageCrop: { ...DEFAULT_SETTINGS.pageCrop, ...(saved.pageCrop ?? {}) },
        writing: { ...DEFAULT_SETTINGS.writing, ...(saved.writing ?? {}) },
        customMlcModels: Array.isArray(saved.customMlcModels) ? saved.customMlcModels : [],
        cloudByok: { ...DEFAULT_SETTINGS.cloudByok, ...saved.cloudByok },
      }
    : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getLexiconDB();
  await db.put('settings', settings);
}
