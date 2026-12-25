/**
 * Browser-local inference has been retired.
 *
 * CreateMind chat must use a configured server-side provider so model
 * execution never consumes the visitor's device GPU or system memory.
 */
export type LocalChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export const DEFAULT_LOCAL_MODEL = 'disabled';

export async function streamLocalCompletion(
  _messages: LocalChatMessage[],
  _onToken: (token: string) => void,
  _onProgress: (text: string) => void,
): Promise<string> {
  throw new Error(
    'Browser-local AI inference is disabled. Configure a server-side AI provider to use CreateMind Chat.',
  );
}
