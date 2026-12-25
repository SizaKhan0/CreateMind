/**
 * Provider-adapter registry shared conceptually by the frontend and the
 * `ai-chat` edge function (the server-side implementation lives in
 * `functions/ai-chat/index.ts`).
 *
 * Adding a new open-source LLM provider = adding one entry here and one
 * adapter on the server. The frontend never talks to a provider directly —
 * all inference runs server-side so API keys never reach the browser.
 */

export interface ProviderDefinition {
  /** Value stored in `model_catalog.provider`. */
  id: string;
  label: string;
  /** Secret env var holding the API key (set as a Supabase secret). */
  keyEnvVar: string;
  /** Optional base-URL override env var. */
  baseEnvVar: string;
  /** Default OpenAI-compatible endpoint. */
  defaultBaseUrl: string;
  /** Whether this provider has been verified for a genuine free tier. */
  freeTierVerified: boolean;
  notes: string;
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    keyEnvVar: 'AI_KEY_CLOUDFLARE',
    baseEnvVar: 'AI_BASE_CLOUDFLARE',
    defaultBaseUrl: '',
    freeTierVerified: false,
    notes:
      'Cloudflare Workers AI model catalog. Requires a Cloudflare API token with Workers AI Read/Write permission and account ID; usage may be billable after any included allowance.',
  },
  {
    id: 'groq',
    label: 'Groq',
    keyEnvVar: 'AI_KEY_GROQ',
    baseEnvVar: 'AI_BASE_GROQ',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    freeTierVerified: false,
    notes:
      'OpenAI-compatible endpoint serving open-weight models (e.g. Llama, Mixtral). Requires an API key; current free-tier terms must be verified before relying on it.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyEnvVar: 'AI_KEY_OPENROUTER',
    baseEnvVar: 'AI_BASE_OPENROUTER',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    freeTierVerified: false,
    notes:
      'Aggregator with a rotating pool of free models (suffixed :free) that carry rate limits. Requires an API key; quota terms change over time.',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    keyEnvVar: 'AI_KEY_MISTRAL',
    baseEnvVar: 'AI_BASE_MISTRAL',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    freeTierVerified: false,
    notes: 'OpenAI-compatible API serving open-weight Mistral models. Requires an API key.',
  },
  {
    id: 'openai-compatible',
    label: 'Custom OpenAI-compatible',
    keyEnvVar: 'AI_KEY_CUSTOM',
    baseEnvVar: 'AI_BASE_CUSTOM',
    defaultBaseUrl: '',
    freeTierVerified: false,
    notes: 'Any self-hosted or cloud OpenAI-compatible server (vLLM, Ollama server, LiteLLM…).',
  },
  {
    id: 'mock',
    label: 'Development mock',
    keyEnvVar: 'ENABLE_MOCK_PROVIDER',
    baseEnvVar: '',
    defaultBaseUrl: '',
    freeTierVerified: false,
    notes:
      'DEVELOPMENT ONLY. Streams a clearly-labelled fake response. Only active when the secret ENABLE_MOCK_PROVIDER=true is set; never enable in production.',
  },
];

export function getProvider(id: string): ProviderDefinition | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

/** Resolve secret env var names for a provider id (registry-driven, so the
 *  frontend docs always match what the edge function actually reads). */
export function providerEnvNames(providerId: string): {
  key: string;
  base: string;
} {
  const def = getProvider(providerId);
  if (def) return { key: def.keyEnvVar, base: def.baseEnvVar };
  const upper = providerId.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return { key: `AI_KEY_${upper}`, base: `AI_BASE_${upper}` };
}
