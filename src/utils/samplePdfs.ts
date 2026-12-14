import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface SampleSection {
  heading: string;
  paragraphs: string[];
  table?: {
    title: string;
    headers: string[];
    rows: string[][];
  };
}

interface SampleBookSpec {
  fileName: string;
  title: string;
  folder: string;
  subtitle: string;
  author: string;
  acknowledgements: string[];
  // Logical study page numbers (1-based, EXCLUDING Title Page, Acknowledgements, and TOC!)
  tocEntries: Array<{ title: string; studyPage: number; level?: number }>;
  indexEntries: Array<{ term: string; studyPages: number[] }>;
  pages: SampleSection[][];
}

const SAMPLE_BOOKS: SampleBookSpec[] = [
  {
    fileName: 'Active_Recall_and_Synaptic_Consolidation.pdf',
    title: 'Foundations of Active Recall & Synaptic Consolidation',
    folder: 'Cognitive Science 301',
    subtitle: 'Monograph Series on Memory Encoding, Retrieval Practice, and Spaced Repetition',
    author: 'Department of Cognitive Neuroscience · Lecture Compendium',
    acknowledgements: [
      'This monograph was compiled for the Cognitive Science 301 seminar with contributions from the Memory & Retrieval Lab, faculty reviewers, and graduate teaching assistants.',
      'Front-matter sheets (Title Page, Acknowledgements, and Table of Contents) are numbered in Roman numerals (i–iii) and are intentionally excluded from logical study page counts.',
      'Copyright © 2026 Academic Open Monograph Series. First Edition. All rights reserved.',
    ],
    tocEntries: [
      { title: '1. The Testing Effect and Retrieval Practice', studyPage: 1, level: 1 },
      { title: '1.2 Desirable Difficulties in Study Design', studyPage: 1, level: 2 },
      { title: '2. Hippocampal-Neocortical Synaptic Consolidation', studyPage: 2, level: 1 },
      { title: '2.2 Reconsolidation and Semantic Updating', studyPage: 2, level: 2 },
      { title: '3. The Spacing Effect and Forgetting Curves', studyPage: 3, level: 1 },
      { title: '4. Mathematical Scheduling: The SM-2 Algorithm', studyPage: 4, level: 1 },
      { title: '5. Structured Synthesis via Cornell Notes', studyPage: 5, level: 1 },
      { title: 'Subject Index', studyPage: 6, level: 1 },
    ],
    indexEntries: [
      { term: 'Active Recall', studyPages: [1, 5] },
      { term: 'Cornell Note-Taking System', studyPages: [5] },
      { term: 'Desirable Difficulties', studyPages: [1] },
      { term: 'Ease Factor (EF)', studyPages: [4] },
      { term: 'Forgetting Curve', studyPages: [3] },
      { term: 'Hippocampus', studyPages: [1, 2, 3] },
      { term: 'Hypercorrection Effect', studyPages: [2] },
      { term: 'Long-Term Potentiation (LTP)', studyPages: [2] },
      { term: 'NMDA Receptor Activation', studyPages: [2] },
      { term: 'Reconsolidation', studyPages: [2] },
      { term: 'SM-2 Algorithm', studyPages: [4] },
      { term: 'Spacing Effect', studyPages: [3] },
      { term: 'Synaptic Consolidation', studyPages: [2, 3] },
      { term: 'Testing Effect', studyPages: [1] },
    ],
    pages: [
      [
        {
          heading: '1. The Testing Effect and Retrieval Practice',
          paragraphs: [
            'Active recall, operationally defined as the Testing Effect, demonstrates that actively retrieving target knowledge from long-term memory produces substantially stronger retention than repeated passive re-reading. During retrieval practice, the brain reconstructs semantic pathways rather than merely recognizing surface familiarity.',
            'Empirical studies by Roediger and Karpicke (2006) revealed that students who spent study blocks taking low-stakes recall tests retained 50 percent more conceptual material after one week compared to peers who re-read the exact same passages four consecutive times.',
            'Crucially, retrieval difficulty acts as a biological signal for memory durability. When a learner struggles briefly before recalling a concept, prefrontal control networks recruit deeper Hippocampus cues, reinforcing both retrieval strength and storage strength.',
          ],
        },
        {
          heading: '1.2 Desirable Difficulties in Study Design',
          paragraphs: [
            'Bjork introduced the framework of Desirable Difficulties to explain why conditions that slow initial acquisition often maximize long-term transfer. Spacing study intervals, interleaving problem types, and self-testing without immediate cues all elevate retrieval effort.',
            'Passive highlighting and verbatim transcription create an illusion of competence because high perceptual fluency mimics mastery. Active Recall eliminates fluency bias by exposing precise gaps in Working Memory and schema integration.',
          ],
        },
      ],
      [
        {
          heading: '2. Hippocampal-Neocortical Synaptic Consolidation',
          paragraphs: [
            'Memory stabilization unfolds across two distinct timescales: rapid Synaptic Consolidation lasting hours, and slower Systems Consolidation spanning weeks. Synaptic Consolidation depends on late-phase Long-Term Potentiation (LTP) mediated by NMDA Receptor Activation and protein synthesis.',
            'During Systems Consolidation, sharp-wave ripples in the Hippocampus coordinate replay of recent waking neural patterns into distributed Neocortical association areas. This nocturnal and offline replay gradually renders declarative memories independent of hippocampal indexing.',
            'Repeated spaced retrieval accelerates cortical integration. Each successful retrieval event opens a transient Reconsolidation window during which existing memory traces can be updated with richer cross-modal associations and sharper semantic boundaries.',
          ],
        },
        {
          heading: '2.2 Reconsolidation and Semantic Updating',
          paragraphs: [
            'When an established trace is reactivated via a cloze cue or diagnostic question, synaptic weights become temporarily labile. Providing corrective feedback immediately after an unsuccessful retrieval attempt leverages prediction error to rewrite inaccurate associations.',
            'This explains why the Hypercorrection Effect occurs: high-confidence errors followed by exact source verification yield unusually durable corrections because dopamine-modulated prediction errors tag the revised trace for prioritized Synaptic Consolidation.',
          ],
        },
      ],
      [
        {
          heading: '3. The Spacing Effect and Forgetting Curves',
          paragraphs: [
            'Hermann Ebbinghaus first quantified exponential retention decay in the Forgetting Curve, showing that unreviewed declarative facts lose more than half their retrievability within 24 hours. Massed cramming produces steep decay because successive exposures occur before partial decay forces reconstruction.',
            'The Spacing Effect counters exponential decay by scheduling reviews right before the predicted forgetting threshold. Expanding intervals allow partial forgetting of contextual cues, compelling the learner to engage deeper semantic reconstruction on every subsequent pass.',
            'Neuroimaging confirms that spaced presentations sustain ventral prefrontal and Hippocampus encoding activity, whereas massed repetitions trigger Repetition Suppression—a rapid drop in neural firing that starves Synaptic Consolidation.',
          ],
        },
      ],
      [
        {
          heading: '4. Mathematical Scheduling: The SM-2 Algorithm',
          paragraphs: [
            'The SuperMemo-2 (SM-2) Algorithm formalizes spaced repetition by tracking three state variables per flashcard: repetition count n, inter-repetition interval I, and an item-specific Ease Factor (EF) initialized at 2.50.',
            'After each recall attempt, the learner assigns a quality grade q from 0 to 5. If q is less than 3, repetitions reset to zero and the interval resets to 1 day. For successful recalls (q >= 3), the first interval is 1 day, the second is 4 to 6 days, and subsequent intervals scale by I(n) = I(n-1) * EF.',
            'The Ease Factor (EF) updates according to EF_new = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), clamped at a strict floor of 1.30 so persistently difficult concepts never collapse into infinite daily loops.',
          ],
          table: {
            title: 'Table 4.1: SM-2 Quality Grades & Scheduling Impact',
            headers: ['Rating', 'Quality (q)', 'Interval Rule', 'EF Delta'],
            rows: [
              ['Again', 'q = 1', 'Reset to 10m / 1d', '-0.54 (floor 1.30)'],
              ['Hard', 'q = 3', 'I(n-1) * 1.2', '-0.14'],
              ['Good', 'q = 4', 'I(n-1) * EF', '0.00 (stable)'],
              ['Easy', 'q = 5', 'I(n-1) * EF * 1.3', '+0.10'],
            ],
          },
        },
      ],
      [
        {
          heading: '5. Structured Synthesis via Cornell Notes',
          paragraphs: [
            'The Cornell Note-Taking System partitions every study sheet into three functional zones: a narrow Cue Column for recall questions and keywords, a primary Note-Taking Body for structured propositions and page citations, and a bottom Summary Zone.',
            'Effective Cornell synthesis requires separating capture from compression. During initial reading, learners record concise claims linked to source pages. Within 24 hours, learners distill each section into diagnostic cue questions in the left margin and write a three-sentence bottom summary from memory.',
            'Combining Cornell cues with Cloze Deletion flashcards and multiple-choice discrimination drills bridges macro-level conceptual mapping with micro-level factual precision, creating a resilient Active Recall loop.',
          ],
        },
      ],
    ],
  },
  {
    fileName: 'Neural_Attention_and_Working_Memory.pdf',
    title: 'Neural Attention & Working Memory Architecture',
    folder: 'Cognitive Science 301',
    subtitle: 'Executive Control, Cognitive Load Limits, and Interleaved Retrieval Systems',
    author: 'Systems Neuroscience Seminar · Reference Reader',
    acknowledgements: [
      'Prepared for the Systems Neuroscience Seminar. Thanks to collaborating instructors for clinical and experimental case review.',
      'Copyright © 2026 Systems Neuroscience Seminar. Second Edition. All rights reserved.',
    ],
    tocEntries: [
      { title: '1. Prefrontal Working Memory Buffers', studyPage: 1, level: 1 },
      { title: '2. Executive Attention and Cognitive Load Theory', studyPage: 2, level: 1 },
      { title: '3. Retrieval-Induced Forgetting and Interleaving', studyPage: 3, level: 1 },
      { title: '4. Cross-Document Schema Integration', studyPage: 4, level: 1 },
      { title: 'Subject Index', studyPage: 5, level: 1 },
    ],
    indexEntries: [
      { term: 'Chunking', studyPages: [1] },
      { term: 'Cognitive Load Theory', studyPages: [2] },
      { term: 'Concept Mapping', studyPages: [4] },
      { term: 'Dorsolateral Prefrontal Cortex (dlPFC)', studyPages: [1] },
      { term: 'Executive Attention', studyPages: [2] },
      { term: 'Interleaved Practice', studyPages: [3] },
      { term: 'Retrieval-Induced Forgetting (RIF)', studyPages: [3] },
      { term: 'Split-Attention Effect', studyPages: [2] },
      { term: 'Working Memory', studyPages: [1, 2, 4] },
    ],
    pages: [
      [
        {
          heading: '1. Prefrontal Working Memory Buffers',
          paragraphs: [
            'Working Memory is not a passive storage bin but an active, capacity-limited workspace coordinated by the Dorsolateral Prefrontal Cortex (dlPFC) and posterior parietal cortex. Sustained delay-period firing maintains task-relevant representations against distraction.',
            'Modern capacity estimates place the core focus of Working Memory at approximately 4 independent chunks rather than Miller original 7 plus-or-minus 2 figure. Chunking overcomes this bottleneck by binding discrete items into unified schemas stored in long-term memory.',
            'Effective study tools reduce extraneous visual switching so Working Memory bandwidth stays dedicated to germane processing—linking new propositions directly to prior Hippocampus and Neocortical schemas.',
          ],
        },
      ],
      [
        {
          heading: '2. Executive Attention and Cognitive Load Theory',
          paragraphs: [
            'Cognitive Load Theory distinguishes three additive demands on Working Memory: Intrinsic Load determined by element interactivity, Extraneous Load caused by poor instructional layout, and Germane Load invested in schema construction.',
            'Executive Attention selects which sensory streams enter conscious manipulation through top-down biasing signals from frontoparietal control networks. The Split-Attention Effect—where diagrams and explanatory text sit far apart—wastes executive cycles on visual search.',
            'Direct bounding-box citation anchors and integrated margin notes minimize Split-Attention overhead, preserving Executive Attention for Active Recall and deep conceptual comparison across multiple texts.',
          ],
        },
      ],
      [
        {
          heading: '3. Retrieval-Induced Forgetting and Interleaving',
          paragraphs: [
            'When a learner repeatedly practices one subset of facts from a category, unpracticed competing items can experience Retrieval-Induced Forgetting (RIF) due to inhibitory control resolving interference during recall.',
            'Interleaved Practice mitigates interference and sharpens discriminative contrast by mixing related problem classes within a single session. Unlike blocked practice, interleaving forces the learner to identify which conceptual rule applies before executing a solution.',
            'Across longitudinal classroom trials, Interleaved Practice paired with the Spacing Effect improved diagnostic classification accuracy by over 40 percent compared to blocked drills, even though learners initially rated interleaved study as feeling harder.',
          ],
        },
      ],
      [
        {
          heading: '4. Cross-Document Schema Integration',
          paragraphs: [
            'Expert mastery rarely emerges from a single textbook chapter. Cross-document synthesis requires aligning overlapping constructs—such as linking Working Memory bottlenecks to Synaptic Consolidation and the Testing Effect—across complementary primary sources.',
            'Concept Mapping externalizes these co-occurring relationships as a navigable graph of nodes and weighted edges. Revisiting hub concepts across multiple documents strengthens semantic retrieval cues and prevents isolated, brittle knowledge silos.',
          ],
        },
      ],
    ],
  },
];

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current.trim());
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current.trim());
  return lines;
}

async function buildPdfBuffer(spec: SampleBookSpec): Promise<ArrayBuffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(spec.title);
  pdfDoc.setAuthor(spec.author);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 56;
  const totalStudyPages = spec.pages.length + 1; // Chapters + Subject Index

  const drawChrome = (page: ReturnType<PDFDocument['addPage']>, footerLabel: string) => {
    page.drawText(`${spec.folder.toUpperCase()}  |  ${spec.title}`, {
      x: marginX,
      y: pageHeight - 32,
      size: 8,
      font: fontMono,
      color: rgb(0.4, 0.42, 0.46),
    });
    page.drawLine({
      start: { x: marginX, y: pageHeight - 40 },
      end: { x: pageWidth - marginX, y: pageHeight - 40 },
      thickness: 0.75,
      color: rgb(0.75, 0.77, 0.8),
    });
    page.drawLine({
      start: { x: marginX, y: 46 },
      end: { x: pageWidth - marginX, y: 46 },
      thickness: 0.6,
      color: rgb(0.8, 0.82, 0.85),
    });
    page.drawText(footerLabel, {
      x: pageWidth - marginX - 78,
      y: 30,
      size: 8.5,
      font: fontMono,
      color: rgb(0.4, 0.42, 0.46),
    });
    page.drawText('Lexicon Local-First Academic Corpus', {
      x: marginX,
      y: 30,
      size: 8.5,
      font: fontMono,
      color: rgb(0.45, 0.47, 0.5),
    });
  };

  // FRONT MATTER SHEET 1 (i): Title Page
  const titlePage = pdfDoc.addPage([pageWidth, pageHeight]);
  drawChrome(titlePage, 'Page i');
  let ty = pageHeight - 190;
  titlePage.drawText('TITLE PAGE', {
    x: marginX,
    y: ty + 32,
    size: 9,
    font: fontMono,
    color: rgb(0.42, 0.44, 0.48),
  });
  for (const line of wrapText(spec.title, 38)) {
    titlePage.drawText(line, {
      x: marginX,
      y: ty,
      size: 22,
      font: fontBold,
      color: rgb(0.06, 0.07, 0.09),
    });
    ty -= 28;
  }
  ty -= 8;
  for (const line of wrapText(spec.subtitle, 66)) {
    titlePage.drawText(line, {
      x: marginX,
      y: ty,
      size: 11.5,
      font: fontRegular,
      color: rgb(0.28, 0.3, 0.34),
    });
    ty -= 17;
  }
  ty -= 26;
  titlePage.drawLine({
    start: { x: marginX, y: ty + 14 },
    end: { x: marginX + 180, y: ty + 14 },
    thickness: 2,
    color: rgb(0.1, 0.25, 0.65),
  });
  titlePage.drawText(spec.author, {
    x: marginX,
    y: ty - 8,
    size: 10,
    font: fontMono,
    color: rgb(0.32, 0.34, 0.38),
  });

  // FRONT MATTER SHEET 2 (ii): Acknowledgements & Copyright
  const ackPage = pdfDoc.addPage([pageWidth, pageHeight]);
  drawChrome(ackPage, 'Page ii');
  let ay = pageHeight - 92;
  ackPage.drawText('Acknowledgements', {
    x: marginX,
    y: ay,
    size: 15,
    font: fontBold,
    color: rgb(0.07, 0.09, 0.12),
  });
  ay -= 28;
  for (const para of spec.acknowledgements) {
    for (const line of wrapText(para, 74)) {
      ackPage.drawText(line, {
        x: marginX,
        y: ay,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.18, 0.2, 0.24),
      });
      ay -= 16;
    }
    ay -= 14;
  }

  // FRONT MATTER SHEET 3 (iii): Table of Contents (uses logical Study Pages 1..N!)
  const tocPage = pdfDoc.addPage([pageWidth, pageHeight]);
  drawChrome(tocPage, 'Page iii');
  let y = pageHeight - 86;

  tocPage.drawText('Table of Contents', {
    x: marginX,
    y,
    size: 15,
    font: fontBold,
    color: rgb(0.07, 0.09, 0.12),
  });
  y -= 28;

  // Include front matter entries with Roman numerals to verify they are excluded from study pages
  tocPage.drawText('Acknowledgements ............................................. ii', {
    x: marginX,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.42, 0.44, 0.48),
  });
  y -= 22;

  for (const entry of spec.tocEntries) {
    const indent = entry.level && entry.level > 1 ? 18 : 0;
    const dotCount = Math.max(4, 62 - entry.title.length - Math.floor(indent / 4));
    const lineText = `${entry.title} ${'.'.repeat(dotCount)} ${entry.studyPage}`;
    tocPage.drawText(lineText, {
      x: marginX + indent,
      y,
      size: 10.5,
      font: entry.level === 2 ? fontRegular : fontBold,
      color: rgb(0.12, 0.14, 0.18),
    });
    y -= 21;
  }

  // STUDY PAGES (Logical Pages 1 .. N-1, Physical PDF sheets 4 .. N+2)
  spec.pages.forEach((sections, idx) => {
    const studyPageNum = idx + 1;
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    drawChrome(page, `Page ${studyPageNum} of ${totalStudyPages}`);
    let cursorY = pageHeight - 70;

    for (const section of sections) {
      page.drawText(section.heading, {
        x: marginX,
        y: cursorY,
        size: 13.5,
        font: fontBold,
        color: rgb(0.07, 0.09, 0.12),
      });
      cursorY -= 22;

      for (const para of section.paragraphs) {
        for (const line of wrapText(para, 76)) {
          page.drawText(line, {
            x: marginX,
            y: cursorY,
            size: 10.8,
            font: fontRegular,
            color: rgb(0.14, 0.15, 0.18),
          });
          cursorY -= 15.5;
        }
        cursorY -= 12;
      }

      if (section.table) {
        cursorY -= 6;
        page.drawText(section.table.title, {
          x: marginX,
          y: cursorY,
          size: 10.5,
          font: fontBold,
          color: rgb(0.08, 0.1, 0.14),
        });
        cursorY -= 16;

        const colWidths = [88, 92, 165, 155];
        const tableW = colWidths.reduce((a, b) => a + b, 0);
        const rowH = 22;

        // Header row
        page.drawRectangle({
          x: marginX,
          y: cursorY - rowH + 6,
          width: tableW,
          height: rowH,
          color: rgb(0.93, 0.95, 0.98),
          borderColor: rgb(0.7, 0.74, 0.8),
          borderWidth: 0.75,
        });
        let cx = marginX + 6;
        section.table.headers.forEach((hdr, cIdx) => {
          page.drawText(hdr, {
            x: cx,
            y: cursorY - 9,
            size: 9.2,
            font: fontBold,
            color: rgb(0.08, 0.1, 0.14),
          });
          cx += colWidths[cIdx] ?? 110;
        });
        cursorY -= rowH;

        for (const row of section.table.rows) {
          page.drawRectangle({
            x: marginX,
            y: cursorY - rowH + 6,
            width: tableW,
            height: rowH,
            borderColor: rgb(0.8, 0.82, 0.86),
            borderWidth: 0.6,
          });
          let rx = marginX + 6;
          row.forEach((cell, cIdx) => {
            page.drawText(cell, {
              x: rx,
              y: cursorY - 9,
              size: 9.2,
              font: cIdx === 0 ? fontBold : fontRegular,
              color: rgb(0.14, 0.16, 0.2),
            });
            rx += colWidths[cIdx] ?? 110;
          });
          cursorY -= rowH;
        }
        cursorY -= 14;
      }

      cursorY -= 10;
    }
  });

  // FINAL STUDY PAGE: Subject Index (uses logical Study Pages 1..N!)
  const idxPage = pdfDoc.addPage([pageWidth, pageHeight]);
  drawChrome(idxPage, `Page ${totalStudyPages} of ${totalStudyPages}`);
  let iy = pageHeight - 70;
  idxPage.drawText('Subject Index', {
    x: marginX,
    y: iy,
    size: 14,
    font: fontBold,
    color: rgb(0.07, 0.09, 0.12),
  });
  iy -= 24;

  for (const item of spec.indexEntries) {
    const line = `${item.term} ........ ${item.studyPages.join(', ')}`;
    idxPage.drawText(line, {
      x: marginX,
      y: iy,
      size: 10.5,
      font: fontRegular,
      color: rgb(0.14, 0.15, 0.18),
    });
    iy -= 18;
  }

  const bytes = await pdfDoc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function generateSamplePdfs(): Promise<
  { fileName: string; title: string; folder: string; buffer: ArrayBuffer }[]
> {
  const results = [];
  for (const spec of SAMPLE_BOOKS) {
    const buffer = await buildPdfBuffer(spec);
    results.push({
      fileName: spec.fileName,
      title: spec.title,
      folder: spec.folder,
      buffer,
    });
  }
  return results;
}
