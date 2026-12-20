import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Volume2,
  X,
  SkipBack,
  SkipForward,
  Cpu,
  Globe,
  Loader2,
  Trash2,
  ArrowRightToLine,
} from 'lucide-react';
import { getPageText, getStudyPageInfo } from '../../db/schema';
import type { PluginComponentProps } from '../types';
import { splitIntoSentences } from './textChunker';
import {
  isTtsSupported,
  listRankedVoices,
  pauseSpeaking,
  resumeSpeaking,
  speakSentence,
  stopSpeaking,
} from './ttsEngine';

type TtsEngineMode = 'browser' | 'neural';

const PREFS_KEY = 'lexicon-read-aloud-v1';
const RATES = [0.85, 1, 1.25, 1.5, 1.75] as const;
const NEURAL_VOICES = [
  { id: 'F1', label: 'F1 · Clear' },
  { id: 'F2', label: 'F2 · Warm' },
  { id: 'F3', label: 'F3 · Bright' },
  { id: 'F4', label: 'F4 · Calm' },
  { id: 'F5', label: 'F5 · Crisp' },
  { id: 'M1', label: 'M1 · Clear' },
  { id: 'M2', label: 'M2 · Deep' },
  { id: 'M3', label: 'M3 · Warm' },
  { id: 'M4', label: 'M4 · Calm' },
  { id: 'M5', label: 'M5 · Crisp' },
] as const;
const NEURAL_LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'de', label: 'DE' },
  { code: 'pt', label: 'PT' },
  { code: 'it', label: 'IT' },
  { code: 'ja', label: 'JA' },
  { code: 'ko', label: 'KO' },
] as const;

interface SavedPrefs {
  engine: TtsEngineMode;
  browserVoiceURI: string;
  neuralVoice: string;
  neuralLang: string;
  rate: number;
  autoAdvance: boolean;
}

function loadPrefs(): SavedPrefs {
  const defaults: SavedPrefs = {
    engine: 'browser',
    browserVoiceURI: '',
    neuralVoice: 'F1',
    neuralLang: 'en',
    rate: 1,
    autoAdvance: true,
  };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<SavedPrefs>) };
  } catch {
    return defaults;
  }
}

function savePrefs(p: SavedPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

const ReadAloudPlugin: React.FC<PluginComponentProps> = ({ ctx, onClose }) => {
  const [browserSupported] = useState(() => isTtsSupported());
  const [prefs, setPrefs] = useState<SavedPrefs>(() => loadPrefs());
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>(() =>
    listRankedVoices()
  );
  const [sourceMode, setSourceMode] = useState<'page' | 'custom'>('page');
  const [pageText, setPageText] = useState('');
  const [customText, setCustomText] = useState('');

  // Playback state
  const [playState, setPlayState] = useState<'idle' | 'playing' | 'paused' | 'synthesizing'>(
    'idle'
  );
  const [chunkIdx, setChunkIdx] = useState(0);

  // Neural worker state (spawned lazily only when user switches to 'neural')
  const workerRef = useRef<Worker | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const reqIdRef = useRef(0);
  const audioCacheRef = useRef<Map<string, Blob>>(new Map());
  const pendingReqRef = useRef<Map<number, { key: string; playWhenReady: boolean }>>(new Map());

  const [neuralStatus, setNeuralStatus] = useState<'unloaded' | 'loading' | 'ready' | 'error'>(
    'unloaded'
  );
  const [neuralProgress, setNeuralProgress] = useState<{ file: string; progress: number } | null>(
    null
  );
  const [neuralDevice, setNeuralDevice] = useState<'webgpu' | 'wasm' | null>(null);
  const [neuralError, setNeuralError] = useState<string | null>(null);

  const playStateRef = useRef(playState);
  playStateRef.current = playState;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const chunkIdxRef = useRef(chunkIdx);
  chunkIdxRef.current = chunkIdx;
  const autoAdvancePendingRef = useRef(false);

  const updatePrefs = (patch: Partial<SavedPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  };

  // Load ranked browser voices
  useEffect(() => {
    if (!browserSupported) return;
    const sync = () => setBrowserVoices(listRankedVoices());
    sync();
    window.speechSynthesis.addEventListener?.('voiceschanged', sync);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', sync);
      stopSpeaking();
    };
  }, [browserSupported]);

  // Grab active browser text selection if present when opened
  useEffect(() => {
    const sel = window.getSelection?.()?.toString().trim();
    if (sel && sel.length > 0) {
      setCustomText(sel);
      setSourceMode('custom');
    }
  }, []);

  // Load active page text lazily
  useEffect(() => {
    let active = true;
    if (!ctx.activeDoc) {
      setPageText('');
      return;
    }
    const inline =
      ctx.activeDoc.pages.find((p) => p.page === ctx.currentPage)?.fullText ?? '';
    if (inline.trim()) {
      setPageText(inline.trim());
      setChunkIdx(0);
      return;
    }
    getPageText(ctx.activeDoc.id, ctx.currentPage)
      .then((rec) => {
        if (active) {
          setPageText(rec?.fullText?.trim() ?? '');
          setChunkIdx(0);
        }
      })
      .catch(() => {
        if (active) setPageText('');
      });
    return () => {
      active = false;
    };
  }, [ctx.activeDoc, ctx.currentPage]);

  const rawSourceText = sourceMode === 'custom' ? customText : pageText;
  const sentences = useMemo(() => splitIntoSentences(rawSourceText), [rawSourceText]);
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;

  useEffect(() => {
    if (chunkIdx >= sentences.length && sentences.length > 0) {
      setChunkIdx(0);
    }
  }, [chunkIdx, sentences.length]);

  const revokeAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const stopAll = useCallback(() => {
    stopSpeaking();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    revokeAudioUrl();
    pendingReqRef.current.clear();
    setPlayState('idle');
  }, [revokeAudioUrl]);

  const unloadNeuralWorker = useCallback(() => {
    stopAll();
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    audioCacheRef.current.clear();
    setNeuralStatus('unloaded');
    setNeuralDevice(null);
    setNeuralProgress(null);
    setNeuralError(null);
  }, [stopAll]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      if (audioRef.current) {
        audioRef.current.pause();
      }
      revokeAudioUrl();
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      audioCacheRef.current.clear();
    };
  }, [revokeAudioUrl]);

  const makeCacheKey = (text: string, p: SavedPrefs) =>
    `${p.neuralVoice}|${p.neuralLang}|${p.rate}|${text}`;

  const playBlob = useCallback(
    (blob: Blob, idx: number) => {
      revokeAudioUrl();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.src = url;
      audio.playbackRate = 1; // speed already baked into Supertonic synthesis
      audio.onended = () => {
        if (playStateRef.current !== 'playing') return;
        const nextIdx = idx + 1;
        if (nextIdx < sentencesRef.current.length) {
          setChunkIdx(nextIdx);
          startAtRef.current(nextIdx);
        } else if (
          sourceMode === 'page' &&
          prefsRef.current.autoAdvance &&
          ctx.activeDoc &&
          ctx.currentPage < ctx.activeDoc.pageCount
        ) {
          autoAdvancePendingRef.current = true;
          ctx.jumpToTarget({
            docId: ctx.activeDoc.id,
            page: ctx.currentPage + 1,
            flash: false,
          });
        } else {
          setPlayState('idle');
          setChunkIdx(0);
        }
      };
      setPlayState('playing');
      audio.play().catch(() => setPlayState('idle'));
    },
    [ctx, revokeAudioUrl, sourceMode]
  );

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker(new URL('./supertonic.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;
    setNeuralStatus('loading');
    setNeuralError(null);

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as
        | { type: 'status'; status: string; device?: 'webgpu' | 'wasm' }
        | { type: 'progress'; file: string; progress: number }
        | { type: 'ready'; device: 'webgpu' | 'wasm' }
        | { type: 'audio'; requestId: number; blob: Blob }
        | { type: 'error'; requestId?: number; message: string };

      if (data.type === 'status' && data.device) {
        setNeuralDevice(data.device);
      } else if (data.type === 'progress') {
        setNeuralProgress({ file: data.file, progress: data.progress });
      } else if (data.type === 'ready') {
        setNeuralStatus('ready');
        setNeuralDevice(data.device);
        setNeuralProgress(null);
      } else if (data.type === 'audio') {
        const meta = pendingReqRef.current.get(data.requestId);
        pendingReqRef.current.delete(data.requestId);
        if (meta) {
          // Cap tiny LRU-style blob cache at 8 sentences to keep RAM light
          if (audioCacheRef.current.size >= 8) {
            const firstKey = audioCacheRef.current.keys().next().value;
            if (firstKey) audioCacheRef.current.delete(firstKey);
          }
          audioCacheRef.current.set(meta.key, data.blob);
          if (meta.playWhenReady) {
            playBlob(data.blob, chunkIdxRef.current);
          }
        }
      } else if (data.type === 'error') {
        if (typeof data.requestId === 'number') {
          pendingReqRef.current.delete(data.requestId);
        }
        setNeuralStatus('error');
        setNeuralError(data.message);
        setPlayState('idle');
      }
    };

    return worker;
  }, [playBlob]);

  const requestNeuralChunk = useCallback(
    (idx: number, playWhenReady: boolean) => {
      const list = sentencesRef.current;
      const text = list[idx];
      if (!text) return;
      const p = prefsRef.current;
      const key = makeCacheKey(text, p);
      const cached = audioCacheRef.current.get(key);
      if (cached) {
        if (playWhenReady) playBlob(cached, idx);
        return;
      }

      const worker = ensureWorker();
      const requestId = ++reqIdRef.current;
      pendingReqRef.current.set(requestId, { key, playWhenReady });
      if (playWhenReady) setPlayState('synthesizing');
      worker.postMessage({
        type: 'synthesize',
        requestId,
        text,
        voiceId: p.neuralVoice,
        lang: p.neuralLang,
        speed: Math.min(1.5, Math.max(0.8, p.rate)),
        steps: 5,
      });
    },
    [ensureWorker, playBlob]
  );

  const startAt = useCallback(
    (idx: number) => {
      const list = sentencesRef.current;
      if (list.length === 0) return;
      const safeIdx = Math.max(0, Math.min(list.length - 1, idx));
      setChunkIdx(safeIdx);
      chunkIdxRef.current = safeIdx;

      if (prefsRef.current.engine === 'neural') {
        if (audioRef.current) audioRef.current.pause();
        pendingReqRef.current.clear();
        requestNeuralChunk(safeIdx, true);
        // Prefetch the very next sentence so playback flows with minimal pause
        if (safeIdx + 1 < list.length) {
          requestNeuralChunk(safeIdx + 1, false);
        }
        return;
      }

      // Upgraded Browser Speech sentence queue
      stopSpeaking();
      const playBrowserAt = (i: number) => {
        const curList = sentencesRef.current;
        if (i >= curList.length) {
          if (
            sourceMode === 'page' &&
            prefsRef.current.autoAdvance &&
            ctx.activeDoc &&
            ctx.currentPage < ctx.activeDoc.pageCount
          ) {
            autoAdvancePendingRef.current = true;
            ctx.jumpToTarget({
              docId: ctx.activeDoc.id,
              page: ctx.currentPage + 1,
              flash: false,
            });
          } else {
            setPlayState('idle');
            setChunkIdx(0);
          }
          return;
        }
        setChunkIdx(i);
        setPlayState('playing');
        speakSentence({
          text: curList[i],
          rate: prefsRef.current.rate,
          voiceURI: prefsRef.current.browserVoiceURI || browserVoices[0]?.voiceURI || undefined,
          onEnd: () => {
            if (playStateRef.current === 'playing') {
              playBrowserAt(i + 1);
            }
          },
          onError: () => {
            setPlayState('idle');
          },
        });
      };
      playBrowserAt(safeIdx);
    },
    [ctx, requestNeuralChunk, sourceMode]
  );

  const startAtRef = useRef(startAt);
  startAtRef.current = startAt;

  // Continue seamlessly when auto-advancing to next page
  useEffect(() => {
    if (autoAdvancePendingRef.current && sentences.length > 0) {
      autoAdvancePendingRef.current = false;
      startAtRef.current(0);
    }
  }, [sentences]);

  const handlePlayPause = () => {
    if (playState === 'playing') {
      if (prefs.engine === 'neural') audioRef.current?.pause();
      else pauseSpeaking();
      setPlayState('paused');
    } else if (playState === 'paused') {
      if (prefs.engine === 'neural') {
        audioRef.current?.play().catch(() => {});
      } else {
        resumeSpeaking();
      }
      setPlayState('playing');
    } else {
      startAt(chunkIdx);
    }
  };

  const handleSkip = (delta: -1 | 1) => {
    if (sentences.length === 0) return;
    const nextIdx = Math.max(0, Math.min(sentences.length - 1, chunkIdx + delta));
    if (playState === 'playing' || playState === 'synthesizing' || playState === 'paused') {
      startAt(nextIdx);
    } else {
      setChunkIdx(nextIdx);
    }
  };

  const pageLabel = ctx.activeDoc
    ? getStudyPageInfo(ctx.activeDoc, ctx.currentPage).label
    : String(ctx.currentPage);
  const currentSentence = sentences[chunkIdx] ?? '';

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Volume2 className="w-3.5 h-3.5 text-metro-accent" />
          <span>Read Aloud</span>
        </span>
        <div className="flex items-center gap-1">
          {prefs.engine === 'neural' && neuralStatus === 'ready' && (
            <button
              type="button"
              onClick={unloadNeuralWorker}
              title="Unload neural model from memory"
              aria-label="Unload neural model"
              className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-danger hover:bg-metro-surface-alt cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopAll();
              onClose();
            }}
            aria-label="Close Read Aloud"
            className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 space-y-2.5 bg-metro-surface">
        {/* Engine Switch: Instant Browser vs Local Neural AI (Supertonic 2) */}
        <div className="grid grid-cols-2 border border-metro-border rounded-[2px] overflow-hidden text-[11px]">
          <button
            type="button"
            onClick={() => {
              stopAll();
              updatePrefs({ engine: 'browser' });
            }}
            className={`h-7 flex items-center justify-center gap-1 font-medium cursor-pointer ${
              prefs.engine === 'browser'
                ? 'bg-metro-ink text-metro-bg'
                : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>Browser</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopAll();
              updatePrefs({ engine: 'neural' });
            }}
            title="Local Supertonic 2 neural voice (WebGPU/WASM, cached once)"
            className={`h-7 flex items-center justify-center gap-1 font-medium border-l border-metro-border cursor-pointer ${
              prefs.engine === 'neural'
                ? 'bg-metro-accent text-metro-accent-ink'
                : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span>Neural</span>
          </button>
        </div>

        {/* Neural download/status indicator */}
        {prefs.engine === 'neural' && (neuralStatus === 'loading' || neuralError) && (
          <div className="px-2 py-1.5 border border-metro-border bg-metro-bg rounded-[2px] space-y-1">
            {neuralError ? (
              <div className="text-[10px] text-metro-danger leading-snug">{neuralError}</div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[10px] font-mono text-metro-muted">
                  <span className="truncate">
                    {neuralDevice ? `${neuralDevice.toUpperCase()} · ` : ''}
                    {neuralProgress?.file ? neuralProgress.file.split('/').pop() : 'Loading model…'}
                  </span>
                  <span className="tabular-nums shrink-0">{neuralProgress?.progress ?? 0}%</span>
                </div>
                <div className="h-1 w-full bg-metro-surface border border-metro-border overflow-hidden">
                  <div
                    className="h-full bg-metro-accent transition-all"
                    style={{ width: `${Math.max(4, neuralProgress?.progress ?? 4)}%` }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* Source switch: Page vs Selection/Custom */}
        <div className="flex items-center gap-1.5">
          <div className="flex-1 grid grid-cols-2 border border-metro-border rounded-[2px] overflow-hidden text-[11px]">
            <button
              type="button"
              onClick={() => {
                stopAll();
                setSourceMode('page');
                setChunkIdx(0);
              }}
              className={`h-7 font-medium cursor-pointer ${
                sourceMode === 'page'
                  ? 'bg-metro-surface-alt text-metro-ink font-semibold'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              Page {pageLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAll();
                setSourceMode('custom');
                setChunkIdx(0);
              }}
              className={`h-7 font-medium border-l border-metro-border cursor-pointer ${
                sourceMode === 'custom'
                  ? 'bg-metro-surface-alt text-metro-ink font-semibold'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              Selection
            </button>
          </div>

          {sourceMode === 'page' && (
            <button
              type="button"
              onClick={() => updatePrefs({ autoAdvance: !prefs.autoAdvance })}
              aria-pressed={prefs.autoAdvance}
              title={prefs.autoAdvance ? 'Auto-advance to next page: ON' : 'Auto-advance to next page: OFF'}
              aria-label="Toggle auto-advance to next page"
              className={`h-7 w-7 border rounded-[2px] flex items-center justify-center cursor-pointer shrink-0 ${
                prefs.autoAdvance
                  ? 'border-metro-accent bg-metro-accent-soft text-metro-accent'
                  : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              <ArrowRightToLine className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Active sentence preview or custom textarea */}
        {sourceMode === 'custom' ? (
          <textarea
            rows={3}
            value={customText}
            onChange={(e) => {
              setCustomText(e.target.value);
              setChunkIdx(0);
            }}
            placeholder="Paste or select text to read…"
            className="w-full p-2 text-xs bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink resize-none focus:outline-none focus:border-metro-accent"
          />
        ) : (
          <div className="bg-metro-bg border border-metro-border rounded-[2px] p-2 space-y-1">
            <p className="text-[11px] font-serif text-metro-ink line-clamp-3 leading-snug min-h-[2.6em]">
              {currentSentence || 'No text on this page'}
            </p>
            {sentences.length > 0 && (
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-metro-muted">
                <span>
                  {chunkIdx + 1}/{sentences.length}
                </span>
                {prefs.engine === 'neural' && neuralDevice && neuralStatus === 'ready' && (
                  <span className="uppercase">{neuralDevice}</span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Speed selector */}
        <div className="flex items-center border border-metro-border rounded-[2px] overflow-hidden">
          {RATES.map((r, idx) => (
            <button
              key={r}
              type="button"
              onClick={() => updatePrefs({ rate: r })}
              className={`flex-1 h-6 text-[10px] font-mono tabular-nums cursor-pointer ${
                idx > 0 ? 'border-l border-metro-border' : ''
              } ${
                prefs.rate === r
                  ? 'bg-metro-accent-soft text-metro-accent font-semibold'
                  : 'bg-metro-bg text-metro-muted hover:text-metro-ink'
              }`}
            >
              {r}×
            </button>
          ))}
        </div>

        {/* Voice / Language selector */}
        {prefs.engine === 'browser' ? (
          browserSupported && browserVoices.length > 0 && (
            <select
              value={prefs.browserVoiceURI}
              onChange={(e) => updatePrefs({ browserVoiceURI: e.target.value })}
              aria-label="Browser voice"
              className="w-full h-7 px-2 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            >
              <option value="">Best natural voice</option>
              {browserVoices.slice(0, 28).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )
        ) : (
          <div className="grid grid-cols-[1fr_64px] gap-1.5">
            <select
              value={prefs.neuralVoice}
              onChange={(e) => updatePrefs({ neuralVoice: e.target.value })}
              aria-label="Neural voice"
              className="h-7 px-2 text-[11px] bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            >
              {NEURAL_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <select
              value={prefs.neuralLang}
              onChange={(e) => updatePrefs({ neuralLang: e.target.value })}
              aria-label="Language"
              className="h-7 px-1.5 text-[11px] font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink focus:outline-none focus:border-metro-accent"
            >
              {NEURAL_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Transport Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={sentences.length === 0 || chunkIdx <= 0}
            onClick={() => handleSkip(-1)}
            title="Previous sentence"
            aria-label="Previous sentence"
            className="h-8 w-8 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer disabled:opacity-35"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={
              sentences.length === 0 ||
              (prefs.engine === 'browser' && !browserSupported) ||
              playState === 'synthesizing'
            }
            onClick={handlePlayPause}
            className="flex-1 h-8 bg-metro-accent text-metro-accent-ink border border-metro-accent rounded-[2px] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
          >
            {playState === 'synthesizing' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating…</span>
              </>
            ) : playState === 'playing' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>{playState === 'paused' ? 'Resume' : 'Play'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={sentences.length === 0 || chunkIdx >= sentences.length - 1}
            onClick={() => handleSkip(1)}
            title="Next sentence"
            aria-label="Next sentence"
            className="h-8 w-8 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer disabled:opacity-35"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={playState === 'idle'}
            onClick={stopAll}
            title="Stop"
            aria-label="Stop"
            className="h-8 w-8 border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink rounded-[2px] flex items-center justify-center cursor-pointer disabled:opacity-35"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReadAloudPlugin;
