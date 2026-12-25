import { getFunctionsUrl, getSupabase } from '../supabase';
import type { ChatStreamEvent, ProviderStatus } from '../types';
import { readChatStream } from './stream';

export class ChatApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ChatApiError';
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new ChatApiError('Not authenticated', 'unauthenticated', 401);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  };
}

/** GET /functions/v1/ai-chat — which providers have keys configured. */
export async function fetchProviderStatus(): Promise<ProviderStatus> {
  const res = await fetch(`${getFunctionsUrl()}/ai-chat`, {
    method: 'GET',
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ChatApiError(
      (body as { message?: string }).message ?? 'Failed to load provider status',
      (body as { code?: string }).code ?? 'provider_status_failed',
      res.status,
    );
  }
  return (await res.json()) as ProviderStatus;
}

/**
 * POST /functions/v1/ai-chat — streams the assistant reply as NDJSON events.
 * The server verifies conversation ownership, model access and credits, runs
 * inference remotely and only charges credits after a successful completion.
 */
export async function streamChatCompletion(
  conversationId: string,
  onEvent: (event: ChatStreamEvent) => void,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${getFunctionsUrl()}/ai-chat`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ conversation_id: conversationId }),
    });
  } catch {
    throw new ChatApiError('Network error — check your connection.', 'network_error', 0);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = body as { message?: string; code?: string };
    throw new ChatApiError(
      err.message ?? 'Request failed',
      err.code ?? 'request_failed',
      res.status,
    );
  }

  await readChatStream(res, onEvent);
}

/** Persist a browser-generated local-model response through the authenticated Edge Function.
 * The server verifies ownership and model eligibility, stores it at zero credit cost,
 * and keeps assistant inserts out of the public client RLS policy.
 */
export async function saveLocalChatCompletion(
  conversationId: string,
  modelKey: string,
  content: string,
): Promise<{ message: import('../types').Message; balance: number }> {
  const res = await fetch(`${getFunctionsUrl()}/ai-chat`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({
      conversation_id: conversationId,
      model_key: modelKey,
      local_response: content,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = body as { message?: string; code?: string };
    throw new ChatApiError(err.message ?? 'Could not save local AI response', err.code ?? 'local_save_failed', res.status);
  }
  return body as { message: import('../types').Message; balance: number };
}
