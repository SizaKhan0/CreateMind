-- CreateMind: switch the public chat catalog to a self-hosted Ollama model.
-- Cloudflare Workers AI is no longer part of the default chat path.
-- The model is deliberately disabled until a protected HTTPS Ollama endpoint
-- is configured in Supabase Edge Function secrets.
update public.model_catalog
set enabled = false
where provider = 'cloudflare';

insert into public.model_catalog
  (provider, model_key, display_name, modality, license, description,
   enabled, credit_cost, requires_premium, sort_order)
values
  ('ollama', 'qwen2.5:7b', 'Qwen 2.5 7B · Self-hosted',
   'chat', 'Apache 2.0',
   'Open-weight Qwen 2.5 7B Instruct served by your own authenticated Ollama endpoint. Zero CreateMind credits; server hardware and hosting capacity still apply.',
   false, 0, false, 1)
on conflict (model_key) do update
set provider = excluded.provider,
    display_name = excluded.display_name,
    modality = excluded.modality,
    license = excluded.license,
    description = excluded.description,
    credit_cost = 0,
    requires_premium = false,
    sort_order = excluded.sort_order;
