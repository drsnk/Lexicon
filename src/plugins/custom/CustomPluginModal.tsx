import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  Upload,
  X,
} from 'lucide-react';
import {
  STARTER_CUSTOM_PLUGIN,
  sanitizeCustomPluginImport,
  upsertCustomPlugin,
  type CustomPluginDefinition,
  type CustomPluginPresentation,
} from './storage';

interface CustomPluginModalProps {
  open: boolean;
  editingPlugin?: CustomPluginDefinition | null;
  onClose: () => void;
  onSaved: (list: CustomPluginDefinition[]) => void;
}

type ModalTab = 'editor' | 'guide';

export const CustomPluginModal: React.FC<CustomPluginModalProps> = ({
  open,
  editingPlugin,
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<ModalTab>('editor');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconText, setIconText] = useState('P');
  const [presentation, setPresentation] = useState<CustomPluginPresentation>('popover');
  const [html, setHtml] = useState('');
  const [css, setCss] = useState('');
  const [js, setJs] = useState('');
  const [codeTab, setCodeTab] = useState<'html' | 'css' | 'js'>('html');
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab('editor');
    setError(null);
    if (editingPlugin) {
      setName(editingPlugin.name);
      setDescription(editingPlugin.description);
      setIconText(editingPlugin.iconText);
      setPresentation(editingPlugin.presentation);
      setHtml(editingPlugin.html);
      setCss(editingPlugin.css);
      setJs(editingPlugin.js);
    } else {
      setName(STARTER_CUSTOM_PLUGIN.name);
      setDescription(STARTER_CUSTOM_PLUGIN.description);
      setIconText(STARTER_CUSTOM_PLUGIN.iconText);
      setPresentation(STARTER_CUSTOM_PLUGIN.presentation);
      setHtml(STARTER_CUSTOM_PLUGIN.html);
      setCss(STARTER_CUSTOM_PLUGIN.css);
      setJs(STARTER_CUSTOM_PLUGIN.js);
    }
  }, [open, editingPlugin]);

  if (!open) return null;

  const handleSave = () => {
    if (!name.trim()) {
      setError('Plugin name is required.');
      return;
    }
    const next = upsertCustomPlugin({
      id: editingPlugin?.id,
      name,
      description,
      iconText,
      presentation,
      enabled: editingPlugin ? editingPlugin.enabled : true,
      html,
      css,
      js,
    });
    onSaved(next);
    onClose();
  };

  const handleExportJson = () => {
    const payload = {
      name: name.trim() || 'custom-plugin',
      description: description.trim(),
      iconText: iconText.trim() || 'P',
      presentation,
      html,
      css,
      js,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(payload.name || 'plugin').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.lexicon-plugin.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = sanitizeCustomPluginImport(JSON.parse(String(reader.result || '{}')));
        if (!parsed) {
          setError('Invalid plugin JSON. Requires at least a "name" field.');
          return;
        }
        setName(parsed.name);
        setDescription(parsed.description);
        setIconText(parsed.iconText);
        setPresentation(parsed.presentation);
        setHtml(parsed.html);
        setCss(parsed.css);
        setJs(parsed.js);
        setError(null);
        setTab('editor');
      } catch {
        setError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const jsonTemplate = JSON.stringify(
    {
      name: 'My Plugin',
      description: 'Short description shown in Settings',
      iconText: 'M',
      presentation: 'popover',
      html: '<div><h4 id="doc"></h4><button id="btn">Copy</button></div>',
      css: 'body { font-family: system-ui; color: var(--ink); background: var(--bg); padding: 12px; }',
      js: 'window.lexicon.onContext((ctx) => { document.getElementById("doc").textContent = ctx.activeDoc ? ctx.activeDoc.title : "No PDF"; });',
    },
    null,
    2
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Custom Plugin Editor"
      data-ui-id="custom-plugin-modal"
    >
      <div
        className="w-full max-w-xl max-h-[86dvh] bg-metro-bg border border-metro-border rounded-[2px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 px-3.5 bg-metro-surface border-b border-metro-border flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-metro-accent" />
            <span className="text-xs font-semibold text-metro-ink">
              {editingPlugin ? 'Edit Custom Plugin' : 'Add Custom Plugin'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportJson(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              title="Import plugin JSON"
              onClick={() => fileRef.current?.click()}
              className="h-7 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-medium text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Import</span>
            </button>
            <button
              type="button"
              title="Export plugin JSON"
              onClick={handleExportJson}
              className="h-7 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] font-medium text-metro-ink rounded-[2px] flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Custom Plugin Modal"
              className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editor / Format Guide tabs */}
        <div className="h-8 grid grid-cols-2 border-b border-metro-border bg-metro-surface-alt text-[11px] font-semibold shrink-0">
          <button
            type="button"
            aria-pressed={tab === 'editor'}
            onClick={() => setTab('editor')}
            className={`cursor-pointer border-r border-metro-border ${
              tab === 'editor'
                ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            Plugin Editor
          </button>
          <button
            type="button"
            aria-pressed={tab === 'guide'}
            onClick={() => setTab('guide')}
            className={`cursor-pointer ${
              tab === 'guide'
                ? 'bg-metro-bg text-metro-accent border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            Format & Languages Guide
          </button>
        </div>

        {tab === 'editor' ? (
          <div className="p-3.5 space-y-3 overflow-y-auto flex-1 bg-metro-surface">
            {error && (
              <div className="px-2.5 py-1.5 border border-metro-danger bg-metro-danger/10 text-[11px] text-metro-danger rounded-[2px]">
                {error}
              </div>
            )}

            <div className="grid grid-cols-[1fr_64px_110px] gap-2">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-metro-muted">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                  }}
                  placeholder="My Plugin"
                  className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-metro-muted">Icon</span>
                <input
                  type="text"
                  maxLength={2}
                  value={iconText}
                  onChange={(e) => setIconText(e.target.value)}
                  className="w-full h-7 px-2 text-xs font-mono text-center bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-metro-muted">Layout</span>
                <select
                  value={presentation}
                  onChange={(e) => setPresentation(e.target.value as CustomPluginPresentation)}
                  className="w-full h-7 px-1.5 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
                >
                  <option value="popover">Popover</option>
                  <option value="modal">Modal</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] font-mono uppercase text-metro-muted">Description</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this plugin do?"
                className="w-full h-7 px-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
              />
            </label>

            {/* Code tabs: HTML / CSS / JavaScript */}
            <div className="border border-metro-border rounded-[2px] overflow-hidden bg-metro-bg">
              <div className="h-7 flex items-center border-b border-metro-border bg-metro-surface-alt text-[11px] font-mono">
                {(['html', 'css', 'js'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={codeTab === lang}
                    onClick={() => setCodeTab(lang)}
                    className={`h-full px-3 border-r border-metro-border uppercase cursor-pointer ${
                      codeTab === lang
                        ? 'bg-metro-bg text-metro-accent font-semibold'
                        : 'text-metro-muted hover:text-metro-ink'
                    }`}
                  >
                    {lang === 'js' ? 'JavaScript' : lang}
                  </button>
                ))}
                <span className="ml-auto px-2 text-[10px] text-metro-muted">Sandboxed offline</span>
              </div>
              <textarea
                rows={10}
                spellCheck={false}
                value={codeTab === 'html' ? html : codeTab === 'css' ? css : js}
                onChange={(e) => {
                  const val = e.target.value;
                  if (codeTab === 'html') setHtml(val);
                  else if (codeTab === 'css') setCss(val);
                  else setJs(val);
                }}
                aria-label={`${codeTab} code editor`}
                className="w-full p-2.5 text-[11.5px] font-mono bg-metro-bg text-metro-ink focus:outline-none resize-y leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs rounded-[2px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="h-8 px-4 bg-metro-accent text-metro-accent-ink text-xs font-semibold rounded-[2px] cursor-pointer"
              >
                {editingPlugin ? 'Save Changes' : 'Save Plugin'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3 overflow-y-auto flex-1 bg-metro-surface text-xs text-metro-ink leading-relaxed">
            <div className="p-2.5 border border-metro-border bg-metro-bg rounded-[2px] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <FileCode2 className="w-3.5 h-3.5 text-metro-accent" />
                <span>Supported Languages</span>
              </div>
              <p className="text-[11px] text-metro-muted">
                Write plugins using standard <strong>HTML</strong>, <strong>CSS</strong>, and{' '}
                <strong>Vanilla JavaScript (ES6+)</strong>. Code runs inside a sandboxed offline{' '}
                <code className="font-mono text-metro-ink">&lt;iframe sandbox="allow-scripts"&gt;</code>{' '}
                with zero build step and zero external CDN requirements.
              </p>
            </div>

            <div className="p-2.5 border border-metro-border bg-metro-bg rounded-[2px] space-y-1.5">
              <div className="font-semibold">Theme CSS Variables</div>
              <p className="text-[11px] font-mono text-metro-muted">
                var(--bg) · var(--surface) · var(--ink) · var(--muted) · var(--border) · var(--accent)
              </p>
              <p className="text-[11px] text-metro-muted">
                These automatically sync with the user&apos;s active Light, Warm, or OLED Dark theme.
              </p>
            </div>

            <div className="p-2.5 border border-metro-border bg-metro-bg rounded-[2px] space-y-1">
              <div className="font-semibold">Host Bridge API (<code>window.lexicon</code>)</div>
              <ul className="text-[11px] font-mono text-metro-muted space-y-1 list-disc pl-4">
                <li><code>onContext(fn)</code> — receives <code>{'{ activeDoc, currentPage, documents, highlights, flashcards, theme, pageTheme }'}</code></li>
                <li><code>copyText(str)</code> — copies text to the system clipboard</li>
                <li><code>jumpToPage(docId, page)</code> — navigates the PDF reader</li>
                <li><code>close()</code> — closes the plugin popover or modal</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">JSON Import Format</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(jsonTemplate).then(() => {
                      setCopiedSchema(true);
                      setTimeout(() => setCopiedSchema(false), 1400);
                    }, () => {});
                  }}
                  className="h-6 px-2 border border-metro-border bg-metro-bg hover:border-metro-accent text-[11px] rounded-[2px] flex items-center gap-1 cursor-pointer"
                >
                  {copiedSchema ? <Check className="w-3 h-3 text-metro-accent" /> : <Copy className="w-3 h-3 text-metro-muted" />}
                  <span>{copiedSchema ? 'Copied' : 'Copy template'}</span>
                </button>
              </div>
              <pre className="p-2.5 border border-metro-border bg-metro-bg rounded-[2px] text-[10.5px] font-mono text-metro-ink overflow-x-auto whitespace-pre">
                {jsonTemplate}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
