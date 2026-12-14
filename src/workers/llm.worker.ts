import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';
import type { RagSearchHit } from './rag.worker';

export interface LlmWorkerRequest {
  requestId: string;
  type:
    | 'CHECK_WEBGPU'
    | 'CHAT_GENERATE'
    | 'GENERATE_CLOZE'
    | 'GENERATE_MCQ'
    | 'EXPLAIN_WRONG_MCQ';
  payload: unknown;
}

export interface GeneratedClozeItem {
  front: string;
  back: string;
  page: number;
  sourceQuote: string;
  bbox?: RagSearchHit['bbox'];
}

export interface GeneratedMCQItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  sourceQuote: string;
  rationale: string;
  page: number;
  docId: string;
  docTitle: string;
  bbox?: RagSearchHit['bbox'];
}

// Official WebLLM WebWorker handler for CreateWebWorkerMLCEngine (supports custom AppConfig + medical MLC models)
let mlcHandler: WebWorkerMLCEngineHandler | null = null;

function getMlcHandler(): WebWorkerMLCEngineHandler {
  if (!mlcHandler) {
    mlcHandler = new WebWorkerMLCEngineHandler();
  }
  return mlcHandler;
}

function formatCitationTag(hit: RagSearchHit, multiDoc: boolean): string {
  if (multiDoc) {
    const shortTitle = hit.docTitle.split(/\s+/).slice(0, 3).join(' ');
    return `[${shortTitle} · p. ${hit.page}]`;
  }
  return `[p. ${hit.page}]`;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30);
}

function buildLocalGroundedReply(params: {
  prompt: string;
  hits: RagSearchHit[];
  depth: number;
  socratic: boolean;
  multiDoc: boolean;
}): string {
  const { prompt, hits, depth, socratic, multiDoc } = params;
  if (hits.length === 0) {
    return 'No matching passages were found in the active scope. Try switching scope to Document or Course Folder, or import additional PDFs.';
  }

  const topHits = hits.slice(0, Math.min(hits.length, Math.max(2, depth)));
  const primary = topHits[0];

  if (socratic) {
    const firstSentence = splitSentences(primary.text)[0] ?? primary.text.slice(0, 180);
    const secondHit = topHits[1];
    const cite1 = formatCitationTag(primary, multiDoc);
    const cite2 = secondHit ? formatCitationTag(secondHit, multiDoc) : '';
    return [
      `Before we lock in a direct conclusion on "${prompt.trim()}", examine the evidence in ${cite1}:`,
      `> "${firstSentence}"`,
      '',
      `1. In your own words, what underlying mechanism does ${cite1} identify here?`,
      secondHit
        ? `2. How does that mechanism connect or contrast with the claim in ${cite2}?`
        : `2. What observable failure mode happens when this principle is violated?`,
      'Reply with your hypothesis and I will test it against the source passages.',
    ].join('\n');
  }

  const depthLabels: Record<number, string> = {
    1: 'Brief Synthesis',
    2: 'Core Explanation',
    3: 'Structured Analysis',
    4: 'Academic Deep Dive',
    5: 'First-Principles Breakdown',
  };

  const lines: string[] = [];
  if (depth === 1) {
    const s = splitSentences(primary.text)[0] ?? primary.text;
    lines.push(`${s} ${formatCitationTag(primary, multiDoc)}`);
    if (topHits[1]) {
      const s2 = splitSentences(topHits[1].text)[0] ?? topHits[1].text;
      lines.push('');
      lines.push(`Supporting evidence: ${s2} ${formatCitationTag(topHits[1], multiDoc)}`);
    }
    return lines.join('\n');
  }

  lines.push(`**${depthLabels[depth] ?? 'Structured Analysis'}**`);
  lines.push('');

  topHits.forEach((hit, idx) => {
    const sentences = splitSentences(hit.text);
    const takeCount = depth >= 4 ? sentences.length : depth === 3 ? 2 : 1;
    const excerpt = sentences.slice(0, Math.max(1, takeCount)).join(' ');
    const tag = formatCitationTag(hit, multiDoc);
    lines.push(`${idx + 1}. ${excerpt} ${tag}`);
  });

  if (depth >= 4) {
    const uniqueDocs = Array.from(new Set(topHits.map((h) => h.docTitle)));
    lines.push('');
    lines.push(
      `Synthesis across ${uniqueDocs.length > 1 ? `${uniqueDocs.length} course documents` : `pages ${Array.from(new Set(topHits.map((h) => h.page))).join(', ')}`}: ` +
        `Notice how the primary mechanism in ${formatCitationTag(primary, multiDoc)} establishes the foundation for active verification and schema integration.`
    );
  }

  return lines.join('\n');
}

function buildLocalClozeCards(hits: RagSearchHit[], count = 3): GeneratedClozeItem[] {
  const cards: GeneratedClozeItem[] = [];
  const usedSentences = new Set<string>();

  for (const hit of hits) {
    const sentences = splitSentences(hit.text);
    for (const sentence of sentences) {
      if (cards.length >= count) break;
      if (usedSentences.has(sentence) || sentence.length < 48 || sentence.length > 260) continue;

      const phraseMatch = sentence.match(
        /\b([A-Z][a-zA-Z0-9\-]+(?:\s+[A-Z][a-zA-Z0-9\-]+){1,2})\b/
      );
      const longWordMatch = sentence.match(/\b([a-zA-Z]{9,})\b/);
      const target = phraseMatch?.[1] ?? longWordMatch?.[1];
      if (!target || sentence.startsWith(target)) continue;

      const clozeFront = sentence.replace(target, `{{c1::${target}}}`);
      usedSentences.add(sentence);
      cards.push({
        front: clozeFront,
        back: target,
        page: hit.page,
        sourceQuote: sentence,
        bbox: hit.bbox,
      });
    }
    if (cards.length >= count) break;
  }

  return cards;
}

function buildLocalMCQs(
  hits: RagSearchHit[],
  allPoolHits: RagSearchHit[],
  count = 3
): GeneratedMCQItem[] {
  const results: GeneratedMCQItem[] = [];
  const candidateSentences: Array<{ hit: RagSearchHit; sentence: string }> = [];

  for (const h of hits) {
    for (const s of splitSentences(h.text)) {
      if (s.length >= 55 && s.length <= 250) {
        candidateSentences.push({ hit: h, sentence: s });
      }
    }
  }

  const conceptPool = new Set<string>();
  for (const h of [...hits, ...allPoolHits]) {
    const phrases =
      h.text.match(/\b([A-Z][a-zA-Z0-9\-]+(?:\s+[A-Z][a-zA-Z0-9\-]+){1,2})\b/g) ?? [];
    for (const p of phrases) {
      if (p.length >= 5 && p.length <= 38) conceptPool.add(p);
    }
  }
  const conceptsArr = Array.from(conceptPool);

  for (let i = 0; i < candidateSentences.length && results.length < count; i++) {
    const { hit, sentence } = candidateSentences[i];

    const conceptMatch = sentence.match(
      /\b([A-Z][a-zA-Z0-9\-]+(?:\s+[A-Z][a-zA-Z0-9\-]+){1,2})\b/
    );
    if (conceptMatch && conceptsArr.length >= 4) {
      const answerConcept = conceptMatch[1];
      const distractors = conceptsArr
        .filter((c) => c.toLowerCase() !== answerConcept.toLowerCase() && !sentence.includes(c))
        .slice(0, 3);

      if (distractors.length === 3) {
        const masked = sentence.replace(answerConcept, '________');
        const question = `According to page ${hit.page}, which concept accurately completes this principle?\n"${masked}"`;
        const rawOptions = [answerConcept, ...distractors];
        const shift = (results.length + hit.page) % 4;
        const rotated = rawOptions.map((_, idx) => rawOptions[(idx + 4 - shift) % 4]) as [
          string,
          string,
          string,
          string,
        ];
        results.push({
          question,
          options: rotated,
          correctIndex: shift,
          sourceQuote: sentence,
          rationale: `Page ${hit.page} explicitly identifies "${answerConcept}" in this exact context.`,
          page: hit.page,
          docId: hit.docId,
          docTitle: hit.docTitle,
          bbox: hit.bbox,
        });
        continue;
      }
    }

    const correctSummary = sentence.length > 135 ? `${sentence.slice(0, 132)}...` : sentence;
    const altDistractors = [
      'Passive re-reading and verbatim highlighting consistently outperform active retrieval over long intervals.',
      'Memory traces become permanently immutable immediately upon initial encoding without consolidation.',
      'Eliminating all retrieval difficulty maximizes long-term transfer and prevents interference.',
    ];
    const rawOptions = [correctSummary, ...altDistractors];
    const shift = (results.length + 1) % 4;
    const rotated = rawOptions.map((_, idx) => rawOptions[(idx + 4 - shift) % 4]) as [
      string,
      string,
      string,
      string,
    ];
    results.push({
      question: `Which statement is directly supported by the text on page ${hit.page} of "${hit.docTitle}"?`,
      options: rotated,
      correctIndex: shift,
      sourceQuote: sentence,
      rationale: `Verified verbatim from page ${hit.page}.`,
      page: hit.page,
      docId: hit.docId,
      docTitle: hit.docTitle,
      bbox: hit.bbox,
    });
  }

  return results;
}

function buildLocalWrongExplanation(params: {
  question: string;
  chosenOption: string;
  correctOption: string;
  sourceQuote: string;
  page: number;
  docTitle: string;
}): string {
  return [
    `Why "${params.chosenOption}" is incorrect:`,
    `The source passage on [p. ${params.page}] of "${params.docTitle}" directly establishes "${params.correctOption}" rather than "${params.chosenOption}".`,
    '',
    `Exact PDF Source Quote [p. ${params.page}]:`,
    `"${params.sourceQuote}"`,
  ].join('\n');
}

self.onmessage = async (event: MessageEvent) => {
  const data = event.data as Record<string, unknown> | null;

  // Delegate standard WebLLM CreateWebWorkerMLCEngine protocol messages to WebWorkerMLCEngineHandler
  if (data && typeof data === 'object' && 'kind' in data && !('requestId' in data)) {
    getMlcHandler().onmessage(event);
    return;
  }

  // Handle Lexicon instant Local Grounded Engine fallback messages
  const { requestId, type, payload } = event.data as LlmWorkerRequest;

  try {
    if (type === 'CHECK_WEBGPU') {
      const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
      self.postMessage({
        requestId,
        ok: true,
        result: { hasWebGPU },
      });
      return;
    }

    if (type === 'CHAT_GENERATE') {
      const p = payload as {
        prompt: string;
        hits: RagSearchHit[];
        depth: number;
        socratic: boolean;
        multiDoc: boolean;
      };
      const text = buildLocalGroundedReply(p);
      self.postMessage({
        requestId,
        ok: true,
        result: { text, engineLabel: 'Local Grounded' },
      });
      return;
    }

    if (type === 'GENERATE_CLOZE') {
      const p = payload as { hits: RagSearchHit[]; count?: number };
      const cards = buildLocalClozeCards(p.hits, p.count ?? 3);
      self.postMessage({ requestId, ok: true, result: cards });
      return;
    }

    if (type === 'GENERATE_MCQ') {
      const p = payload as {
        hits: RagSearchHit[];
        poolHits: RagSearchHit[];
        count?: number;
      };
      const mcqs = buildLocalMCQs(p.hits, p.poolHits, p.count ?? 3);
      self.postMessage({ requestId, ok: true, result: mcqs });
      return;
    }

    if (type === 'EXPLAIN_WRONG_MCQ') {
      const p = payload as {
        question: string;
        chosenOption: string;
        correctOption: string;
        sourceQuote: string;
        page: number;
        docTitle: string;
      };
      const explanation = buildLocalWrongExplanation(p);
      self.postMessage({ requestId, ok: true, result: explanation });
      return;
    }

    self.postMessage({ requestId, ok: false, error: `Unknown LLM task: ${type}` });
  } catch (err) {
    self.postMessage({
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
