import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Cpu,
  Cloud,
  Check,
  Download,
  Power,
  Trash2,
  Link2,
  BookOpen,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AppSettings, CloudByokConfig, CustomMlcModelRecord } from '../db/schema';
import {
  deriveModelIdFromHfUrl,
  getAllAvailableLocalModels,
  inferModelFromHfInput,
  normalizeHfRepoUrl,
  SUPPORTED_MODEL_FAMILIES,
  WASM_LIBRARY_PRESETS,
  type WebLLMProgress,
} from '../ai/AIProvider';

interface AIConfigModalProps {
  open: boolean;
  initialTab?: 'local' | 'guide' | 'cloud';
  settings: AppSettings;
  hasWebGPU: boolean;
  loadedWebLLMModel: string | null;
  loadingWebLLM: boolean;
  webllmProgress: WebLLMProgress | null;
  webllmError: string | null;
  indexedChunkCount: number;
  onClose: () => void;
  onLoadWebLLM: (modelId: string) => void;
  onUnloadWebLLM: () => void;
  onAddCustomMlcModel: (model: CustomMlcModelRecord, loadImmediately?: boolean) => void;
  onRemoveCustomMlcModel: (modelId: string) => void;
  onToggleNeuralEmbeddings: (enable: boolean) => void;
  onSaveCloudByok: (config: CloudByokConfig) => void;
}

export const AIConfigModal: React.FC<AIConfigModalProps> = ({
  open,
  initialTab = 'local',
  settings,
  hasWebGPU,
  loadedWebLLMModel,
  loadingWebLLM,
  webllmProgress,
  webllmError,
  indexedChunkCount,
  onClose,
  onLoadWebLLM,
  onUnloadWebLLM,
  onAddCustomMlcModel,
  onRemoveCustomMlcModel,
  onToggleNeuralEmbeddings,
  onSaveCloudByok,
}) => {
  const [tab, setTab] = useState<'local' | 'guide' | 'cloud'>(initialTab);
  const [selectedModel, setSelectedModel] = useState(settings.webllmModel);
  const [cloudDraft, setCloudDraft] = useState<CloudByokConfig>(settings.cloudByok);
  const [savedNotice, setSavedNotice] = useState(false);

  // Streamlined Hugging Face MLC Model Importer state
  const [hfInput, setHfInput] = useState('');
  const [customWasmUrl, setCustomWasmUrl] = useState(WASM_LIBRARY_PRESETS[0].url);
  const [customLabel, setCustomLabel] = useState('');
  const [customId, setCustomId] = useState('');
  const [customVram, setCustomVram] = useState('~2.5 GB');
  const [customContext, setCustomContext] = useState('4K');
  const [customThinking, setCustomThinking] = useState(false);
  const [customVision, setCustomVision] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [autoMatchNotice, setAutoMatchNotice] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setCloudDraft(settings.cloudByok);
    setSelectedModel(settings.webllmModel);
  }, [settings]);

  const importedModels = useMemo(
    () => getAllAvailableLocalModels(settings.customMlcModels),
    [settings.customMlcModels]
  );

  // Keep selectedModel synced to an imported model if current selection is empty
  useEffect(() => {
    if (!selectedModel && importedModels.length > 0) {
      setSelectedModel(importedModels[0].id);
    }
  }, [importedModels, selectedModel]);

  if (!open) return null;

  const applyHfInput = (val: string) => {
    setHfInput(val);
    setCustomFormError(null);
    const trimmed = val.trim();
    if (!trimmed) {
      setAutoMatchNotice(null);
      return;
    }

    const normalized = normalizeHfRepoUrl(trimmed);
    if (normalized.startsWith('https://huggingface.co/') || normalized.startsWith('https://')) {
      const inferred = inferModelFromHfInput(trimmed);
      setCustomId(inferred.id);
      setCustomLabel(inferred.label);
      setCustomWasmUrl(inferred.modelLibUrl);
      setCustomVram(inferred.vram);
      setCustomContext(inferred.context);
      setCustomThinking(inferred.supportsThinking);
      setCustomVision(inferred.supportsVision);
      setAutoMatchNotice(
        inferred.matchedExactPrebuilt
          ? 'Verified MLC build matched — WebGPU WASM library & VRAM filled automatically.'
          : 'Architecture WASM auto-selected — verify or adjust under Advanced Runtime if needed.'
      );
    } else {
      setAutoMatchNotice(null);
    }
  };

  const submitImportedModel = (loadImmediately: boolean) => {
    const normalizedHf = normalizeHfRepoUrl(hfInput);
    const wasm = customWasmUrl.trim();

    if (!normalizedHf.startsWith('https://')) {
      setCustomFormError(
        'Enter a Hugging Face repo URL (https://huggingface.co/org/repo) or org/repo shorthand.'
      );
      return;
    }
    if (!wasm.startsWith('https://') || !wasm.endsWith('.wasm')) {
      setCustomFormError('Provide a valid https:// WebGPU .wasm runtime library URL.');
      return;
    }

    const id = (customId.trim() || deriveModelIdFromHfUrl(normalizedHf)).replace(/\s+/g, '-');
    const label = customLabel.trim() || id;

    const record: CustomMlcModelRecord = {
      id,
      label,
      hfModelUrl: normalizedHf,
      modelLibUrl: wasm,
      vram: customVram.trim() || '~3.5 GB',
      context: customContext.trim() || '4K',
      supportsThinking: customThinking,
      supportsVision: customVision,
      recommendedFor: customNote.trim() || 'Imported from Hugging Face (WebGPU MLC)',
    };

    onAddCustomMlcModel(record, loadImmediately);
    setSelectedModel(record.id);
    setHfInput('');
    setCustomLabel('');
    setCustomId('');
    setCustomNote('');
    setAutoMatchNotice(null);
    setCustomFormError(null);
  };

  const useExampleRepoInImporter = (repoSlug: string) => {
    applyHfInput(repoSlug);
    setTab('local');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Import Your AI Model"
    >
      <div
        data-ui-id="modal-ai-config"
        className="w-full max-w-2xl bg-metro-bg border border-metro-border rounded-[2px] flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-11 px-4 bg-metro-surface border-b border-metro-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-metro-accent" />
            <span className="text-sm font-bold text-metro-ink">Import &amp; Configure Your AI</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Configuration"
            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 border-b border-metro-border bg-metro-surface shrink-0">
          <button
            type="button"
            onClick={() => setTab('local')}
            className={`h-9 text-xs font-semibold flex items-center justify-center gap-1.5 border-r border-metro-border cursor-pointer whitespace-nowrap px-2 ${
              tab === 'local'
                ? 'bg-metro-bg text-metro-ink border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span>Import Local AI</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('guide')}
            className={`h-9 text-xs font-semibold flex items-center justify-center gap-1.5 border-r border-metro-border cursor-pointer whitespace-nowrap px-2 ${
              tab === 'guide'
                ? 'bg-metro-bg text-metro-ink border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Hugging Face Guide</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cloud')}
            className={`h-9 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap px-2 ${
              tab === 'cloud'
                ? 'bg-metro-bg text-metro-ink border-b-2 border-b-metro-accent'
                : 'text-metro-muted hover:text-metro-ink'
            }`}
          >
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span>Custom API</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* TAB 1: IMPORT LOCAL AI (HUGGING FACE MLC) */}
          <section
            data-ui-id="webllm-model-selector"
            className={tab === 'local' ? 'space-y-4' : 'hidden'}
          >
            {/* Runtime capability summary */}
            <div className="border border-metro-border bg-metro-surface p-3 rounded-[2px] flex items-center justify-between gap-2 flex-wrap text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-metro-ink">
                  Bring Your Own Local Model (Hugging Face MLC)
                </div>
                <div className="text-[11px] text-metro-muted">
                  No base AI providers are bundled. Import any WebGPU-compatible MLC model directly from Hugging Face.
                </div>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-metro-muted whitespace-nowrap">
                {indexedChunkCount} chunks · WebGPU: {hasWebGPU ? 'Ready' : 'Unavailable'}
              </span>
            </div>

            {/* Imported Models List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-metro-ink">Your Imported Models</span>
                <span className="text-[11px] font-mono tabular-nums text-metro-muted">
                  {importedModels.length} imported
                </span>
              </div>

              {importedModels.length === 0 ? (
                <div className="border border-dashed border-metro-border bg-metro-surface/50 p-4 rounded-[2px] text-center space-y-1.5">
                  <p className="text-xs font-medium text-metro-ink">No AI models imported yet</p>
                  <p className="text-[11px] text-metro-muted max-w-md mx-auto leading-relaxed">
                    Paste a Hugging Face MLC repository URL below to run inference locally in your browser, or open the{' '}
                    <button
                      type="button"
                      onClick={() => setTab('guide')}
                      className="text-metro-accent underline font-medium cursor-pointer"
                    >
                      Hugging Face Guide
                    </button>{' '}
                    to see supported model families and step-by-step instructions.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-metro-border border border-metro-border rounded-[2px]">
                  {importedModels.map((m) => {
                    const isSelected = selectedModel === m.id;
                    const isLoaded = loadedWebLLMModel === m.id;
                    const capabilities = [
                      `${m.vram} VRAM`,
                      `${m.context} ctx`,
                      m.supportsThinking ? 'Thinking' : null,
                      m.supportsVision ? 'Vision' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedModel(m.id)}
                        className={`p-2.5 flex items-start justify-between gap-2.5 cursor-pointer ${
                          isSelected
                            ? 'bg-metro-accent-soft'
                            : 'bg-metro-bg hover:bg-metro-surface'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <input
                            type="radio"
                            name="webllm-model"
                            checked={isSelected}
                            onChange={() => setSelectedModel(m.id)}
                            className="mt-0.5 accent-[var(--metro-accent)] shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-metro-ink truncate">
                                {m.label}
                              </span>
                              {isLoaded && (
                                <span className="text-[11px] font-mono font-semibold text-metro-success whitespace-nowrap shrink-0">
                                  Active in WebGPU
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-metro-muted font-mono tabular-nums">
                              {capabilities}
                            </div>
                            <div className="text-[11px] text-metro-muted font-mono truncate">
                              {m.hfModelUrl}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isLoaded ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnloadWebLLM();
                              }}
                              title="Unload model from GPU memory"
                              className="h-7 px-2 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-[11px] font-medium flex items-center gap-1 rounded-[2px] cursor-pointer"
                            >
                              <Power className="w-3 h-3" />
                              <span>Unload</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={loadingWebLLM || !hasWebGPU}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedModel(m.id);
                                onLoadWebLLM(m.id);
                              }}
                              className="h-7 px-2 bg-metro-accent text-metro-accent-ink text-[11px] font-semibold flex items-center gap-1 rounded-[2px] cursor-pointer disabled:opacity-45"
                            >
                              <Download className="w-3 h-3" />
                              <span>Load</span>
                            </button>
                          )}

                          <button
                            type="button"
                            title="Remove imported model"
                            aria-label={`Remove ${m.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveCustomMlcModel(m.id);
                            }}
                            className="h-7 w-7 flex items-center justify-center border border-metro-border bg-metro-bg text-metro-muted hover:text-metro-danger hover:border-metro-danger rounded-[2px] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live WebGPU download/compile progress */}
              {loadingWebLLM && webllmProgress && (
                <div className="border border-metro-border bg-metro-surface p-3 rounded-[2px] space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="truncate text-metro-ink">
                      {webllmProgress.text || 'Downloading & compiling WebGPU weights...'}
                    </span>
                    <span className="text-metro-accent font-semibold">
                      {Math.round(webllmProgress.ratio * 100)}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-metro-surface-alt border border-metro-border">
                    <div
                      className="h-full bg-metro-accent"
                      style={{ width: `${Math.min(100, Math.round(webllmProgress.ratio * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {webllmError && (
                <div className="border border-metro-danger bg-metro-surface p-2.5 text-xs text-metro-danger rounded-[2px]">
                  {webllmError}
                </div>
              )}
            </div>

            {/* Always-ready Import from Hugging Face Form */}
            <div
              data-ui-id="custom-mlc-url-loader"
              className="border border-metro-border bg-metro-surface p-3.5 rounded-[2px] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-metro-ink">
                  <Link2 className="w-3.5 h-3.5 text-metro-accent" />
                  <span>Import Model from Hugging Face</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('guide')}
                  className="text-[11px] font-semibold text-metro-accent hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>How to find models</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-metro-muted">
                  Hugging Face Repository URL or org/repo (must be MLC-compiled, ending in -MLC)
                </label>
                <input
                  type="text"
                  value={hfInput}
                  onChange={(e) => applyHfInput(e.target.value)}
                  placeholder="mlc-ai/Llama-3.2-1B-Instruct-q4f16_1-MLC  or  https://huggingface.co/..."
                  className="w-full h-8 px-2.5 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px] focus:outline-none focus:border-metro-accent"
                />
                {autoMatchNotice && (
                  <p className="text-[11px] text-metro-accent">{autoMatchNotice}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-medium text-metro-muted">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Auto-filled from repository"
                    className="w-full h-8 px-2 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-metro-muted">
                    Architecture WASM
                  </label>
                  <select
                    aria-label="Select architecture WASM library"
                    value={
                      WASM_LIBRARY_PRESETS.some((p) => p.url === customWasmUrl)
                        ? customWasmUrl
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        setCustomWasmUrl(e.target.value);
                        setCustomFormError(null);
                      }
                    }}
                    className="w-full h-8 px-2 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                  >
                    <option value="">Custom .wasm URL</option>
                    {WASM_LIBRARY_PRESETS.map((p) => (
                      <option key={p.id} value={p.url}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Collapsible Advanced Runtime Options */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-[11px] font-medium text-metro-muted hover:text-metro-ink flex items-center gap-1 cursor-pointer"
                >
                  {showAdvanced ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Advanced Runtime &amp; Custom .wasm Override</span>
                </button>

                {showAdvanced && (
                  <div className="mt-2.5 pt-2.5 border-t border-metro-border space-y-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-metro-muted">
                        WebGPU .wasm Model Library URL
                      </label>
                      <input
                        type="url"
                        value={customWasmUrl}
                        onChange={(e) => {
                          setCustomWasmUrl(e.target.value);
                          setCustomFormError(null);
                        }}
                        placeholder="https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/...webgpu.wasm"
                        className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-metro-muted">
                          Model ID
                        </label>
                        <input
                          type="text"
                          value={customId}
                          onChange={(e) => setCustomId(e.target.value)}
                          placeholder="Auto-derived"
                          className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-metro-muted">
                          Est. VRAM
                        </label>
                        <input
                          type="text"
                          value={customVram}
                          onChange={(e) => setCustomVram(e.target.value)}
                          placeholder="~3.5 GB"
                          className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-metro-muted">
                          Context Window
                        </label>
                        <input
                          type="text"
                          value={customContext}
                          onChange={(e) => setCustomContext(e.target.value)}
                          placeholder="4K"
                          className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs text-metro-ink">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={customThinking}
                          onChange={(e) => setCustomThinking(e.target.checked)}
                          className="accent-[var(--metro-accent)]"
                        />
                        <span>Reasoning / Thinking model</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={customVision}
                          onChange={(e) => setCustomVision(e.target.checked)}
                          className="accent-[var(--metro-accent)]"
                        />
                        <span>Multimodal Vision (VLM)</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {customFormError && (
                <div className="text-xs text-metro-danger font-medium">{customFormError}</div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => submitImportedModel(false)}
                  className="h-8 px-3 border border-metro-border bg-metro-bg text-metro-ink hover:bg-metro-surface-alt text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Save to Library
                </button>
                <button
                  type="button"
                  disabled={loadingWebLLM || !hasWebGPU}
                  onClick={() => submitImportedModel(true)}
                  className="h-8 px-3 bg-metro-accent text-metro-accent-ink text-xs font-semibold flex items-center gap-1.5 rounded-[2px] cursor-pointer disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{loadingWebLLM ? 'Loading...' : 'Import & Load'}</span>
                </button>
              </div>
            </div>

            {/* Local Embeddings Setting */}
            <label className="flex items-center gap-2 text-xs text-metro-ink cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={settings.useTransformersEmbeddings}
                onChange={(e) => onToggleNeuralEmbeddings(e.target.checked)}
                className="accent-[var(--metro-accent)]"
              />
              <span>Enable Transformers.js neural vector embeddings (MiniLM) for PDF retrieval</span>
            </label>
          </section>

          {/* TAB 2: HOW TO ADD MODELS FROM HUGGING FACE & SUPPORTED MODELS */}
          <section
            data-ui-id="hf-import-guide"
            className={tab === 'guide' ? 'space-y-4' : 'hidden'}
          >
            {/* Step-by-step instructions */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-metro-ink">
                How to Import Models from Hugging Face
              </h3>
              <ol className="space-y-2 text-xs text-metro-ink">
                <li className="border border-metro-border bg-metro-surface p-2.5 rounded-[2px] flex items-start gap-2.5">
                  <span className="font-mono font-bold text-metro-accent shrink-0">01.</span>
                  <div className="space-y-0.5">
                    <div className="font-semibold">Find an MLC-compiled repository on Hugging Face</div>
                    <p className="text-[11px] text-metro-muted leading-relaxed">
                      Visit <span className="font-mono text-metro-ink">huggingface.co/mlc-ai</span> or search Hugging Face for <span className="font-mono text-metro-ink">-q4f16_1-MLC</span>. Community fine-tunes compiled with MLC-LLM also work as long as the repo contains <span className="font-mono text-metro-ink">mlc-chat-config.json</span> and <span className="font-mono text-metro-ink">ndarray-cache.json</span>.
                    </p>
                  </div>
                </li>
                <li className="border border-metro-border bg-metro-surface p-2.5 rounded-[2px] flex items-start gap-2.5">
                  <span className="font-mono font-bold text-metro-accent shrink-0">02.</span>
                  <div className="space-y-0.5">
                    <div className="font-semibold">Copy the repository URL or org/repo name</div>
                    <p className="text-[11px] text-metro-muted leading-relaxed">
                      Copy either the full browser URL (e.g. <span className="font-mono text-metro-ink">https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC</span>) or shorthand (<span className="font-mono text-metro-ink">mlc-ai/Qwen3-1.7B-q4f16_1-MLC</span>).
                    </p>
                  </div>
                </li>
                <li className="border border-metro-border bg-metro-surface p-2.5 rounded-[2px] flex items-start gap-2.5">
                  <span className="font-mono font-bold text-metro-accent shrink-0">03.</span>
                  <div className="space-y-0.5">
                    <div className="font-semibold">Paste into Import Local AI &amp; match the WASM runtime</div>
                    <p className="text-[11px] text-metro-muted leading-relaxed">
                      Paste the link in the <strong className="text-metro-ink">Import Local AI</strong> tab. Lexicon automatically selects the matching WebGPU <span className="font-mono text-metro-ink">.wasm</span> runtime for Llama, Qwen, Mistral, Gemma, Phi, and SmolLM architectures (or override with a custom <span className="font-mono text-metro-ink">.wasm</span> URL under Advanced).
                    </p>
                  </div>
                </li>
                <li className="border border-metro-border bg-metro-surface p-2.5 rounded-[2px] flex items-start gap-2.5">
                  <span className="font-mono font-bold text-metro-accent shrink-0">04.</span>
                  <div className="space-y-0.5">
                    <div className="font-semibold">Download once, run offline in WebGPU</div>
                    <p className="text-[11px] text-metro-muted leading-relaxed">
                      Click <strong className="text-metro-ink">Import &amp; Load</strong>. Weights stream directly from Hugging Face into your browser cache (IndexedDB) so subsequent study sessions load locally without re-downloading.
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            {/* Supported Model Families Reference */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-metro-ink">
                  Supported Model Families &amp; Formats
                </h3>
                <span className="text-[11px] text-metro-muted">
                  Click any repo slug to pre-fill the importer
                </span>
              </div>

              <div className="divide-y divide-metro-border border border-metro-border rounded-[2px]">
                {SUPPORTED_MODEL_FAMILIES.map((item) => (
                  <div key={item.family} className="p-2.5 bg-metro-bg space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-metro-ink">{item.family}</span>
                      <span className="text-[11px] font-mono tabular-nums text-metro-muted">
                        {item.quantizations} · {item.vramRange} VRAM
                      </span>
                    </div>
                    <div className="text-[11px] text-metro-muted leading-snug">
                      <strong className="text-metro-ink font-medium">Architectures:</strong> {item.architectures} — {item.notes}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {item.exampleRepos.map((repo) => (
                        <button
                          key={repo}
                          type="button"
                          onClick={() => useExampleRepoInImporter(repo)}
                          title={`Fill ${repo} in the Import Local AI form`}
                          className="text-[11px] font-mono text-metro-accent hover:underline bg-metro-surface border border-metro-border px-1.5 py-0.5 rounded-[2px] cursor-pointer"
                        >
                          {repo}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Unsupported formats & browser compatibility note */}
            <div className="border border-metro-border bg-metro-surface p-3 rounded-[2px] flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-metro-accent shrink-0 mt-0.5" />
              <div className="space-y-1 text-[11px] text-metro-muted leading-relaxed">
                <div className="font-semibold text-metro-ink">
                  Not Supported Directly (Conversion Required)
                </div>
                <p>
                  Raw PyTorch <span className="font-mono text-metro-ink">.safetensors</span>, llama.cpp <span className="font-mono text-metro-ink">.gguf</span>, and <span className="font-mono text-metro-ink">.onnx</span> repositories cannot execute directly inside WebGPU WebLLM. Convert custom fine-tunes using <span className="font-mono text-metro-ink">mlc_llm convert_weight</span> and upload to Hugging Face first. Requires Chrome 113+, Edge 113+, or Safari 26+ with WebGPU enabled.
                </p>
              </div>
            </div>
          </section>

          {/* TAB 3: OPTIONAL CUSTOM API (BYOK) */}
          <section
            data-ui-id="cloud-byok-settings"
            className={tab === 'cloud' ? 'space-y-3' : 'hidden'}
          >
            <div className="border border-metro-border bg-metro-surface p-3 rounded-[2px] text-xs text-metro-muted leading-relaxed">
              Optionally connect your own external or self-hosted API endpoint (such as Ollama, vLLM, LM Studio, or a personal cloud API). No base providers are pre-configured; credentials stay solely in your browser&apos;s IndexedDB.
            </div>

            <label className="flex items-center justify-between border border-metro-border p-2.5 rounded-[2px] cursor-pointer">
              <span className="text-xs font-semibold text-metro-ink">
                Enable custom external API endpoint
              </span>
              <input
                type="checkbox"
                checked={cloudDraft.enabled}
                onChange={(e) => setCloudDraft({ ...cloudDraft, enabled: e.target.checked })}
                className="accent-[var(--metro-accent)]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-metro-muted">API Format</label>
                <select
                  value={cloudDraft.provider}
                  onChange={(e) =>
                    setCloudDraft({
                      ...cloudDraft,
                      provider: e.target.value as CloudByokConfig['provider'],
                    })
                  }
                  className="w-full h-8 px-2 text-xs bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                >
                  <option value="openai">OpenAI-Compatible (/v1/chat/completions)</option>
                  <option value="anthropic">Anthropic Messages Format</option>
                  <option value="gemini">Google Gemini REST Format</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-metro-muted">Model ID</label>
                <input
                  type="text"
                  value={cloudDraft.model}
                  onChange={(e) => setCloudDraft({ ...cloudDraft, model: e.target.value })}
                  placeholder="Enter your model identifier"
                  className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-metro-muted">Endpoint URL</label>
              <input
                type="url"
                value={cloudDraft.endpoint}
                onChange={(e) => setCloudDraft({ ...cloudDraft, endpoint: e.target.value })}
                placeholder="https://your-endpoint/v1/chat/completions"
                className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-metro-muted">
                API Key (Stored locally only)
              </label>
              <input
                type="password"
                value={cloudDraft.apiKey}
                onChange={(e) => setCloudDraft({ ...cloudDraft, apiKey: e.target.value })}
                placeholder="Enter personal API key"
                autoComplete="off"
                className="w-full h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border text-metro-ink rounded-[2px]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-metro-success font-medium">
                {savedNotice ? 'Custom API settings saved locally.' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSaveCloudByok(cloudDraft);
                  setSavedNotice(true);
                  setTimeout(() => setSavedNotice(false), 2000);
                }}
                className="h-8 px-3.5 bg-metro-accent text-metro-accent-ink text-xs font-semibold flex items-center gap-1.5 rounded-[2px] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Custom API</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
