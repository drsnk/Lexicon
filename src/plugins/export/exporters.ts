import {
  getAllFlashcards,
  getAllFocusPins,
  getAllHighlights,
  getAllInkStrokes,
  getStudyPageInfo,
  saveFlashcard,
  saveFocusPin,
  saveHighlight,
  saveInkStroke,
  type FlashcardRecord,
  type FocusPinRecord,
  type HighlightRecord,
  type InkStrokeRecord,
  type LexiconDocument,
} from '../../db/schema';
import {
  exportBookmarksStore,
  importBookmarksStore,
  type DocBookmarkStore,
} from '../bookmarks/storage';
import { addSavedDeck, loadSavedDecks, normalizeDeckPath } from '../../utils/deckUtils';
import {
  getCustomMedicalEntries,
  importCustomMedicalEntries,
  type MedicalDictionaryEntry,
} from '../../utils/medicalLookup';
import {
  getSavedGlossaryItems,
  toggleSavedGlossaryItem,
  isTermInGlossary,
  type SavedGlossaryItem,
} from '../../utils/savedGlossary';
import {
  importMarginNotes,
  loadAllMarginNotes,
  type MarginNote,
} from '../../features/reader/marginNotes';
import {
  loadCardStatusStore,
  saveCardStatusStore,
  type CardStatusStore,
} from '../../features/study/cardStatus';

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileName(raw: string): string {
  return raw.replace(/[^a-z0-9\-_]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'lexicon';
}

export function exportDocHighlightsToMarkdown(
  doc: LexiconDocument,
  highlights: HighlightRecord[],
  focusPins: FocusPinRecord[]
): void {
  const lines: string[] = [`# ${doc.title}`, ''];
  const sortedHl = [...highlights].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
  const sortedPins = [...focusPins].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);

  if (sortedHl.length > 0) {
    lines.push('## Highlights', '');
    for (const h of sortedHl) {
      const pLabel = getStudyPageInfo(doc, h.page).label;
      const tags = (h.tags ?? []).map((t) => `#${t}`).join(' ');
      lines.push(`> ${h.text.replace(/\n+/g, '\n> ')}  `);
      lines.push(`> — *p. ${pLabel}* (${h.color})${tags ? ` ${tags}` : ''}`);
      if (h.note.trim()) {
        lines.push('', `**Note:** ${h.note.trim()}`);
      }
      lines.push('');
    }
  }

  if (sortedPins.length > 0) {
    lines.push('## Saved Selections', '');
    for (const p of sortedPins) {
      const pLabel = getStudyPageInfo(doc, p.page).label;
      const tags = (p.tags ?? []).map((t) => `#${t}`).join(' ');
      lines.push(`- **${p.label || p.kind}** (*p. ${pLabel}*)${tags ? ` ${tags}` : ''}`);
      if (p.text.trim()) {
        lines.push(`  ${p.text.trim().replace(/\n+/g, '\n  ')}`);
      }
    }
    lines.push('');
  }

  triggerDownload(
    `${safeFileName(doc.title)}_notes.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
}

function escapeTsv(value: string): string {
  return value.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
}

export function exportFlashcardsToAnkiTsv(
  cards: FlashcardRecord[],
  documents: LexiconDocument[],
  fileBase = 'lexicon_flashcards'
): void {
  const docMap = new Map(documents.map((d) => [d.id, d]));
  const rows: string[] = [];
  for (const c of cards) {
    const doc = docMap.get(c.docId);
    const pLabel = doc ? getStudyPageInfo(doc, c.page).label : String(c.page);
    const frontText = c.front || c.sourceQuote || '';
    const occlusionNote =
      c.type === 'image-occlusion' && c.occlusionLabels?.length
        ? `\n[Occlusion labels: ${c.occlusionLabels.filter(Boolean).join(', ')}]`
        : '';
    const front = escapeTsv(frontText);
    const backMeta = doc ? `${doc.title} (p. ${pLabel})` : `p. ${pLabel}`;
    const back = escapeTsv(
      `${c.back || ''}${occlusionNote}${c.back || occlusionNote ? '\n' : ''}${backMeta}`
    );
    const tagList = (c.tags ?? []).map((t) => t.replace(/\s+/g, '_'));
    if (c.type === 'cloze') tagList.push('type::cloze');
    if (c.type === 'image-occlusion') tagList.push('type::occlusion');
    const cleanDeck = normalizeDeckPath(c.deck);
    if (cleanDeck) {
      tagList.push(`deck::${cleanDeck.replace(/\s+/g, '_')}`);
    }
    const tags = tagList.join(' ');
    rows.push(`${front}\t${back}\t${tags}`);
  }
  triggerDownload(
    `${safeFileName(fileBase)}_anki.tsv`,
    rows.join('\n'),
    'text/tab-separated-values;charset=utf-8'
  );
}

interface WorkspaceBackup {
  version: 2;
  exportedAt: string;
  highlights: HighlightRecord[];
  focusPins: FocusPinRecord[];
  flashcards: FlashcardRecord[];
  inkStrokes?: InkStrokeRecord[];
  bookmarks: Record<string, DocBookmarkStore>;
  decks?: string[];
  customDictionary?: MedicalDictionaryEntry[];
  savedGlossary?: SavedGlossaryItem[];
  marginNotes?: MarginNote[];
  cardStatus?: CardStatusStore;
}

export async function exportWorkspaceBackupJson(): Promise<void> {
  const [highlights, focusPins, flashcards, inkStrokes] = await Promise.all([
    getAllHighlights(),
    getAllFocusPins(),
    getAllFlashcards(),
    getAllInkStrokes(),
  ]);
  const backup: WorkspaceBackup = {
    version: 2,
    exportedAt: new Date().toISOString(),
    highlights,
    focusPins,
    flashcards,
    inkStrokes,
    bookmarks: exportBookmarksStore(),
    decks: loadSavedDecks(),
    customDictionary: getCustomMedicalEntries(),
    savedGlossary: getSavedGlossaryItems(),
    marginNotes: loadAllMarginNotes(),
    cardStatus: loadCardStatusStore(),
  };
  triggerDownload(
    `lexicon_backup_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(backup),
    'application/json;charset=utf-8'
  );
}

export async function restoreWorkspaceBackupJson(
  file: File
): Promise<{ highlights: number; pins: number; cards: number; strokes: number }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<WorkspaceBackup>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file.');
  }

  let hlCount = 0;
  if (Array.isArray(parsed.highlights)) {
    for (const h of parsed.highlights) {
      if (h?.id && h?.docId) {
        await saveHighlight(h);
        hlCount += 1;
      }
    }
  }

  let pinCount = 0;
  if (Array.isArray(parsed.focusPins)) {
    for (const p of parsed.focusPins) {
      if (p?.id && p?.docId) {
        await saveFocusPin(p);
        pinCount += 1;
      }
    }
  }

  let cardCount = 0;
  if (Array.isArray(parsed.flashcards)) {
    for (const c of parsed.flashcards) {
      if (c?.id && c?.docId) {
        await saveFlashcard(c);
        cardCount += 1;
      }
    }
  }

  let strokeCount = 0;
  if (Array.isArray(parsed.inkStrokes)) {
    for (const s of parsed.inkStrokes) {
      if (s?.id && s?.docId) {
        await saveInkStroke(s);
        strokeCount += 1;
      }
    }
  }

  if (parsed.bookmarks && typeof parsed.bookmarks === 'object') {
    importBookmarksStore(parsed.bookmarks);
  }

  if (Array.isArray(parsed.decks)) {
    for (const d of parsed.decks) {
      if (typeof d === 'string') addSavedDeck(d);
    }
  }

  if (Array.isArray(parsed.customDictionary)) {
    importCustomMedicalEntries(parsed.customDictionary);
  }

  if (Array.isArray(parsed.savedGlossary)) {
    for (const g of parsed.savedGlossary) {
      if (g?.term && g?.definition && !isTermInGlossary(g.term)) {
        toggleSavedGlossaryItem({
          term: g.term,
          category: g.category || 'Medical',
          definition: g.definition,
          keyFact: g.keyFact,
          docId: g.docId,
          page: g.page,
        });
      }
    }
  }

  if (Array.isArray(parsed.marginNotes)) {
    importMarginNotes(parsed.marginNotes);
  }

  if (parsed.cardStatus && typeof parsed.cardStatus === 'object') {
    saveCardStatusStore({
      suspended: Array.isArray(parsed.cardStatus.suspended) ? parsed.cardStatus.suspended : [],
      buried:
        parsed.cardStatus.buried && typeof parsed.cardStatus.buried === 'object'
          ? parsed.cardStatus.buried
          : {},
    });
  }

  return { highlights: hlCount, pins: pinCount, cards: cardCount, strokes: strokeCount };
}
