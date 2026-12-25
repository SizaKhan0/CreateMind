-- ============================================================================
-- CreateMind — seed configuration (idempotent)
--
-- Free & premium plan structure. NO paid subscriptions, payment gateways or
-- billing are enabled — premium is a configurable plan until the owner
-- authorizes payments (Part 3+).
-- ============================================================================

-- Server-side configuration
insert into public.app_config (key, value) values
  ('signup_grant_credits', '100'::jsonb),
  ('free_monthly_credits', '300'::jsonb),
  ('premium_monthly_credits', '5000'::jsonb)
on conflict (key) do nothing;

-- Plans
insert into public.plans (code, name, description, monthly_credits, features, sort_order, is_active)
values
  (
    'free',
    'Free',
    'For exploring the platform',
    300,
    '["100 bonus credits when you sign up","Access to free chat models","Standard generation queue","Community support"]'::jsonb,
    0,
    true
  ),
  (
    'premium',
    'Premium',
    'For heavy creators',
    5000,
    '["All premium models","Higher credit limits","Priority generation queue","Image & video generation (Part 2)","Email support"]'::jsonb,
    1,
    true
  )
on conflict (code) do nothing;

-- Model catalog — real open-weight models behind provider adapters.
-- `enabled` starts false until an administrator configures the matching
-- provider API key (Supabase secret AI_KEY_<PROVIDER>) and flips it on.
insert into public.model_catalog
  (provider, model_key, display_name, modality, license, description, enabled, credit_cost, requires_premium, sort_order)
values
  ('groq', 'llama-3.3-70b-versatile', 'Llama 3.3 70B', 'chat',
   'Llama 3.3 Community License',
   'Fast open-weight 70B chat model served by Groq (OpenAI-compatible API).',
   false, 1, false, 10),
  ('openrouter', 'meta-llama/llama-3.3-70b-instruct:free', 'Llama 3.3 70B (free pool)', 'chat',
   'Llama 3.3 Community License',
   'OpenRouter free-model pool; rate limits apply and availability rotates.',
   false, 1, false, 20),
  ('mistral', 'mistral-small-latest', 'Mistral Small', 'chat',
   'Apache 2.0',
   'Mistral open-weight chat model via the Mistral API (OpenAI-compatible).',
   false, 1, false, 30),
  ('openai-compatible', 'gpt-oss-120b', 'GPT-OSS 120B', 'chat',
   'Apache 2.0',
   'Open-weight 120B model on any OpenAI-compatible server (vLLM, LiteLLM, …).',
   false, 1, false, 40),
  ('groq', 'llama-3.1-8b-instant', 'Llama 3.1 8B Instant', 'chat',
   'Llama 3.1 Community License',
   'Lightweight, very fast chat model — good for the free plan.',
   false, 1, true, 50),
  ('mock', 'mock-chat', 'Mock Chat (development only)', 'chat',
   'n/a — synthetic output',
   'DEVELOPMENT ONLY. Streams clearly-labelled fake text; enable only when the secret ENABLE_MOCK_PROVIDER=true is set.',
   false, 1, false, 999)
on conflict (model_key) do nothing;
