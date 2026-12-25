// ============================================================================
// CreateMind — `ai-chat` Supabase Edge Function (server-side inference)
//
// Responsibilities:
//   * authenticate the caller (verify_jwt enabled) and enforce that the
//     conversation belongs to them
//   * resolve the model from the catalog (enabled, modality=chat, plan gate)
//   * stream the completion back as NDJSON events
//   * charge credits ONLY after a successful completion (atomic RPC)
//   * record failed attempts at zero cost
//
// Provider-adapter architecture: `model_catalog.provider` selects an adapter.
// Adapters are OpenAI-compatible chat-completions endpoints. Credentials are
// Supabase secrets (AI_KEY_<PROVIDER>, optional AI_BASE_<PROVIDER>) and never
// reach the browser. The `mock` adapter exists for development only and is
// active only when the secret ENABLE_MOCK_PROVIDER=true is set.
//
// This file is kept in the repository as the source of truth and deployed via
// the Supabase CLI / connector. See README → "AI provider setup".
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const NDJSON_HEADERS: Record<string, string> = {
  ...CORS,
  'Content-Type': 'application/x-ndjson; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
};

interface ProviderDef {
  defaultBaseUrl?: string;
  /** env var for the API key */
  keyEnv: string;
  /** env var for an optional base-URL override */
  baseEnv: string;
  /** Optional account identifier required by account-scoped providers. */
  accountEnv?: string;
}

// NOTE: env names must stay in sync with src/lib/chat/providers.ts.
const PROVIDERS: Record<string, ProviderDef> = {
  groq: {
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    keyEnv: 'AI_KEY_GROQ',
    baseEnv: 'AI_BASE_GROQ',
  },
  openrouter: {
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    keyEnv: 'AI_KEY_OPENROUTER',
    baseEnv: 'AI_BASE_OPENROUTER',
  },
  mistral: {
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    keyEnv: 'AI_KEY_MISTRAL',
    baseEnv: 'AI_BASE_MISTRAL',
  },
  'openai-compatible': { keyEnv: 'AI_KEY_CUSTOM', baseEnv: 'AI_BASE_CUSTOM' },
  ollama: {
    defaultBaseUrl: '',
    keyEnv: 'AI_KEY_OLLAMA',
    baseEnv: 'AI_BASE_OLLAMA',
  },
  mock: { keyEnv: 'ENABLE_MOCK_PROVIDER', baseEnv: 'AI_BASE_MOCK' },
  // Browser-local inference; never calls a remote provider from this function.
  webllm: { keyEnv: '', baseEnv: '' },
};

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function err(status: number, code: string, message: string): Response {
  return json(status, { code, message });
}

/** OpenAI-compatible streaming call. Returns the raw SSE byte stream. */
async function callProvider(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
}): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${opts.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opts.apiKey}`,
    },
    body: JSON.stringify({
      model: opts.model,
      messages: opts.messages,
      stream: true,
      max_tokens: 1024,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`provider_http_${res.status}: ${detail.slice(0, 300)}`);
  }
  if (!res.body) throw new Error('provider_no_body');
  return res.body;
}

/** Parse an OpenAI-style or Cloudflare Workers AI SSE stream into text tokens. */
async function* sseTokens(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        try {
          const parsed = JSON.parse(data);
          const delta: unknown = parsed?.choices?.[0]?.delta?.content ?? parsed?.response;
          if (typeof delta === 'string' && delta.length > 0) yield delta;
        } catch {
          /* skip malformed keep-alives */
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** Development-only mock: streams a clearly labelled synthetic response. */
async function* mockTokens(prompt: string): AsyncGenerator<string> {
  const text =
    '[MOCK PROVIDER — development only, not a real model] ' +
    `I received your message (${prompt.slice(0, 80)}${prompt.length > 80 ? '…' : ''}). ` +
    'Configure a real provider secret (AI_KEY_<PROVIDER>) to get genuine model responses.';
  for (const word of text.split(/(?<=\s)/)) {
    yield word;
    await new Promise((r) => setTimeout(r, 12));
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin: SupabaseClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // ---- authenticate ------------------------------------------------------
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return err(401, 'unauthenticated', 'Missing Authorization header.');
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return err(401, 'unauthenticated', 'Invalid or expired session.');
  const user = userData.user;

  // ---- GET: provider configuration status (used by the UI badges) --------
  if (req.method === 'GET') {
    const providers: Record<string, { configured: boolean }> = {};
    for (const [id, def] of Object.entries(PROVIDERS)) {
      if (id === 'mock') continue;
      providers[id] = {
        configured: id === 'webllm' || (Boolean(Deno.env.get(def.keyEnv)) &&
          (def.accountEnv
            ? Boolean(Deno.env.get(def.accountEnv))
            : Boolean(def.defaultBaseUrl) || Boolean(Deno.env.get(def.baseEnv)))),
      };
    }
    return json(200, {
      providers,
      mock_enabled: Deno.env.get('ENABLE_MOCK_PROVIDER') === 'true',
    });
  }

  if (req.method !== 'POST') return err(405, 'method_not_allowed', 'Use POST.');

  // ---- parse & validate the request --------------------------------------
  let conversationId: string | null = null;
  let requestedModel: string | null = null;
  let localResponse: string | null = null;
  try {
    const body = await req.json();
    conversationId = typeof body.conversation_id === 'string' ? body.conversation_id : null;
    requestedModel = typeof body.model_key === 'string' ? body.model_key : null;
    localResponse = typeof body.local_response === 'string' ? body.local_response : null;
  } catch {
    /* fall through to validation error */
  }
  if (!conversationId) return err(400, 'invalid_request', 'conversation_id is required.');

  // ---- ownership ----------------------------------------------------------
  const convRes = await admin
    .from('conversations')
    .select('id, user_id, model_key, title')
    .eq('id', conversationId)
    .maybeSingle();
  if (convRes.error) return err(500, 'db_error', 'Failed to load conversation.');
  const conversation = convRes.data;
  if (!conversation || conversation.user_id !== user.id) {
    return err(404, 'conversation_not_found', 'Conversation not found.');
  }

  // ---- last message must be a pending user message ------------------------
  const lastRes = await admin
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(1);
  const lastMessage = lastRes.data?.[0];
  if (!lastMessage || lastMessage.role !== 'user') {
    return err(
      409,
      'no_pending_user_message',
      'Send a user message before requesting a completion.',
    );
  }

  // ---- resolve the model ---------------------------------------------------
  const modelKey =
    requestedModel ?? lastMessage.model_key ?? conversation.model_key ?? null;
  if (!modelKey) return err(400, 'model_required', 'No model selected.');

  const modelRes = await admin
    .from('model_catalog')
    .select('*')
    .eq('model_key', modelKey)
    .maybeSingle();
  const model = modelRes.data;
  if (!model) return err(404, 'model_not_found', 'Unknown model.');
  if (!model.enabled || model.modality !== 'chat') {
    return err(403, 'model_unavailable', 'This model is not enabled for chat.');
  }

  // ---- plan gate -----------------------------------------------------------
  const profileRes = await admin
    .from('profiles')
    .select('plan_code')
    .eq('id', user.id)
    .maybeSingle();
  const planCode = profileRes.data?.plan_code ?? 'free';
  if (model.requires_premium && planCode !== 'premium') {
    return err(403, 'premium_required', 'This model requires the Premium plan.');
  }

  // ---- pre-flight balance check -------------------------------------------
  const accountRes = await admin
    .from('credit_accounts')
    .select('balance')
    .eq('user_id', user.id)
    .maybeSingle();
  const balance = accountRes.data?.balance ?? 0;
  const cost = model.credit_cost ?? 0;
  if (balance < cost) {
    return err(402, 'insufficient_credits', 'Insufficient credits for this model.');
  }

  // ---- browser-local response persistence --------------------------------
  // The model runs on the user's device. This endpoint only validates ownership
  // and persists the completed response; no provider key or server inference is used.
  if (model.provider === 'webllm') {
    if (typeof localResponse !== 'string' || !localResponse.trim() || localResponse.length > 50000) {
      return err(400, 'invalid_local_response', 'A non-empty local_response up to 50,000 characters is required.');
    }
    const inserted = await admin.from('messages').insert({
      conversation_id: conversationId,
      user_id: user.id,
      role: 'assistant',
      content: localResponse.trim(),
      status: 'complete',
      credits_used: 0,
      model_key: modelKey,
    }).select('*').single();
    if (inserted.error || !inserted.data) {
      return err(500, 'local_response_persist_failed', 'Could not save the local AI response.');
    }
    await admin.from('conversations').update({
      updated_at: new Date().toISOString(),
      model_key: modelKey,
    }).eq('id', conversationId);
    return json(200, {
      message: inserted.data,
      balance,
      credits_charged: 0,
    });
  }

  // ---- provider adapter -----------------------------------------------------
  const providerId: string = model.provider;
  const def = PROVIDERS[providerId];
  if (!def) {
    return err(503, 'provider_unknown', `Unknown provider "${providerId}".`);
  }

  const isMock = providerId === 'mock';
  if (isMock && Deno.env.get('ENABLE_MOCK_PROVIDER') !== 'true') {
    return err(
      503,
      'mock_disabled',
      'The mock provider is a development-only adapter and is disabled.',
    );
  }
  if (!isMock) {
    const apiKey = Deno.env.get(def.keyEnv);
    const missingAccount = def.accountEnv && !Deno.env.get(def.accountEnv);
    if (!apiKey || missingAccount) {
      return err(
        503,
        'provider_not_configured',
        `AI provider "${providerId}" is not configured. Set the required Supabase secrets ${def.keyEnv}${def.accountEnv ? ` and ${def.accountEnv}` : ''} to enable it.`,
      );
    }
  }

  // ---- build history (most recent 40 messages, chronological order) --------
  const historyRes = await admin
    .from('messages')
    .select('role, content')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(40);
  type HistoryRow = { role: string; content: string };
  const history: ChatMessage[] = (historyRes.data ?? ([] as HistoryRow[]))
    .reverse()
    .map((m: HistoryRow) => ({
    role: m.role as ChatMessage['role'],
    content: m.content as string,
  }));

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You are CreateMind, a helpful and concise AI creative assistant. ' +
        'Imagine More. Create Anything.',
    },
    ...history,
  ];

  // ---- stream --------------------------------------------------------------
  const encoder = new TextEncoder();
  const partialId = crypto.randomUUID();

  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Client disconnected — keep processing so the result is still
          // persisted and billed consistently; further sends become no-ops.
        }
      };
      const close = () => {
        try {
          controller.close();
        } catch {
          /* stream already closed/cancelled */
        }
      };
      let fullText = '';
      let providerFailed = false;
      let failureMessage = '';

      send({ type: 'start', conversation_id: conversationId, model_key: modelKey });

      try {
        let tokenSource: AsyncGenerator<string>;
        if (isMock) {
          tokenSource = mockTokens(lastMessage.content as string);
        } else {
          const baseUrl = Deno.env.get(def.baseEnv) ?? def.defaultBaseUrl;
          if (!baseUrl) {
            throw new Error(`provider_base_url_missing: set the secret ${def.baseEnv}`);
          }
          const stream = await callProvider({
            baseUrl,
            apiKey: Deno.env.get(def.keyEnv)!,
            model: model.model_key,
            messages,
          });
          tokenSource = sseTokens(stream);
        }

        for await (const token of tokenSource) {
          fullText += token;
          send({ type: 'delta', text: token });
        }
      } catch (e) {
        providerFailed = true;
        failureMessage = e instanceof Error ? e.message : String(e);
      }

      if (providerFailed || fullText.length === 0) {
        // ---- FAILED: store partial output (if any) and charge NOTHING -----
        const code = providerFailed ? 'provider_error' : 'empty_response';
        const message = providerFailed
          ? `The AI provider failed before completing the response. No credits were charged. (${failureMessage.slice(0, 300)})`
          : 'The provider returned an empty response. No credits were charged.';

        if (fullText.length > 0) {
          await admin.from('messages').insert({
            id: partialId,
            conversation_id: conversationId,
            user_id: user.id,
            role: 'assistant',
            content: fullText,
            status: 'partial',
            credits_used: 0,
            model_key: modelKey,
          });
        }
        try {
          await admin.rpc('record_usage_failure', {
            p_user_id: user.id,
            p_action: 'chat_completion',
            p_model_key: modelKey,
            p_metadata: { code, conversation_id: conversationId },
          });
        } catch {
          /* best-effort telemetry */
        }
        send({ type: 'error', code, message });
        close();
        return;
      }

      // ---- SUCCESS: persist the message, then charge credits ---------------
      let messageId: string = partialId;
      try {
        const inserted = await admin
          .from('messages')
          .insert({
            id: partialId,
            conversation_id: conversationId,
            user_id: user.id,
            role: 'assistant',
            content: fullText,
            status: 'complete',
            credits_used: cost,
            model_key: modelKey,
          })
          .select('id')
          .single();
        if (inserted.error) throw new Error(inserted.error.message);
        messageId = inserted.data.id as string;
      } catch (e) {
        send({
          type: 'error',
          code: 'persist_failed',
          message: `Could not save the response: ${e instanceof Error ? e.message : e}. No credits were charged.`,
        });
        close();
        return;
      }

      let newBalance = balance;
      try {
        const { data, error } = await admin.rpc('consume_credits', {
          p_user_id: user.id,
          p_amount: cost,
          p_model_key: modelKey,
          p_action: 'chat_completion',
          p_ref_type: 'message',
          p_ref_id: messageId,
          p_metadata: { conversation_id: conversationId },
        });
        if (error) throw new Error(error.message);
        newBalance = data as number;
      } catch (e) {
        // Billing failed — remove the stored message so the user can retry
        // without having received an uncharged response.
        await admin.from('messages').delete().eq('id', messageId);
        send({
          type: 'error',
          code: 'billing_failed',
          message: `Billing failed (${e instanceof Error ? e.message : e}). The response was discarded — please retry.`,
        });
        close();
        return;
      }

      // Touch conversation ordering
      await admin.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId);

      const assistantRow = {
        id: messageId,
        conversation_id: conversationId,
        user_id: user.id,
        role: 'assistant',
        content: fullText,
        status: 'complete',
        credits_used: cost,
        model_key: modelKey,
        created_at: new Date().toISOString(),
      };
      send({
        type: 'done',
        message: assistantRow,
        credits_charged: cost,
        balance: newBalance,
      });
      close();
    },
    cancel() {
      /* client disconnected — provider stream is torn down by the runtime */
    },
  });

  return new Response(out, { status: 200, headers: NDJSON_HEADERS });
});
