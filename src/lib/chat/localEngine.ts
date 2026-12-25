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
type WebLLMModule = {
  CreateMLCEngine: (
    modelId: string,
    options?: { initProgressCallback?: (report: ProgressReport) => void; logLevel?: string },
  ) => Promise<WebLLMEngine>;
};
export const DEFAULT_LOCAL_MODEL = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
let enginePromise: Promise<WebLLMEngine> | null = null;

/** Browser-local inference. The WebLLM bundle and model weights are fetched only when selected. */
export async function streamLocalCompletion(
  messages: LocalChatMessage[],
  onToken: (token: string) => void,
  onProgress: (text: string) => void,
): Promise<string> {
  const gpu = (navigator as Navigator & { gpu?: unknown }).gpu;
  if (!gpu) {
    throw new Error('এই ব্রাউজারে WebGPU পাওয়া যায়নি। সর্বশেষ Chrome/Edge দিয়ে চেষ্টা করুন, অথবা অন্য AI model provider ব্যবহার করুন।');
  }

  if (!enginePromise) {
    enginePromise = (async () => {
      onProgress('AI engine download হচ্ছে…');
      const moduleUrl = 'https://esm.sh/@mlc-ai/web-llm@0.2.89';
      const webllm = (await import(/* @vite-ignore */ moduleUrl)) as WebLLMModule;
      return webllm.CreateMLCEngine(DEFAULT_LOCAL_MODEL, {
        initProgressCallback: (report) => onProgress(report.text ?? 'AI model প্রস্তুত হচ্ছে…'),
        logLevel: 'WARN',
      });
    })().catch((error: unknown) => {
      enginePromise = null;
      throw error;
    });
  }

  const engine = await enginePromise;
  onProgress('উত্তর তৈরি হচ্ছে…');
  const stream = await engine.chat.completions.create({
    messages,
    stream: true,
    temperature: 0.7,
    max_tokens: 768,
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
