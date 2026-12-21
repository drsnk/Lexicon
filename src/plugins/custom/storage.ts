import { emitPluginEvent } from '../registry';

export type CustomPluginPresentation = 'popover' | 'modal';

export interface CustomPluginDefinition {
  id: string; // raw id (rendered as custom:${id})
  name: string;
  description: string;
  iconText: string; // 1–2 char glyph or emoji
  presentation: CustomPluginPresentation;
  enabled: boolean;
  html: string;
  css: string;
  js: string;
  updatedAt: number;
}

const STORAGE_KEY = 'lexicon-custom-plugins-v1';

export const STARTER_CUSTOM_PLUGIN: Omit<CustomPluginDefinition, 'id' | 'updatedAt'> = {
  name: 'Page Word Counter',
  description: 'Counts words in highlights and cards for the current PDF',
  iconText: 'W',
  presentation: 'popover',
  enabled: true,
  html: `<div class="card">
  <h3 id="title">No PDF open</h3>
  <div class="grid">
    <div><span class="label">Highlights</span><strong id="hl">0</strong></div>
    <div><span class="label">Cards</span><strong id="fc">0</strong></div>
  </div>
  <button id="copy">Copy Summary</button>
</div>`,
  css: `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 12px;
  color: var(--ink);
  background: var(--bg);
}
.card { display: flex; flex-direction: column; gap: 10px; }
h3 { margin: 0; font-size: 13px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.grid > div {
  border: 1px solid var(--border);
  padding: 8px;
  background: var(--surface);
}
.label { display: block; font-size: 10px; color: var(--muted); text-transform: uppercase; }
strong { font-size: 18px; font-family: ui-monospace, monospace; }
button {
  height: 30px;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}`,
  js: `window.lexicon.onContext((ctx) => {
  document.getElementById('title').textContent = ctx.activeDoc ? ctx.activeDoc.title : 'No PDF open';
  document.getElementById('hl').textContent = String(ctx.highlights.length);
  document.getElementById('fc').textContent = String(ctx.flashcards.length);
});

document.getElementById('copy').addEventListener('click', () => {
  const ctx = window.lexicon.context;
  const text = ctx && ctx.activeDoc
    ? ctx.activeDoc.title + ': ' + ctx.highlights.length + ' highlights, ' + ctx.flashcards.length + ' cards'
    : 'No active PDF';
  window.lexicon.copyText(text);
});`,
};

export function loadCustomPlugins(): CustomPluginDefinition[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is CustomPluginDefinition =>
        p && typeof p.id === 'string' && typeof p.name === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomPlugins(list: CustomPluginDefinition[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
  emitPluginEvent('custom-plugins-changed', { count: list.length });
}

export function upsertCustomPlugin(
  input: Omit<CustomPluginDefinition, 'id' | 'updatedAt'> & { id?: string }
): CustomPluginDefinition[] {
  const list = loadCustomPlugins();
  const id =
    input.id?.trim() ||
    `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const record: CustomPluginDefinition = {
    id,
    name: input.name.trim() || 'Untitled Plugin',
    description: input.description.trim() || 'Custom user plugin',
    iconText: (input.iconText.trim() || input.name.trim()[0] || 'P').slice(0, 2).toUpperCase(),
    presentation: input.presentation === 'modal' ? 'modal' : 'popover',
    enabled: input.enabled !== false,
    html: input.html ?? '',
    css: input.css ?? '',
    js: input.js ?? '',
    updatedAt: Date.now(),
  };
  const exists = list.some((p) => p.id === id);
  const next = exists ? list.map((p) => (p.id === id ? record : p)) : [record, ...list];
  saveCustomPlugins(next);
  return next;
}

export function toggleCustomPluginEnabled(id: string, enabled: boolean): CustomPluginDefinition[] {
  const next = loadCustomPlugins().map((p) =>
    p.id === id ? { ...p, enabled, updatedAt: Date.now() } : p
  );
  saveCustomPlugins(next);
  return next;
}

export function deleteCustomPlugin(id: string): CustomPluginDefinition[] {
  const next = loadCustomPlugins().filter((p) => p.id !== id);
  saveCustomPlugins(next);
  return next;
}

export function sanitizeCustomPluginImport(raw: unknown): CustomPluginDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  return {
    id: `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: obj.name.trim().slice(0, 48),
    description: typeof obj.description === 'string' ? obj.description.trim().slice(0, 120) : 'Custom plugin',
    iconText: typeof obj.iconText === 'string' && obj.iconText.trim() ? obj.iconText.trim().slice(0, 2) : obj.name.trim()[0].toUpperCase(),
    presentation: obj.presentation === 'modal' ? 'modal' : 'popover',
    enabled: true,
    html: typeof obj.html === 'string' ? obj.html : '',
    css: typeof obj.css === 'string' ? obj.css : '',
    js: typeof obj.js === 'string' ? obj.js : '',
    updatedAt: Date.now(),
  };
}
