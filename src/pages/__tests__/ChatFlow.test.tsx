import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Chat from '../Chat';
import { I18nProvider } from '../../lib/i18n';
import { ToastProvider } from '../../components/ui/Toast';

/* ------------------------------------------------------------------ *
 * In-memory Supabase stand-in: conversations + messages behave like
 * the real RLS-backed tables for a single signed-in user.
 * ------------------------------------------------------------------ */
interface Row {
  id: string;
  [key: string]: unknown;
}

const store: { conversations: Row[]; messages: Row[] } = {
  conversations: [],
  messages: [],
};
let idCounter = 0;
const nextId = () => `00000000-0000-0000-0000-${String(++idCounter).padStart(12, '0')}`;

type Filters = Record<string, unknown>;

function makeBuilder(table: 'conversations' | 'messages' | 'credit_accounts') {
  const state: { op: 'select' | 'insert'; payload: Row | null; filters: Filters } = {
    op: 'select',
    payload: null,
    filters: {},
  };

  const execute = () => {
    if (state.op === 'insert' && state.payload) {
      const row: Row = {
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        status: 'complete',
        credits_used: 0,
        ...state.payload,
        id: state.payload.id ?? nextId(),
      };
      if (table === 'conversations') store.conversations.push(row);
      if (table === 'messages') store.messages.push(row);
      return { data: row, error: null };
    }
    let rows = table === 'conversations' ? store.conversations : table === 'messages' ? store.messages : [];
    rows = rows.filter((r) =>
      Object.entries(state.filters).every(([k, v]) => (r as Record<string, unknown>)[k] === v),
    );
    return { data: rows, error: null };
  };

  const b: Record<string, unknown> = {};
  const chain = () => b;
  b.select = chain;
  b.order = chain;
  b.limit = chain;
  b.eq = (k: string, v: unknown) => {
    state.filters[k] = v;
    return b;
  };
  b.insert = (payload: Row) => {
    state.op = 'insert';
    state.payload = payload;
    return b;
  };
  b.single = () => Promise.resolve(execute());
  b.maybeSingle = () =>
    Promise.resolve(execute()).then((r: { data: Row[] | Row; error: null }) => ({
      data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data,
      error: null,
    }));
  b.then = (
    onFulfilled: (v: unknown) => unknown,
    onRejected?: (e: unknown) => unknown,
  ) => Promise.resolve(execute()).then(onFulfilled, onRejected);
  return b;
}

vi.mock('../../lib/supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => makeBuilder(table as 'conversations' | 'messages' | 'credit_accounts'),
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 't', user: { id: 'user-1' } } },
        error: null,
      }),
      getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
    },
  }),
  getSupabaseUrl: () => 'https://example.supabase.co',
  getFunctionsUrl: () => 'https://example.supabase.co/functions/v1',
  isSupabaseConfigured: () => true,
}));

const MODEL = {
  id: 'm1',
  provider: 'mock',
  model_key: 'mock-chat',
  display_name: 'Mock Chat',
  modality: 'chat' as const,
  license: null,
  description: null,
  enabled: true,
  credit_cost: 1,
  requires_premium: false,
  sort_order: 1,
  created_at: '',
  updated_at: '',
};

vi.mock('../../hooks/useModels', () => ({
  useModels: () => ({
    models: [MODEL],
    providers: { providers: { mock: { configured: true } }, mock_enabled: true },
    loading: false,
    error: null,
    reload: vi.fn(),
    isConfigured: () => true,
  }),
}));

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    session: { access_token: 't' },
    user: { id: 'user-1', email: 'test@example.com' },
    profile: { plan_code: 'free', display_name: 'Tester' },
    roles: ['user'],
    isAdmin: false,
    loading: false,
    refresh: vi.fn(),
    signOut: vi.fn(),
  }),
}));

const streamMock = vi.fn();
const localCompletionMock = vi.fn();
const localSaveMock = vi.fn();
vi.mock('../../lib/chat/localEngine', () => ({
  streamLocalCompletion: (...args: unknown[]) => localCompletionMock(...args),
}));
vi.mock('../../lib/chat/api', () => ({
  ChatApiError: class ChatApiError extends Error {
    code: string;
    status: number;
    constructor(message: string, code = 'err', status = 500) {
      super(message);
      this.code = code;
      this.status = status;
    }
  },
  fetchProviderStatus: async () => ({ providers: { mock: { configured: true } }, mock_enabled: true }),
  streamChatCompletion: async (
    conversationId: string,
    onEvent: (e: unknown) => void,
  ) => streamMock(conversationId, onEvent),
  saveLocalChatCompletion: (...args: unknown[]) => localSaveMock(...args),
}));

function renderChat(initialEntry = '/chat') {
  return render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/chat" element={<Chat />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </I18nProvider>,
  );
}

describe('AI Chat flow', () => {
  beforeEach(() => {
    store.conversations.length = 0;
    store.messages.length = 0;
    streamMock.mockReset();
    localCompletionMock.mockReset();
    localSaveMock.mockReset();
    MODEL.provider = 'mock';
    MODEL.model_key = 'mock-chat';
    MODEL.credit_cost = 1;
    streamMock.mockImplementation(
      (conversationId: string, onEvent: (e: unknown) => void) =>
        new Promise<void>((resolve) => {
          onEvent({ type: 'start', conversation_id: conversationId, model_key: MODEL.model_key });
          setTimeout(() => onEvent({ type: 'delta', text: 'Hello ' }), 15);
          setTimeout(() => onEvent({ type: 'delta', text: 'world' }), 30);
          setTimeout(() => {
            onEvent({
              type: 'done',
              message: {
                id: nextId(),
                conversation_id: conversationId,
                user_id: 'user-1',
                role: 'assistant',
                content: 'Hello world',
                status: 'complete',
                credits_used: 1,
                model_key: MODEL.model_key,
                created_at: new Date().toISOString(),
              },
              credits_charged: 1,
              balance: 99,
            });
            resolve();
          }, 45);
        }),
    );
  });

  it('creates a conversation, sends a message and renders the streamed reply', async () => {
    renderChat();

    // Empty state offers suggestions
    expect(screen.getByText(/start a new conversation/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/message createmind/i);
    fireEvent.change(input, { target: { value: 'Explain solar panels simply' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    // The user's message is persisted and shown
    await waitFor(() => {
      expect(screen.getByText('Explain solar panels simply')).toBeInTheDocument();
    });
    expect(store.conversations).toHaveLength(1);
    expect(store.messages).toHaveLength(1);
    expect(store.messages[0].role).toBe('user');

    // The completion is requested server-side exactly once
    await waitFor(() => {
      expect(streamMock).toHaveBeenCalledTimes(1);
    });

    // The streamed assistant reply appears
    await waitFor(() => {
      expect(screen.getByText(/Hello world/)).toBeInTheDocument();
    });

    // Balance from the `done` event is reflected
    await waitFor(() => {
      expect(screen.getByText('99')).toBeInTheDocument();
    });
  });

  it('blocks sending while streaming', async () => {
    renderChat();
    const input = screen.getByLabelText(/message createmind/i);
    fireEvent.change(input, { target: { value: 'First message' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1));
    const sendButton = screen.getByRole('button', { name: /send/i });
    expect(sendButton).toBeDisabled();
    await waitFor(() => expect(screen.getByText(/Hello world/)).toBeInTheDocument());
  });

  it('shows a retryable error when the stream fails', async () => {
    streamMock.mockImplementation(() => {
      throw new Error('boom');
    });
    renderChat();
    const input = screen.getByLabelText(/message createmind/i);
    fireEvent.change(input, { target: { value: 'Will fail' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /retry sending/i })).toBeInTheDocument();
  });

  it('runs the browser-local model and persists its reply without charging credits', async () => {
    MODEL.provider = 'webllm';
    MODEL.model_key = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
    MODEL.display_name = 'Qwen 2.5 0.5B · On-device (Free)';
    MODEL.credit_cost = 0;
    localCompletionMock.mockImplementation(
      async (_messages: unknown, onToken: (token: string) => void, onProgress: (text: string) => void) => {
        onProgress('AI model ready');
        onToken('Local ');
        onToken('answer');
        return 'Local answer';
      },
    );
    localSaveMock.mockImplementation(async (conversationId: string, modelKey: string, content: string) => {
      const message = {
        id: nextId(),
        conversation_id: conversationId,
        user_id: 'user-1',
        role: 'assistant',
        content,
        status: 'complete',
        credits_used: 0,
        model_key: modelKey,
        created_at: new Date().toISOString(),
      };
      // The real Edge Function persists the assistant row before returning it.
      store.messages.push(message);
      return { message, balance: 100 };
    });

    renderChat();
    const input = screen.getByLabelText(/message createmind/i);
    fireEvent.change(input, { target: { value: 'Explain photosynthesis in Bangla' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(localCompletionMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(localSaveMock).toHaveBeenCalledTimes(1));
    expect(localSaveMock).toHaveBeenCalledWith(
      store.conversations[0].id,
      'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
      'Local answer',
    );
    await waitFor(() => expect(screen.getByText('Local answer')).toBeInTheDocument());
    expect(streamMock).not.toHaveBeenCalled();
    expect(screen.getByText('100')).toBeInTheDocument();
  });
});
