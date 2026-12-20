import {
  CreateWebWorkerMLCEngine,
  ModelType,
  prebuiltAppConfig,
  type AppConfig,
  type ModelRecord,
  type WebWorkerMLCEngine,
} from '@mlc-ai/web-llm';
import type {
  CitationRef,
  CloudByokConfig,
  CustomMlcModelRecord,
  LexiconDocument,
  MCQQuestion,
  RagScope,
} from '../db/schema';
import type { IndexedChunkInput, RagSearchHit } from '../workers/rag.worker';
import type { GeneratedClozeItem, GeneratedMCQItem } from '../workers/llm.worker';

export interface WebLLMProgress {
  text: string;
  ratio: number;
}

export interface LocalModelSpec {
  id: string;
  label: string;
  vram: string;
  context: string;
  isUserAdded: boolean;
  hfModelUrl: string;
  modelLibUrl: string;
  supportsThinking?: boolean;
  supportsVision?: boolean;
  recommendedFor: string;
}

export interface WasmLibraryPreset {
  id: string;
  label: string;
  architecture: string;
  url: string;
}

export interface SupportedModelFamily {
  family: string;
  architectures: string;
  quantizations: string;
  vramRange: string;
  exampleRepos: string[];
  notes: string;
}

/**
 * Look up an exact verified WebGPU .wasm library URL from the installed
 * @mlc-ai/web-llm prebuiltAppConfig so WASM ABI always matches the runtime.
 */
function findVerifiedWasmUrl(pattern: RegExp, fallback: string): string {
  const match = prebuiltAppConfig.model_list.find(
    (r) => pattern.test(r.model_id) && typeof r.model_lib === 'string' && r.model_lib.endsWith('.wasm')
  );
  return match?.model_lib ?? fallback;
}

export const WASM_LIBRARY_PRESETS: WasmLibraryPreset[] = [
  {
    id: 'llama-3.2-1b',
    label: 'Llama 3.2 1B (q4f16_1)',
    architecture: 'Llama 3.2 1B',
    url: findVerifiedWasmUrl(
      /^Llama-3\.2-1B-Instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Llama-3.2-1B-Instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'llama-3.2-3b',
    label: 'Llama 3.2 3B (q4f16_1)',
    architecture: 'Llama 3.2 3B',
    url: findVerifiedWasmUrl(
      /^Llama-3\.2-3B-Instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Llama-3.2-3B-Instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'llama-3.1-8b',
    label: 'Llama 3 / 3.1 8B & OpenBioLLM (q4f16_1)',
    architecture: 'Llama 3 / 3.1 8B',
    url: findVerifiedWasmUrl(
      /^Llama-3\.1-8B-Instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Llama-3_1-8B-Instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'qwen3-1.7b',
    label: 'Qwen 3 1.7B (q4f16_1)',
    architecture: 'Qwen 3 1.7B',
    url: findVerifiedWasmUrl(
      /^Qwen3-1\.7B-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'qwen3-4b',
    label: 'Qwen 3 4B (q4f16_1)',
    architecture: 'Qwen 3 4B',
    url: findVerifiedWasmUrl(
      /^Qwen3-4B-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen3-4B-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'qwen2.5-3b',
    label: 'Qwen 2.5 3B (q4f16_1)',
    architecture: 'Qwen 2.5 3B',
    url: findVerifiedWasmUrl(
      /^Qwen2\.5-3B-Instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen2.5-3B-Instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'mistral-7b',
    label: 'Mistral 7B / BioMistral 7B (q4f16_1)',
    architecture: 'Mistral 7B',
    url: findVerifiedWasmUrl(
      /^Mistral-7B-Instruct-v0\.3-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Mistral-7B-Instruct-v0.3-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'gemma-2-2b',
    label: 'Gemma 2 2B / MedGemma (q4f16_1)',
    architecture: 'Gemma 2 2B',
    url: findVerifiedWasmUrl(
      /^gemma-2-2b-it-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/gemma-2-2b-it-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'phi-3.5-mini',
    label: 'Phi-3.5 / Phi-4 Mini (q4f16_1)',
    architecture: 'Phi-3.5 Mini',
    url: findVerifiedWasmUrl(
      /^Phi-3\.5-mini-instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Phi-3.5-mini-instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
  {
    id: 'phi-3.5-vision',
    label: 'Phi-3.5 Vision Multimodal (q4f16_1)',
    architecture: 'Phi-3.5 Vision',
    url: findVerifiedWasmUrl(
      /^Phi-3\.5-vision-instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Phi-3.5-vision-instruct-q4f16_1_cs4k-webgpu.wasm'
    ),
  },
  {
    id: 'smollm2-1.7b',
    label: 'SmolLM2 1.7B Ultra-Light (q4f16_1)',
    architecture: 'SmolLM2 1.7B',
    url: findVerifiedWasmUrl(
      /^SmolLM2-1\.7B-Instruct-q4f16_1-MLC$/i,
      'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/SmolLM2-1.7B-Instruct-q4f16_1_cs1k-webgpu.wasm'
    ),
  },
];

export const SUPPORTED_MODEL_FAMILIES: SupportedModelFamily[] = [
  {
    family: 'Llama 3 / 3.1 / 3.2',
    architectures: '1B, 3B, 8B Instruct & fine-tunes (e.g. Hermes, OpenBioLLM)',
    quantizations: 'q4f16_1-MLC, q4f32_1-MLC',
    vramRange: '0.9 – 4.6 GB',
    exampleRepos: [
      'mlc-ai/Llama-3.2-1B-Instruct-q4f16_1-MLC',
      'mlc-ai/Llama-3.2-3B-Instruct-q4f16_1-MLC',
      'mlc-ai/Llama-3.1-8B-Instruct-q4f16_1-MLC',
    ],
    notes: 'Fast general recall, structured JSON quizzes, and biomedical fine-tunes.',
  },
  {
    family: 'Qwen 2.5 & Qwen 3',
    architectures: '0.5B, 1.5B, 1.7B, 3B, 4B, 7B (including Reasoning / Thinking)',
    quantizations: 'q4f16_1-MLC, q4f32_1-MLC',
    vramRange: '0.6 – 4.5 GB',
    exampleRepos: [
      'mlc-ai/Qwen3-1.7B-q4f16_1-MLC',
      'mlc-ai/Qwen3-4B-q4f16_1-MLC',
      'mlc-ai/Qwen2.5-3B-Instruct-q4f16_1-MLC',
    ],
    notes: 'Strong analytical reasoning, multi-step explanations, and dense textbooks.',
  },
  {
    family: 'Mistral & BioMistral',
    architectures: 'Mistral 7B v0.2 / v0.3 & PubMed domain fine-tunes',
    quantizations: 'q4f16_1-MLC',
    vramRange: '4.2 – 4.6 GB',
    exampleRepos: [
      'mlc-ai/Mistral-7B-Instruct-v0.3-q4f16_1-MLC',
      'mlc-ai/BioMistral-7B-q4f16_1-MLC',
    ],
    notes: 'Great for clinical terminology, long-form synthesis, and STEM prose.',
  },
  {
    family: 'Gemma 2 & MedGemma',
    architectures: 'Gemma 2 2B / 9B & clinical instruction fine-tunes',
    quantizations: 'q4f16_1-MLC, q4f32_1-MLC',
    vramRange: '1.8 – 5.2 GB',
    exampleRepos: ['mlc-ai/gemma-2-2b-it-q4f16_1-MLC'],
    notes: 'Clean textbook summarization and crisp flashcard phrasing.',
  },
  {
    family: 'Phi-3.5 / Phi-4 & Vision',
    architectures: 'Phi-3.5 Mini (3.8B), Phi-3.5 Vision (Multimodal)',
    quantizations: 'q4f16_1-MLC',
    vramRange: '2.5 – 4.4 GB',
    exampleRepos: [
      'mlc-ai/Phi-3.5-mini-instruct-q4f16_1-MLC',
      'mlc-ai/Phi-3.5-vision-instruct-q4f16_1-MLC',
    ],
    notes: 'Strong STEM vignette reasoning plus optional local diagram/table vision.',
  },
  {
    family: 'SmolLM2 & DeepSeek-R1-Distill',
    architectures: 'SmolLM2 360M / 1.7B, DeepSeek-R1-Distill-Qwen 1.5B / 7B',
    quantizations: 'q4f16_1-MLC',
    vramRange: '0.4 – 4.4 GB',
    exampleRepos: [
      'mlc-ai/SmolLM2-1.7B-Instruct-q4f16_1-MLC',
      'mlc-ai/DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC',
    ],
    notes: 'Ultra-lightweight models for low-RAM laptops or step-by-step distills.',
  },
];

function parseVramMb(vram: string): number {
  const match = vram.match(/([\d.]+)/);
  if (!match) return 4096;
  const gb = parseFloat(match[1]);
  return Number.isFinite(gb) ? Math.round(gb * 1024) : 4096;
}

function parseContextTokens(ctx: string): number {
  const match = ctx.match(/(\d+)\s*K/i);
  if (match) return parseInt(match[1], 10) * 1024;
  const num = parseInt(ctx, 10);
  return Number.isFinite(num) && num >= 512 ? num : 4096;
}

/**
 * Normalizes either a full Hugging Face URL or shorthand `org/repo` into
 * a canonical https://huggingface.co/org/repo URL.
 */
export function normalizeHfRepoUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
      .replace(/^http:\/\//i, 'https://')
      .replace(/\/(tree|blob)\/[^/]+.*$/i, '');
  }
  if (/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(trimmed)) {
    return `https://huggingface.co/${trimmed}`;
  }
  return trimmed;
}

export function deriveModelIdFromHfUrl(hfUrl: string): string {
  const normalized = normalizeHfRepoUrl(hfUrl);
  const parts = normalized.split('/').filter(Boolean);
  const last = parts[parts.length - 1] ?? 'Imported-MLC-Model';
  return last.replace(/[^A-Za-z0-9._-]/g, '-');
}

export interface InferredHfModelMeta {
  hfModelUrl: string;
  id: string;
  label: string;
  modelLibUrl: string;
  vram: string;
  context: string;
  supportsThinking: boolean;
  supportsVision: boolean;
  matchedExactPrebuilt: boolean;
}

/**
 * Inspects a Hugging Face repo URL or `org/repo` string and auto-matches the
 * exact WebLLM prebuilt runtime WASM library (or best-fit architecture WASM).
 */
export function inferModelFromHfInput(rawInput: string): InferredHfModelMeta {
  const hfModelUrl = normalizeHfRepoUrl(rawInput);
  const id = deriveModelIdFromHfUrl(hfModelUrl);
  const label = id.replace(/-q\d+f\d+_\d+-MLC$/i, '').replace(/[-_]+/g, ' ').trim() || id;
  const lower = id.toLowerCase();

  // 1. Check for exact match inside @mlc-ai/web-llm's verified registry
  const exact = prebuiltAppConfig.model_list.find(
    (r) =>
      r.model_id.toLowerCase() === lower ||
      r.model.replace(/\/+$/, '').toLowerCase() === hfModelUrl.toLowerCase()
  );

  if (exact && exact.model_lib) {
    const vramGb = exact.vram_required_MB
      ? `~${(exact.vram_required_MB / 1024).toFixed(1)} GB`
      : '~3.5 GB';
    return {
      hfModelUrl: exact.model.replace(/\/+$/, ''),
      id: exact.model_id,
      label,
      modelLibUrl: exact.model_lib,
      vram: vramGb,
      context: exact.overrides?.context_window_size
        ? `${Math.round(exact.overrides.context_window_size / 1024)}K`
        : '4K',
      supportsThinking: /qwen3|deepseek-r1|reasoning/i.test(lower),
      supportsVision: exact.model_type === ModelType.VLM || /vision|vl\b/i.test(lower),
      matchedExactPrebuilt: true,
    };
  }

  // 2. Infer closest architecture WASM preset by repo naming conventions
  let preset = WASM_LIBRARY_PRESETS[0];
  let vram = '~3.5 GB';

  if (/phi-?3\.?5.*vision|vision/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'phi-3.5-vision') ?? preset;
    vram = '~4.4 GB';
  } else if (/phi-?3|phi-?4/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'phi-3.5-mini') ?? preset;
    vram = '~3.4 GB';
  } else if (/mistral|biomistral/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'mistral-7b') ?? preset;
    vram = '~4.3 GB';
  } else if (/gemma|medgemma/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'gemma-2-2b') ?? preset;
    vram = '~2.4 GB';
  } else if (/qwen3.*4b|qwen-?3\.?5/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'qwen3-4b') ?? preset;
    vram = '~3.6 GB';
  } else if (/qwen3/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'qwen3-1.7b') ?? preset;
    vram = '~2.0 GB';
  } else if (/qwen/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'qwen2.5-3b') ?? preset;
    vram = '~2.5 GB';
  } else if (/smollm/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'smollm2-1.7b') ?? preset;
    vram = '~1.4 GB';
  } else if (/llama-?3\.?2-?1b/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'llama-3.2-1b') ?? preset;
    vram = '~0.9 GB';
  } else if (/llama-?3\.?2-?3b/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'llama-3.2-3b') ?? preset;
    vram = '~2.2 GB';
  } else if (/llama|openbiollm|meditron/i.test(lower)) {
    preset = WASM_LIBRARY_PRESETS.find((p) => p.id === 'llama-3.1-8b') ?? preset;
    vram = '~4.6 GB';
  }

  return {
    hfModelUrl,
    id,
    label,
    modelLibUrl: preset.url,
    vram,
    context: '4K',
    supportsThinking: /qwen3|deepseek-r1|think/i.test(lower),
    supportsVision: /vision|vlm/i.test(lower),
    matchedExactPrebuilt: false,
  };
}

export function customRecordToLocalSpec(rec: CustomMlcModelRecord): LocalModelSpec {
  return {
    id: rec.id,
    label: rec.label,
    vram: rec.vram || '~4.0 GB',
    context: rec.context || '4K',
    isUserAdded: true,
    hfModelUrl: rec.hfModelUrl,
    modelLibUrl: rec.modelLibUrl,
    supportsThinking: rec.supportsThinking,
    supportsVision: rec.supportsVision,
    recommendedFor: rec.recommendedFor || 'User-imported Hugging Face MLC model',
  };
}

export function specToModelRecord(spec: LocalModelSpec): ModelRecord | null {
  if (!spec.hfModelUrl || !spec.modelLibUrl) return null;
  return {
    model: spec.hfModelUrl.trim(),
    model_id: spec.id,
    model_lib: spec.modelLibUrl.trim(),
    vram_required_MB: parseVramMb(spec.vram),
    low_resource_required: parseVramMb(spec.vram) <= 2400,
    required_features: ['shader-f16'],
    model_type: spec.supportsVision ? ModelType.VLM : ModelType.LLM,
    overrides: {
      context_window_size: parseContextTokens(spec.context),
    },
  };
}

/**
 * Builds a streamlined WebLLM AppConfig exclusively from user-imported
 * Hugging Face MLC models.
 */
export function buildCustomAppConfig(
  userCustomModels: CustomMlcModelRecord[] = []
): AppConfig {
  const modelList: ModelRecord[] = [];
  for (const userRec of userCustomModels) {
    const rec = specToModelRecord(customRecordToLocalSpec(userRec));
    if (rec) modelList.push(rec);
  }
  return {
    ...prebuiltAppConfig,
    model_list: modelList,
  };
}

export function getAllAvailableLocalModels(
  userCustomModels: CustomMlcModelRecord[] = []
): LocalModelSpec[] {
  return userCustomModels.map(customRecordToLocalSpec);
}

class WorkerRpc {
  private worker: Worker;
  private pending = new Map<
    string,
    {
      resolve: (val: unknown) => void;
      reject: (err: Error) => void;
    }
  >();

  constructor(worker: Worker) {
    this.worker = worker;
    this.worker.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        requestId?: string;
        ok?: boolean;
        result?: unknown;
        error?: string;
      };
      if (!data?.requestId) return;
      const entry = this.pending.get(data.requestId);
      if (!entry) return;

      this.pending.delete(data.requestId);
      if (data.ok) {
        entry.resolve(data.result);
      } else {
        entry.reject(new Error(data.error ?? 'Worker error'));
      }
    };
  }

  call<T>(type: string, payload: unknown): Promise<T> {
    const requestId = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.worker.postMessage({ requestId, type, payload });
    });
  }
}

function tryExtractJsonArray(raw: string): unknown[] | null {
  try {
    const start = raw.indexOf('[');
    const end = raw.lastIndexOf(']');
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(raw.slice(start, end + 1));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function formatCitationTag(hit: RagSearchHit, multiDoc: boolean): string {
  if (multiDoc) {
    const shortTitle = hit.docTitle.split(/\s+/).slice(0, 3).join(' ');
    return `[${shortTitle} · p. ${hit.page}]`;
  }
  return `[p. ${hit.page}]`;
}

/**
 * Strictly optional Cloud BYOK call — never invoked unless user explicitly
 * configures a key and activates Cloud BYOK or clicks Escalate to Cloud.
 */
async function callCloudByok(
  config: CloudByokConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('Cloud BYOK requires an API key in AI Engine Config.');
  }

  if (config.provider === 'anthropic') {
    const endpoint = config.endpoint.trim() || 'https://api.anthropic.com/v1/messages';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model || 'claude-3-5-haiku-latest',
        max_tokens: 900,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!resp.ok) throw new Error(`Cloud BYOK HTTP ${resp.status}`);
    const json = (await resp.json()) as { content?: Array<{ text?: string }> };
    return json.content?.[0]?.text ?? '';
  }

  if (config.provider === 'gemini') {
    const model = config.model || 'gemini-2.5-flash';
    const endpoint =
      config.endpoint.trim() ||
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      }),
    });
    if (!resp.ok) throw new Error(`Cloud BYOK HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }

  const endpoint = config.endpoint.trim() || 'https://api.openai.com/v1/chat/completions';
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      temperature: 0.25,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) throw new Error(`Cloud BYOK HTTP ${resp.status}`);
  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content ?? '';
}

export class LexiconAIProvider {
  private ragWorker: Worker | null = null;
  private ragRpc: WorkerRpc | null = null;
  private localFallbackWorker: Worker | null = null;
  private localFallbackRpc: WorkerRpc | null = null;
  private webllmWorker: Worker | null = null;
  private webllmEngine: WebWorkerMLCEngine | null = null;
  private loadedWebLlmModel: string | null = null;
  private loadedModelSpec: LocalModelSpec | null = null;
  private indexedChunkCount = 0;

  private ensureRagRpc(): WorkerRpc {
    if (!this.ragRpc) {
      this.ragWorker = new Worker(new URL('../workers/rag.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.ragRpc = new WorkerRpc(this.ragWorker);
    }
    return this.ragRpc;
  }

  private ensureFallbackRpc(): WorkerRpc {
    if (!this.localFallbackRpc) {
      this.localFallbackWorker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.localFallbackRpc = new WorkerRpc(this.localFallbackWorker);
    }
    return this.localFallbackRpc;
  }

  async terminateIdleWorkers(): Promise<void> {
    await this.unloadWebLLM();
    if (this.ragWorker) {
      this.ragWorker.terminate();
      this.ragWorker = null;
      this.ragRpc = null;
      this.indexedChunkCount = 0;
    }
    if (this.localFallbackWorker) {
      this.localFallbackWorker.terminate();
      this.localFallbackWorker = null;
      this.localFallbackRpc = null;
    }
  }

  getActiveLocalModel(): string | null {
    return this.loadedWebLlmModel;
  }

  getActiveModelSpec(): LocalModelSpec | null {
    return this.loadedModelSpec;
  }

  getIndexedChunkCount(): number {
    return this.indexedChunkCount;
  }

  async indexAllDocuments(
    docs: LexiconDocument[]
  ): Promise<{ indexedCount: number; durationMs: number }> {
    const MAX_CHUNKS_PER_DOC = 450;
    const MAX_TOTAL_CHUNKS = 1800;
    const chunks: IndexedChunkInput[] = [];
    for (const doc of docs) {
      if (chunks.length >= MAX_TOTAL_CHUNKS) break;
      let docCount = 0;
      for (const page of doc.pages) {
        if (docCount >= MAX_CHUNKS_PER_DOC || chunks.length >= MAX_TOTAL_CHUNKS) break;
        if (page.paragraphs.length === 0) continue;
        for (const para of page.paragraphs) {
          if (docCount >= MAX_CHUNKS_PER_DOC || chunks.length >= MAX_TOTAL_CHUNKS) break;
          if (para.text.trim().length < 18) continue;
          chunks.push({
            id: `${doc.id}:${para.id}`,
            docId: doc.id,
            docTitle: doc.title,
            folder: doc.folder,
            page: page.page,
            paragraphId: para.id,
            text: para.text.slice(0, 1200),
            bbox: para.bbox,
          });
          docCount += 1;
        }
      }
    }
    const res = await this.ensureRagRpc().call<{ indexedCount: number; durationMs: number }>(
      'INDEX_CHUNKS',
      chunks
    );
    this.indexedChunkCount = res.indexedCount;
    return res;
  }

  async setNeuralEmbeddings(enable: boolean): Promise<boolean> {
    const res = await this.ensureRagRpc().call<{ neuralActive: boolean }>(
      'ENABLE_NEURAL_EMBEDDINGS',
      { enable }
    );
    return res.neuralActive;
  }

  async checkWebGPU(): Promise<{ hasWebGPU: boolean; loadedModelId: string | null }> {
    const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
    return {
      hasWebGPU,
      loadedModelId: this.loadedWebLlmModel,
    };
  }

  /**
   * Loads a user-imported Hugging Face MLC model via CreateWebWorkerMLCEngine.
   */
  async loadWebLLMModel(
    modelId: string,
    onProgress: (p: WebLLMProgress) => void,
    userCustomModels: CustomMlcModelRecord[] = []
  ): Promise<string> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      throw new Error(
        'WebGPU is not available in this browser. Enable WebGPU (Chrome/Edge/Safari) to load imported local models.'
      );
    }

    const mergedConfig = buildCustomAppConfig(userCustomModels);
    const hasRecord = mergedConfig.model_list.some((r) => r.model_id === modelId);
    if (!hasRecord) {
      throw new Error(
        `Model "${modelId}" has not been imported yet. Paste its Hugging Face MLC repository URL to import and load it.`
      );
    }

    await this.unloadWebLLM();

    const worker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.webllmWorker = worker;

    try {
      this.webllmEngine = await CreateWebWorkerMLCEngine(worker, modelId, {
        appConfig: mergedConfig,
        initProgressCallback: (report) => {
          onProgress({ text: report.text, ratio: report.progress });
        },
      });
      this.loadedWebLlmModel = modelId;
      this.loadedModelSpec =
        getAllAvailableLocalModels(userCustomModels).find((m) => m.id === modelId) ?? null;
      return modelId;
    } catch (err) {
      worker.terminate();
      this.webllmWorker = null;
      this.webllmEngine = null;
      this.loadedWebLlmModel = null;
      this.loadedModelSpec = null;
      throw err;
    }
  }

  async unloadWebLLM(): Promise<void> {
    if (this.webllmEngine) {
      try {
        await this.webllmEngine.unload();
      } catch {
        // ignore unload errors on terminated workers
      }
      this.webllmEngine = null;
    }
    if (this.webllmWorker) {
      this.webllmWorker.terminate();
      this.webllmWorker = null;
    }
    this.loadedWebLlmModel = null;
    this.loadedModelSpec = null;
  }

  async searchRag(params: {
    query: string;
    scope: RagScope;
    docId: string;
    folder: string;
    page: number;
    limit?: number;
  }): Promise<RagSearchHit[]> {
    return this.ensureRagRpc().call<RagSearchHit[]>('SEARCH', params);
  }

  async answerQuery(params: {
    prompt: string;
    scope: RagScope;
    doc: LexiconDocument;
    page: number;
    depth: number;
    socratic: boolean;
    cloudByok: CloudByokConfig;
    forceCloud?: boolean;
    focusHits?: RagSearchHit[];
  }): Promise<{ content: string; citations: CitationRef[]; engineLabel: string }> {
    const hits =
      params.focusHits && params.focusHits.length > 0
        ? params.focusHits
        : await this.searchRag({
            query: params.prompt,
            scope: params.scope,
            docId: params.doc.id,
            folder: params.doc.folder,
            page: params.page,
            limit: params.scope === 'folder' ? 8 : 5,
          });

    const citations: CitationRef[] = hits.map((h) => ({
      id: h.id,
      docId: h.docId,
      docTitle: h.docTitle,
      page: h.page,
      snippet: h.text,
      bbox: h.bbox,
    }));

    const multiDoc = params.scope === 'folder' && !(params.focusHits && params.focusHits.length > 0);

    if ((params.forceCloud || params.cloudByok.enabled) && params.cloudByok.apiKey.trim()) {
      const contextBlock = hits
        .map((h) => `[${multiDoc ? `${h.docTitle} · ` : ''}p. ${h.page}] ${h.text}`)
        .join('\n\n');
      const systemPrompt = params.socratic
        ? 'You are a Socratic academic & clinical tutor. Respond with 2 focused questions grounded in the excerpts and cite pages as [p. X].'
        : `You are a concise academic & clinical study companion. Explanation depth: ${params.depth}/5. Ground every sentence in the excerpts and cite pages explicitly as [p. X].`;

      const text = await callCloudByok(
        params.cloudByok,
        systemPrompt,
        `Context Excerpts:\n${contextBlock}\n\nQuestion: ${params.prompt}`
      );
      return {
        content: text || 'No response returned from Cloud BYOK endpoint.',
        citations,
        engineLabel: `Cloud BYOK · ${params.cloudByok.model}`,
      };
    }

    if (this.webllmEngine && this.loadedWebLlmModel) {
      const contextBlock = hits
        .slice(0, 6)
        .map((h) => `${formatCitationTag(h, multiDoc)} ${h.text}`)
        .join('\n\n');
      const systemPrompt = params.socratic
        ? 'You are a Socratic academic & clinical tutor. Guide the learner with 2 sharp questions grounded strictly in the provided excerpts. Always cite page numbers like [p. X].'
        : `You are a precise academic & clinical tutor. Explanation depth level: ${params.depth}/5. Ground every claim in the provided PDF excerpts and cite pages explicitly as [p. X].`;

      const reply = await this.webllmEngine.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `PDF Excerpts:\n${contextBlock}\n\nQuestion: ${params.prompt}`,
          },
        ],
        temperature: 0.25,
        max_tokens: 480,
      });

      const content = reply.choices[0]?.message?.content?.trim();
      if (content) {
        const shortName = this.loadedModelSpec?.label ?? this.loadedWebLlmModel.split('-')[0];
        return {
          content,
          citations,
          engineLabel: `WebLLM · ${shortName}`,
        };
      }
    }

    const local = await this.ensureFallbackRpc().call<{ text: string; engineLabel: string }>(
      'CHAT_GENERATE',
      {
        prompt: params.prompt,
        hits,
        depth: params.depth,
        socratic: params.socratic,
        multiDoc,
      }
    );

    return {
      content: local.text,
      citations,
      engineLabel: local.engineLabel,
    };
  }

  async generateFocusedCornellNotes(params: {
    doc: LexiconDocument;
    focusHits: RagSearchHit[];
    focusLabel: string;
    cloudByok: CloudByokConfig;
  }): Promise<{ cues: string; body: string; summary: string }> {
    const hits = params.focusHits;
    if (hits.length === 0) {
      return { cues: '', body: '', summary: '' };
    }

    const context = hits
      .slice(0, 8)
      .map((h) => `[p. ${h.page}] ${h.text}`)
      .join('\n\n');

    const parseJsonCornell = (
      raw: string
    ): { cues: string; body: string; summary: string } | null => {
      try {
        const s = raw.indexOf('{');
        const e = raw.lastIndexOf('}');
        if (s !== -1 && e > s) {
          const obj = JSON.parse(raw.slice(s, e + 1)) as Record<string, unknown>;
          if (typeof obj.cues === 'string' && typeof obj.body === 'string') {
            return {
              cues: obj.cues,
              body: obj.body,
              summary: typeof obj.summary === 'string' ? obj.summary : '',
            };
          }
        }
      } catch {
        // fallback below
      }
      return null;
    };

    const sys =
      'Output ONLY a JSON object {"cues":"bulleted recall questions","body":"structured notes with [p. X] citations","summary":"2-3 sentence synthesis"}. Ground strictly in provided passages.';
    const usr = `Focus Selection (${params.focusLabel}):\n${context}`;

    if (params.cloudByok.enabled && params.cloudByok.apiKey.trim()) {
      try {
        const raw = await callCloudByok(params.cloudByok, sys, usr);
        const parsed = parseJsonCornell(raw);
        if (parsed) return parsed;
      } catch {
        // fallback
      }
    } else if (this.webllmEngine && this.loadedWebLlmModel) {
      try {
        const res = await this.webllmEngine.chat.completions.create({
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: usr },
          ],
          temperature: 0.2,
          max_tokens: 550,
        });
        const parsed = parseJsonCornell(res.choices[0]?.message?.content ?? '');
        if (parsed) return parsed;
      } catch {
        // fallback
      }
    }

    // Deterministic grounded Cornell synthesis directly from the user's focused passages
    const cuesLines: string[] = [];
    const bodyLines: string[] = [];
    const summarySentences: string[] = [];

    hits.slice(0, 6).forEach((h) => {
      const firstSentence =
        h.text
          .replace(/\s+/g, ' ')
          .split(/(?<=[.!?])\s+/)[0]
          ?.trim() ?? h.text.slice(0, 180);
      const conceptMatch = h.text.match(
        /\b([A-Z][a-zA-Z0-9\-]+(?:\s+[A-Z][a-zA-Z0-9\-]+){1,2})\b/
      );
      const cueTerm = conceptMatch?.[1] ?? `Key mechanism on p. ${h.page}`;
      cuesLines.push(`• How does ${cueTerm} operate? [p. ${h.page}]`);
      bodyLines.push(`- ${firstSentence} [p. ${h.page}]`);
      if (summarySentences.length < 2) {
        summarySentences.push(firstSentence);
      }
    });

    return {
      cues: cuesLines.join('\n'),
      body: bodyLines.join('\n'),
      summary: `Focused synthesis (${params.focusLabel}): ${summarySentences.join(' ')}`,
    };
  }

  async generateClozeFlashcards(params: {
    doc: LexiconDocument;
    page: number;
    scope: 'page' | 'document';
    count?: number;
    focusHits?: RagSearchHit[];
    strictSelectionsOnly?: boolean;
  }): Promise<GeneratedClozeItem[]> {
    let hits: RagSearchHit[] = [];

    if (params.focusHits && params.focusHits.length > 0) {
      hits = params.focusHits;
    } else if (params.strictSelectionsOnly) {
      return [];
    } else {
      const targetPages =
        params.scope === 'page'
          ? params.doc.pages.filter((p) => p.page === params.page)
          : params.doc.pages;

      for (const p of targetPages) {
        for (const para of p.paragraphs) {
          if (para.isHeading || para.text.length < 45) continue;
          hits.push({
            id: `${params.doc.id}:${para.id}`,
            docId: params.doc.id,
            docTitle: params.doc.title,
            folder: params.doc.folder,
            page: p.page,
            paragraphId: para.id,
            text: para.text,
            bbox: para.bbox,
            score: 1,
          });
        }
      }
    }

    if (hits.length === 0) return [];

    const count = params.count ?? 3;

    if (this.webllmEngine && this.loadedWebLlmModel && hits.length > 0) {
      try {
        const context = hits
          .slice(0, 5)
          .map((h) => `[p. ${h.page}] ${h.text}`)
          .join('\n\n');
        const res = await this.webllmEngine.chat.completions.create({
          messages: [
            {
              role: 'system',
              content:
                'Return ONLY a JSON array of Cloze flashcards: [{"front":"sentence with {{c1::answer}}","back":"answer","page":1,"sourceQuote":"exact quote"}]. No prose.',
            },
            { role: 'user', content: `Create ${count} Cloze flashcards strictly from:\n${context}` },
          ],
          temperature: 0.2,
          max_tokens: 560,
        });
        const parsed = tryExtractJsonArray(res.choices[0]?.message?.content ?? '');
        if (parsed && parsed.length > 0) {
          const valid: GeneratedClozeItem[] = parsed
            .filter(
              (item): item is Record<string, unknown> =>
                typeof item === 'object' &&
                item !== null &&
                typeof (item as Record<string, unknown>).front === 'string' &&
                typeof (item as Record<string, unknown>).back === 'string'
            )
            .map((item) => {
              const pageNum = Number(item.page) || hits[0].page;
              const matchedHit = hits.find((h) => h.page === pageNum) ?? hits[0];
              return {
                front: String(item.front),
                back: String(item.back),
                page: pageNum,
                sourceQuote: String(item.sourceQuote ?? matchedHit.text),
                bbox: matchedHit.bbox,
              };
            });
          if (valid.length > 0) return valid;
        }
      } catch {
        // fallback cleanly to deterministic local generator
      }
    }

    return this.ensureFallbackRpc().call<GeneratedClozeItem[]>('GENERATE_CLOZE', {
      hits,
      count,
    });
  }

  async generateMCQs(params: {
    doc: LexiconDocument;
    allDocs: LexiconDocument[];
    page: number;
    scope: 'page' | 'document';
    count?: number;
    cloudByok: CloudByokConfig;
    focusHits?: RagSearchHit[];
    strictSelectionsOnly?: boolean;
  }): Promise<MCQQuestion[]> {
    let hits: RagSearchHit[] = [];

    if (params.focusHits && params.focusHits.length > 0) {
      hits = params.focusHits;
    } else if (params.strictSelectionsOnly) {
      return [];
    } else {
      const targetPages =
        params.scope === 'page'
          ? params.doc.pages.filter((p) => p.page === params.page)
          : params.doc.pages;

      for (const p of targetPages) {
        for (const para of p.paragraphs) {
          if (para.isHeading || para.text.length < 45) continue;
          hits.push({
            id: `${params.doc.id}:${para.id}`,
            docId: params.doc.id,
            docTitle: params.doc.title,
            folder: params.doc.folder,
            page: p.page,
            paragraphId: para.id,
            text: para.text,
            bbox: para.bbox,
            score: 1,
          });
        }
      }
    }

    if (hits.length === 0) return [];

    const poolHits: RagSearchHit[] = [];
    for (const d of params.allDocs) {
      for (const p of d.pages) {
        for (const para of p.paragraphs) {
          if (para.text.length < 40) continue;
          poolHits.push({
            id: `${d.id}:${para.id}`,
            docId: d.id,
            docTitle: d.title,
            folder: d.folder,
            page: p.page,
            paragraphId: para.id,
            text: para.text,
            bbox: para.bbox,
            score: 1,
          });
        }
      }
    }

    const count = params.count ?? 3;
    let generated: GeneratedMCQItem[] = [];

    const parseRawMcqPayload = (raw: string): GeneratedMCQItem[] => {
      const arr = tryExtractJsonArray(raw);
      if (!arr) return [];
      const out: GeneratedMCQItem[] = [];
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        if (
          typeof rec.question === 'string' &&
          Array.isArray(rec.options) &&
          rec.options.length === 4
        ) {
          const pageNum = Number(rec.page) || params.page;
          const matched = hits.find((h) => h.page === pageNum) ?? hits[0];
          out.push({
            question: rec.question,
            options: [
              String(rec.options[0]),
              String(rec.options[1]),
              String(rec.options[2]),
              String(rec.options[3]),
            ],
            correctIndex: Math.max(0, Math.min(3, Number(rec.correctIndex) || 0)),
            sourceQuote: String(rec.sourceQuote || matched.text),
            rationale: String(rec.rationale || `Grounded in page ${pageNum}.`),
            page: pageNum,
            docId: params.doc.id,
            docTitle: params.doc.title,
            bbox: matched.bbox,
          });
        }
      }
      return out;
    };

    if (params.cloudByok.enabled && params.cloudByok.apiKey.trim() && hits.length > 0) {
      try {
        const context = hits
          .slice(0, 6)
          .map((h) => `[p. ${h.page}] ${h.text}`)
          .join('\n\n');
        const raw = await callCloudByok(
          params.cloudByok,
          'Output strictly a valid JSON array of 4-option multiple-choice questions: [{"question":"...","options":["opt1","opt2","opt3","opt4"],"correctIndex":0,"sourceQuote":"exact verbatim quote","rationale":"why correct","page":1}]. No markdown fences.',
          `Generate ${count} conceptual MCQs strictly from these user-focused passages:\n${context}`
        );
        generated = parseRawMcqPayload(raw);
      } catch {
        // fallback cleanly
      }
    } else if (this.webllmEngine && this.loadedWebLlmModel && hits.length > 0) {
      try {
        const context = hits
          .slice(0, 5)
          .map((h) => `[p. ${h.page}] ${h.text}`)
          .join('\n\n');
        const res = await this.webllmEngine.chat.completions.create({
          messages: [
            {
              role: 'system',
              content:
                'Output ONLY valid JSON array of 4-option MCQs: [{"question":"...","options":["A","B","C","D"],"correctIndex":0,"sourceQuote":"exact verbatim sentence from PDF","rationale":"brief reason","page":1}].',
            },
            {
              role: 'user',
              content: `Generate ${count} rigorous 4-option multiple-choice questions strictly from these user-focused PDF passages:\n${context}`,
            },
          ],
          temperature: 0.2,
          max_tokens: 820,
        });
        generated = parseRawMcqPayload(res.choices[0]?.message?.content ?? '');
      } catch {
        // fallback cleanly
      }
    }

    if (generated.length === 0) {
      generated = await this.ensureFallbackRpc().call<GeneratedMCQItem[]>('GENERATE_MCQ', {
        hits,
        poolHits,
        count,
      });
    }

    const now = Date.now();
    return generated.map((item, idx) => ({
      id: `mcq-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      docId: item.docId,
      docTitle: item.docTitle,
      page: item.page,
      question: item.question,
      options: item.options,
      correctIndex: item.correctIndex,
      sourceQuote: item.sourceQuote,
      bbox: item.bbox,
      rationale: item.rationale,
      selectedIndex: null,
      wrongExplanation: null,
      createdAt: now + idx,
    }));
  }

  async explainWrongMCQ(params: {
    mcq: MCQQuestion;
    chosenIndex: number;
    cloudByok: CloudByokConfig;
  }): Promise<string> {
    const chosenOption = params.mcq.options[params.chosenIndex];
    const correctOption = params.mcq.options[params.mcq.correctIndex];

    if (params.cloudByok.enabled && params.cloudByok.apiKey.trim()) {
      try {
        const text = await callCloudByok(
          params.cloudByok,
          'Explain why the selected multiple-choice option is wrong. Quote the exact source text from the PDF verbatim and include [p. X].',
          `Question: ${params.mcq.question}\nSelected (wrong): ${chosenOption}\nCorrect: ${correctOption}\nExact PDF quote [p. ${params.mcq.page}]: "${params.mcq.sourceQuote}"`
        );
        if (text.trim()) return text.trim();
      } catch {
        // fallback
      }
    } else if (this.webllmEngine && this.loadedWebLlmModel) {
      try {
        const res = await this.webllmEngine.chat.completions.create({
          messages: [
            {
              role: 'system',
              content:
                'Explain concisely why the student choice is wrong and quote the exact provided PDF source text verbatim with [p. X].',
            },
            {
              role: 'user',
              content: `Question: ${params.mcq.question}\nStudent chose: ${chosenOption}\nCorrect answer: ${correctOption}\nExact PDF source [p. ${params.mcq.page}]: "${params.mcq.sourceQuote}"`,
            },
          ],
          temperature: 0.2,
          max_tokens: 260,
        });
        const text = res.choices[0]?.message?.content?.trim();
        if (text) return text;
      } catch {
        // fallback
      }
    }

    return this.ensureFallbackRpc().call<string>('EXPLAIN_WRONG_MCQ', {
      question: params.mcq.question,
      chosenOption,
      correctOption,
      sourceQuote: params.mcq.sourceQuote,
      page: params.mcq.page,
      docTitle: params.mcq.docTitle,
    });
  }
}

let singletonProvider: LexiconAIProvider | null = null;
export function getAIProvider(): LexiconAIProvider {
  if (!singletonProvider) {
    singletonProvider = new LexiconAIProvider();
  }
  return singletonProvider;
}
