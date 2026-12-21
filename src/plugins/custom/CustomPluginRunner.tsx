import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { PluginHostContext } from '../types';
import type { CustomPluginDefinition } from './storage';

interface CustomPluginRunnerProps {
  plugin: CustomPluginDefinition;
  ctx: PluginHostContext;
  onClose: () => void;
}

function buildSandboxSrcDoc(plugin: CustomPluginDefinition): string {
  const safeJs = plugin.js.replace(/<\/script>/gi, '<\\/script>');
  const safeCss = plugin.css.replace(/<\/style>/gi, '<\\/style>');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  :root {
    --bg: #ffffff;
    --surface: #f8fafc;
    --ink: #0a0c10;
    --muted: #64748b;
    --border: #d0d7de;
    --accent: #0047cc;
  }
  * { box-sizing: border-box; }
  ${safeCss}
</style>
</head>
<body>
${plugin.html}
<script>
(function () {
  var listeners = [];
  window.lexicon = {
    context: null,
    onContext: function (fn) {
      if (typeof fn === 'function') {
        listeners.push(fn);
        if (this.context) fn(this.context);
      }
    },
    copyText: function (text) {
      parent.postMessage({ type: 'lexicon-custom-copy', text: String(text || '') }, '*');
    },
    close: function () {
      parent.postMessage({ type: 'lexicon-custom-close' }, '*');
    },
    jumpToPage: function (docId, page) {
      parent.postMessage({ type: 'lexicon-custom-jump', docId: String(docId || ''), page: Number(page) || 1 }, '*');
    }
  };
  window.addEventListener('message', function (e) {
    var msg = e.data;
    if (!msg || msg.type !== 'lexicon-context') return;
    window.lexicon.context = msg.payload;
    if (msg.themeVars) {
      Object.keys(msg.themeVars).forEach(function (k) {
        document.documentElement.style.setProperty(k, msg.themeVars[k]);
      });
    }
    listeners.forEach(function (fn) {
      try { fn(msg.payload); } catch (err) { console.error(err); }
    });
  });
  parent.postMessage({ type: 'lexicon-custom-ready' }, '*');
})();
</script>
<script>
try {
${safeJs}
} catch (err) {
  document.body.insertAdjacentHTML('beforeend', '<pre style="color:#dc2626;font-size:11px;padding:8px;white-space:pre-wrap;">' + String(err) + '</pre>');
}
</script>
</body>
</html>`;
}

export const CustomPluginRunner: React.FC<CustomPluginRunnerProps> = ({
  plugin,
  ctx,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<string | null>(null);

  const srcDoc = useMemo(() => buildSandboxSrcDoc(plugin), [plugin]);

  const contextPayload = useMemo(
    () => ({
      activeDoc: ctx.activeDoc
        ? { id: ctx.activeDoc.id, title: ctx.activeDoc.title, pageCount: ctx.activeDoc.pageCount }
        : null,
      currentPage: ctx.currentPage,
      documents: ctx.documents.map((d) => ({ id: d.id, title: d.title, pageCount: d.pageCount })),
      highlights: ctx.highlights.map((h) => ({
        id: h.id,
        page: h.page,
        text: h.text,
        note: h.note,
        color: h.color,
        tags: h.tags ?? [],
      })),
      flashcards: ctx.flashcards.map((c) => ({
        id: c.id,
        front: c.front,
        back: c.back,
        page: c.page,
        tags: c.tags ?? [],
        dueDate: c.dueDate,
      })),
      theme: ctx.theme,
      pageTheme: ctx.pageTheme,
    }),
    [ctx]
  );

  const sendContext = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const cs = getComputedStyle(document.documentElement);
    win.postMessage(
      {
        type: 'lexicon-context',
        payload: contextPayload,
        themeVars: {
          '--bg': cs.getPropertyValue('--metro-bg').trim() || '#ffffff',
          '--surface': cs.getPropertyValue('--metro-surface').trim() || '#f8fafc',
          '--ink': cs.getPropertyValue('--metro-ink').trim() || '#0a0c10',
          '--muted': cs.getPropertyValue('--metro-muted').trim() || '#64748b',
          '--border': cs.getPropertyValue('--metro-border').trim() || '#d0d7de',
          '--accent': cs.getPropertyValue('--metro-accent').trim() || '#0047cc',
        },
      },
      '*'
    );
  };

  useEffect(() => {
    sendContext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextPayload]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'lexicon-custom-ready') {
        sendContext();
      } else if (msg.type === 'lexicon-custom-copy') {
        navigator.clipboard?.writeText(String(msg.text || '')).then(
          () => {
            setStatus('Copied');
            setTimeout(() => setStatus(null), 1200);
          },
          () => {}
        );
      } else if (msg.type === 'lexicon-custom-close') {
        onClose();
      } else if (msg.type === 'lexicon-custom-jump' && msg.docId) {
        ctx.jumpToTarget({ docId: String(msg.docId), page: Number(msg.page) || 1, flash: true });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, onClose]);

  const heightClass = plugin.presentation === 'modal' ? 'h-[62dvh]' : 'h-[320px]';

  return (
    <div className="flex flex-col">
      <div className="h-9 px-3 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2 shrink-0">
        <span className="flex items-center gap-2 text-xs font-semibold text-metro-ink truncate">
          <span className="w-5 h-5 border border-metro-accent bg-metro-accent-soft text-metro-accent text-[10px] font-mono font-bold rounded-[2px] flex items-center justify-center shrink-0">
            {plugin.iconText}
          </span>
          <span className="truncate">{plugin.name}</span>
          {status && (
            <span className="text-[10px] font-mono text-metro-accent shrink-0">{status}</span>
          )}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${plugin.name}`}
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <iframe
        ref={iframeRef}
        title={plugin.name}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className={`w-full ${heightClass} border-0 bg-metro-bg`}
      />
    </div>
  );
};
