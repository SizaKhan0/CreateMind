-- CreateMind: browser-local inference is disabled to protect user device resources.
-- Cloud inference remains unavailable until a real provider secret is configured.
update public.model_catalog
set enabled = false,
    description = 'Deprecated: browser-local WebGPU inference is disabled. Use a configured server-side provider instead.',
    updated_at = now()
where provider = 'webllm';

-- Never silently enable a cloud provider: it must be explicitly configured
-- with a valid secret and a verified model before being exposed to users.
update public.model_catalog
set enabled = false,
    updated_at = now()
where modality = 'chat'
  and provider in ('groq', 'openrouter', 'mistral', 'openai-compatible', 'ollama', 'mock');
