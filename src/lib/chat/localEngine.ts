type ChatRole = 'system' | 'user' | 'assistant';
export interface LocalChatMessage { role: ChatRole; content: string }
type ProgressReport = { text?: string; progress?: number };
type EngineChunk = { choices?: Array<{ delta?: { content?: string } }> };
type WebLLMEngine = {
  chat: { completions: { create: (options: {
    messages: LocalChatMessage[];
    stream: true;
    temperature?: number;
    max_tokens?: number;
  }) => Promise<AsyncIterable<EngineChunk>> } };
};
type ModelRecord = { model_id: string; low_resource_required?: boolean; vram_required_MB?: number };
type WebLLMModule = {
  CreateMLCEngine: (
    modelId: string,
    options?: { initProgressCallback?: (report: ProgressReport) => void; logLevel?: string },
  ) => Promise<WebLLMEngine>;
  prebuiltAppConfig?: { model_list?: ModelRecord[] };
};

export const DEFAULT_LOCAL_MODEL = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
const COMPATIBILITY_FALLBACK_MODEL = 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
let enginePromise: Promise<WebLLMEngine> | null = null;
let loadedModelId: string | null = null;
let webllmPromise: Promise<WebLLMModule> | null = null;

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

function isShaderCompatibilityError(error: unknown): boolean {
  const message = errorText(error).toLowerCase();
  return /invalid shadermodule|shader compilation|shader module|entrypoint:|index_kernel|validation error.*compute stage/.test(message);
}

async function loadWebLLM(onProgress: (text: string) => void): Promise<WebLLMModule> {
  if (!webllmPromise) {
    webllmPromise = (async () => {
      onProgress('AI engine download হচ্ছে…');
      const moduleUrl = 'https://esm.sh/@mlc-ai/web-llm@0.2.89';
      return (await import(/* @vite-ignore */ moduleUrl)) as WebLLMModule;
    })().catch((error: unknown) => {
      webllmPromise = null;
      throw error;
    });
  }
  return webllmPromise;
}

async function createEngine(
  webllm: WebLLMModule,
  modelId: string,
  onProgress: (text: string) => void,
): Promise<WebLLMEngine> {
  const record = webllm.prebuiltAppConfig?.model_list?.find((item) => item.model_id === modelId);
  if (!record) throw new Error(`WebLLM-এর এই Model build-এ পাওয়া যায়নি: ${modelId}`);
  onProgress(`${modelId.includes('q4f32') ? 'Compatibility model' : 'AI model'} প্রস্তুত হচ্ছে… প্রথমবার Download হতে সময় লাগতে পারে।`);
  return webllm.CreateMLCEngine(modelId, {
    initProgressCallback: (report) => onProgress(report.text ?? 'AI model প্রস্তুত হচ্ছে…'),
    logLevel: 'WARN',
  });
}

async function getEngine(onProgress: (text: string) => void): Promise<WebLLMEngine> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    const webllm = await loadWebLLM(onProgress);
    try {
      const engine = await createEngine(webllm, DEFAULT_LOCAL_MODEL, onProgress);
      loadedModelId = DEFAULT_LOCAL_MODEL;
      return engine;
    } catch (firstError) {
      if (!isShaderCompatibilityError(firstError)) throw firstError;
      // q4f32 avoids the f16 shader path on GPUs/drivers that fail compiling it.
      onProgress('GPU Shader Compatibility সমস্যা হয়েছে। বিকল্প q4f32 Model চেষ্টা করছি…');
      try {
        const fallback = await createEngine(webllm, COMPATIBILITY_FALLBACK_MODEL, onProgress);
        loadedModelId = COMPATIBILITY_FALLBACK_MODEL;
        return fallback;
      } catch (fallbackError) {
        throw new Error(
          'এই Browser/GPU-তে WebGPU Shader চালু করা যাচ্ছে না। বিকল্প Model-ও ব্যর্থ হয়েছে। Chrome/Edge আপডেট করে WebGPU পরীক্ষা করুন; প্রয়োজনে Hosted AI provider দরকার হবে। মূল Error: ' +
          errorText(fallbackError),
          { cause: fallbackError },
        );
      }
    }
  })().catch((error: unknown) => {
    enginePromise = null;
    loadedModelId = null;
    throw error;
  });
  return enginePromise;
}

/** Browser-local inference with an automatic fp32-quantized compatibility fallback. */
export async function streamLocalCompletion(
  messages: LocalChatMessage[],
  onToken: (token: string) => void,
  onProgress: (text: string) => void,
): Promise<string> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } }).gpu;
  if (!gpu) {
    throw new Error('এই ব্রাউজারে WebGPU পাওয়া যায়নি। সর্বশেষ Chrome/Edge দিয়ে চেষ্টা করুন।');
  }
  if (gpu.requestAdapter && !(await gpu.requestAdapter())) {
    throw new Error('এই Browser-এ কোনো WebGPU Adapter পাওয়া যায়নি। Browser-এর Hardware Acceleration চালু করে পুনরায় চেষ্টা করুন।');
  }

  const engine = await getEngine(onProgress);
  onProgress(`${loadedModelId === COMPATIBILITY_FALLBACK_MODEL ? 'Compatibility Model' : 'AI Model'} দিয়ে উত্তর তৈরি হচ্ছে…`);
  const stream = await engine.chat.completions.create({
    messages,
    stream: true,
    temperature: 0.7,
    max_tokens: 512,
  });
  let answer = '';
  for await (const chunk of stream) {
    const token = chunk.choices?.[0]?.delta?.content;
    if (typeof token === 'string' && token.length) {
      answer += token;
      onToken(token);
    }
  }
  if (!answer.trim()) throw new Error('AI model কোনো উত্তর দেয়নি। আবার চেষ্টা করুন।');
  return answer;
}
