/**
 * Dedicated Web Worker for local neural TTS via Supertonic 2 ONNX
 * (uses already-installed @huggingface/transformers — zero extra npm packages).
 * Spawned lazily ONLY when the user selects the "Neural" engine in Read Aloud.
 */
import { env, pipeline } from '@huggingface/transformers';

const MODEL_ID = 'onnx-community/Supertonic-TTS-2-ONNX';
const VOICE_BASE_URL = `https://huggingface.co/${MODEL_ID}/resolve/main/voices`;

type WorkerRequest =
  | { type: 'load' }
  | {
      type: 'synthesize';
      requestId: number;
      text: string;
      voiceId: string;
      lang: string;
      speed: number;
      steps?: number;
    };

let ttsPipe: ((text: string, opts: Record<string, unknown>) => Promise<{ toBlob: () => Blob }>) | null =
  null;
let activeDevice: 'webgpu' | 'wasm' | null = null;
let loadingPromise: Promise<void> | null = null;

async function hasWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function ensureLoaded(): Promise<void> {
  if (ttsPipe) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const progressCallback = (info: {
      status?: string;
      file?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }) => {
      if (info.status === 'progress' || info.status === 'download' || info.status === 'initiate') {
        const pct =
          typeof info.progress === 'number'
            ? Math.round(info.progress)
            : info.total && info.loaded
            ? Math.round((info.loaded / info.total) * 100)
            : 0;
        self.postMessage({
          type: 'progress',
          file: info.file ?? '',
          progress: pct,
        });
      }
    };

    const preferGpu = await hasWebGpu();
    try {
      if (preferGpu) {
        self.postMessage({ type: 'status', status: 'loading', device: 'webgpu' });
        ttsPipe = (await pipeline('text-to-speech', MODEL_ID, {
          device: 'webgpu',
          dtype: 'fp16',
          progress_callback: progressCallback,
        })) as unknown as typeof ttsPipe;
        activeDevice = 'webgpu';
      } else {
        throw new Error('WebGPU unavailable');
      }
    } catch {
      self.postMessage({ type: 'status', status: 'loading', device: 'wasm' });
      ttsPipe = (await pipeline('text-to-speech', MODEL_ID, {
        device: 'wasm',
        dtype: 'fp32',
        progress_callback: progressCallback,
      })) as unknown as typeof ttsPipe;
      activeDevice = 'wasm';
    }

    self.postMessage({ type: 'ready', device: activeDevice });
  })().catch((err) => {
    loadingPromise = null;
    throw err;
  });

  return loadingPromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'load') {
      await ensureLoaded();
      return;
    }

    if (msg.type === 'synthesize') {
      await ensureLoaded();
      if (!ttsPipe) {
        throw new Error('Neural TTS model unavailable.');
      }
      const taggedText = `<${msg.lang || 'en'}>${msg.text}</${msg.lang || 'en'}>`;
      const out = await ttsPipe(taggedText, {
        speaker_embeddings: `${VOICE_BASE_URL}/${msg.voiceId || 'F1'}.bin`,
        num_inference_steps: msg.steps ?? 5,
        speed: Math.max(0.75, Math.min(1.5, msg.speed)),
      });
      const blob = out.toBlob();
      self.postMessage({
        type: 'audio',
        requestId: msg.requestId,
        blob,
      });
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId: msg.type === 'synthesize' ? msg.requestId : undefined,
      message: err instanceof Error ? err.message : 'Neural TTS failed.',
    });
  }
};
