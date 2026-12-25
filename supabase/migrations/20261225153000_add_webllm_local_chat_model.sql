-- Browser-local WebLLM model. Inference runs on the user's device; no provider secret or server GPU.
insert into public.model_catalog (
  provider, model_key, display_name, modality, license, description,
  enabled, credit_cost, requires_premium, sort_order
) values (
  'webllm',
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  'Qwen 2.5 0.5B · On-device (Free)',
  'chat',
  'Apache-2.0',
  'Runs locally in a WebGPU-compatible browser using WebLLM. Model files are downloaded to the device and cached by the browser. Requires approximately 1 GB of GPU memory; device/browser support varies.',
  true,
  0,
  false,
  0
)
on conflict (model_key) do update set
  provider = excluded.provider,
  display_name = excluded.display_name,
  modality = excluded.modality,
  license = excluded.license,
  description = excluded.description,
  enabled = true,
  credit_cost = 0,
  requires_premium = false,
  sort_order = 0,
  updated_at = now();
