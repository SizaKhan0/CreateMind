import { describe, expect, it } from 'vitest';
import { NdjsonEventParser } from '../stream';
import type { ChatStreamEvent } from '../../types';

describe('NdjsonEventParser', () => {
  it('parses complete lines', () => {
    const parser = new NdjsonEventParser();
    const events = parser.push('{"type":"delta","text":"hello"}\n{"type":"delta","text":"!"}\n');
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ type: 'delta', text: 'hello' });
    expect(events[1]).toEqual({ type: 'delta', text: '!' });
  });

  it('handles chunks split mid-line', () => {
    const parser = new NdjsonEventParser();
    expect(parser.push('{"type":"del')).toHaveLength(0);
    expect(parser.push('ta","text":"x"}')).toHaveLength(0);
    const events = parser.push('\n');
    expect(events).toEqual([{ type: 'delta', text: 'x' }]);
  });

  it('flushes a trailing line without newline', () => {
    const parser = new NdjsonEventParser();
    parser.push('{"type":"start","conversation_id":"c1","model_key":"m"}');
    const events = parser.flush();
    expect(events[0]?.type).toBe('start');
  });

  it('ignores malformed lines instead of throwing', () => {
    const parser = new NdjsonEventParser();
    const events = parser.push('not-json\n{"type":"error","code":"x","message":"y"}\n');
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe('error');
  });

  it('parses mixed event streams in order', () => {
    const parser = new NdjsonEventParser();
    const raw = [
      { type: 'start', conversation_id: 'c', model_key: 'm' },
      { type: 'delta', text: 'Hi' },
      {
        type: 'done',
        message: { id: '1', conversation_id: 'c', user_id: 'u', role: 'assistant', content: 'Hi', status: 'complete', credits_used: 1, model_key: 'm', created_at: '' },
        credits_charged: 1,
        balance: 9,
      },
    ]
      .map((e) => JSON.stringify(e))
      .join('\n')
      .concat('\n');
    const events: ChatStreamEvent[] = parser.push(raw);
    expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'done']);
  });
});
