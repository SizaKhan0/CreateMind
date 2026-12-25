import type { ChatStreamEvent } from '../types';

/**
 * Incremental NDJSON parser for the `ai-chat` edge function stream.
 * Handles chunks that split lines arbitrarily across byte boundaries.
 */
export class NdjsonEventParser {
  private buffer = '';

  /** Feed a decoded text chunk; returns any complete events parsed. */
  push(chunk: string): ChatStreamEvent[] {
    this.buffer += chunk;
    const events: ChatStreamEvent[] = [];
    let newlineIndex = this.buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (line) {
        const event = this.parseLine(line);
        if (event) events.push(event);
      }
      newlineIndex = this.buffer.indexOf('\n');
    }
    return events;
  }

  /** Flush any trailing partial line (call at stream end). */
  flush(): ChatStreamEvent[] {
    const line = this.buffer.trim();
    this.buffer = '';
    if (!line) return [];
    const event = this.parseLine(line);
    return event ? [event] : [];
  }

  private parseLine(line: string): ChatStreamEvent | null {
    try {
      const parsed = JSON.parse(line) as ChatStreamEvent;
      if (parsed && typeof parsed === 'object' && 'type' in parsed) return parsed;
    } catch {
      /* ignore malformed lines — stream integrity is handled by the caller */
    }
    return null;
  }
}

/** Convenience helper: read a fetch Response body as parsed chat events. */
export async function readChatStream(
  response: Response,
  onEvent: (event: ChatStreamEvent) => void,
): Promise<void> {
  const body = response.body;
  if (!body) throw new Error('Streaming is not supported by this response.');
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = new NdjsonEventParser();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const event of parser.push(decoder.decode(value, { stream: true }))) {
      onEvent(event);
    }
  }
  for (const event of parser.push(decoder.decode())) onEvent(event);
  for (const event of parser.flush()) onEvent(event);
}
