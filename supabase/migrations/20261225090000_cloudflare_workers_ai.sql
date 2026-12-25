-- CreateMind: add a verified Cloudflare Workers AI chat model.
-- Disabled by default: the owner must configure AI_KEY_CLOUDFLARE and
-- AI_ACCOUNT_CLOUDFLARE as Supabase Edge Function secrets, then enable it
-- from Admin → Models after checking current account pricing/allowance.
insert into public.model_catalog
  (provider, model_key, display_name, modality, license, description, enabled, credit_cost, requires_premium, sort_order)
values
  ('cloudflare', '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
   'Llama 3.3 70B · Cloudflare', 'chat',
   'Llama 3.3 Community License',
   'Cloudflare Workers AI hosted Llama 3.3 70B. Disabled until the owner configures a Cloudflare API token and verifies current usage pricing.',
   false, 1, false, 5)
on conflict (model_key) do nothing;
