export interface FormulaSnippet {
  id: string;
  label: string;
  latex: string;
  custom?: boolean;
}

const STORAGE_KEY = 'lexicon-formulas-v1';

export const BUILTIN_SNIPPETS: FormulaSnippet[] = [
  { id: 'frac', label: 'a/b', latex: '\\frac{a}{b}' },
  { id: 'sqrt', label: '√x', latex: '\\sqrt{x}' },
  { id: 'sum', label: '∑', latex: '\\sum_{i=1}^{n} x_i' },
  { id: 'int', label: '∫', latex: '\\int_{a}^{b} f(x)\\,dx' },
  { id: 'lim', label: 'lim', latex: '\\lim_{x \\to \\infty} f(x)' },
  { id: 'quad', label: 'Quad', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { id: 'bayes', label: 'Bayes', latex: 'P(A\\mid B) = \\frac{P(B\\mid A)P(A)}{P(B)}' },
  { id: 'std', label: 'σ', latex: '\\sigma = \\sqrt{\\frac{1}{N}\\sum_{i=1}^{N}(x_i - \\mu)^2}' },
];

export const SYMBOL_CHIPS: Array<{ display: string; latex: string }> = [
  { display: 'α', latex: '\\alpha ' },
  { display: 'β', latex: '\\beta ' },
  { display: 'γ', latex: '\\gamma ' },
  { display: 'δ', latex: '\\delta ' },
  { display: 'θ', latex: '\\theta ' },
  { display: 'λ', latex: '\\lambda ' },
  { display: 'μ', latex: '\\mu ' },
  { display: 'σ', latex: '\\sigma ' },
  { display: 'Δ', latex: '\\Delta ' },
  { display: 'π', latex: '\\pi ' },
  { display: '∞', latex: '\\infty ' },
  { display: '±', latex: '\\pm ' },
  { display: '≤', latex: '\\leq ' },
  { display: '≥', latex: '\\geq ' },
  { display: '≠', latex: '\\neq ' },
  { display: '≈', latex: '\\approx ' },
  { display: '→', latex: '\\to ' },
  { display: '∂', latex: '\\partial ' },
  { display: '∇', latex: '\\nabla ' },
  { display: '∈', latex: '\\in ' },
];

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ',
};

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', 'i': 'ᵢ', 'j': 'ⱼ', 'n': 'ₙ', 'x': 'ₓ',
};

const COMMAND_MAP: Array<[RegExp, string]> = [
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\epsilon\b|\\varepsilon\b/g, 'ε'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\pi\b/g, 'π'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b|\\sum\b/g, '∑'],
  [/\\int\b/g, '∫'],
  [/\\prod\b/g, '∏'],
  [/\\infty\b/g, '∞'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\times\b/g, '×'],
  [/\\cdot\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\leq\b|\\le\b/g, '≤'],
  [/\\geq\b|\\ge\b/g, '≥'],
  [/\\neq\b|\\ne\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\to\b|\\rightarrow\b/g, '→'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\mid\b/g, '∣'],
  [/\\lim\b/g, 'lim'],
  [/\\,|\\;|\\:|\\!/g, ' '],
  [/\\left|\\right/g, ''],
];

function mapScript(str: string, table: Record<string, string>): string {
  return str
    .split('')
    .map((ch) => table[ch] ?? ch)
    .join('');
}

/**
 * Zero-dependency LaTeX -> readable Unicode preview.
 * Keeps the bundle lightweight while giving instant visual feedback for notes & flashcards.
 */
export function renderLatexToUnicode(input: string): string {
  let out = input.trim();
  if (!out) return '';

  // Flatten simple nested \frac{a}{b} and \sqrt{a} iteratively
  for (let i = 0; i < 4; i++) {
    const prev = out;
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    out = out.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
    if (out === prev) break;
  }

  for (const [re, rep] of COMMAND_MAP) {
    out = out.replace(re, rep);
  }

  // Convert ^{...} and ^c
  out = out.replace(/\^\{([^{}]+)\}/g, (_, g: string) => mapScript(g, SUPERSCRIPTS));
  out = out.replace(/\^([0-9a-zA-Z+\-])/g, (_, g: string) => SUPERSCRIPTS[g] ?? `^${g}`);

  // Convert _{...} and _c
  out = out.replace(/_\{([^{}]+)\}/g, (_, g: string) => mapScript(g, SUBSCRIPTS));
  out = out.replace(/_([0-9a-zA-Z+\-])/g, (_, g: string) => SUBSCRIPTS[g] ?? `_${g}`);

  return out.replace(/\s{2,}/g, ' ').trim();
}

export function loadCustomFormulas(): FormulaSnippet[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomFormulas(items: FormulaSnippet[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}
