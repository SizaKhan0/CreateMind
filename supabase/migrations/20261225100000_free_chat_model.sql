-- CreateMind: make the Cloudflare Workers AI starter model credit-free.
-- This removes CreateMind's internal credit deduction only. It does NOT
-- bypass Cloudflare's Workers AI daily neuron allowance, request limits,
-- account requirements, or any provider-side billing rules.
update public.model_catalog
set credit_cost = 0,
    requires_premium = false,
    description = 'Credit-free inside CreateMind. Provider usage remains subject to Cloudflare Workers AI free allocation, rate limits, and account terms.'
where provider = 'cloudflare'
  and model_key = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
