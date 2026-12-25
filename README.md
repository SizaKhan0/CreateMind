# CreateMind

**Imagine More. Create Anything.**

CreateMind is a cloud-based AI creative studio — AI Chat today, with AI Image and
AI Video generation scheduled for Parts 2 and 3 of the build. All inference runs
server-side; nothing heavy ever runs in the browser.

![Stack](https://img.shields.io/badge/React_19-TypeScript-blue) ![Styling](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8) ![Backend](https://img.shields.io/badge/Supabase-Postgres_%2B_RLS-3ecf8e)

---

## Table of contents

1. [Architecture](#architecture)
2. [Local development](#local-development)
3. [Environment variables](#environment-variables)
4. [Supabase setup](#supabase-setup)
5. [Authentication configuration](#authentication-configuration)
6. [AI provider setup](#ai-provider-setup)
7. [First-admin bootstrap](#first-admin-bootstrap)
8. [Database migrations & tests](#database-migrations--tests)
9. [Deployment (Cloudflare Pages)](#deployment-cloudflare-pages)
10. [Testing](#testing)
11. [Project structure](#project-structure)
12. [Roadmap](#roadmap)

---

## Architecture

```
Browser (React 19 + Vite + Tailwind v4)
   │  Supabase JS client (anon key — RLS protects all data)
   ├── REST queries ──────────────► Supabase Postgres (RLS on every table)
   ├── Auth (email/password, PKCE) ► Supabase Auth
   └── fetch (user JWT) ──────────► Edge Function `ai-chat` (server-side)
                                        │  provider adapter (OpenAI-compatible)
                                        ├── Self-hosted Ollama / vLLM / custom (plus optional hosted APIs)
                                        └── service-role RPCs: consume_credits,
                                            record_usage_failure
```

Key security properties:

- **RLS on every application table** — users only ever read/write their own rows.
- **Conversation messages are private to their owner** — even administrators
  cannot read them (verified by `supabase/tests/rls_tests.sql`).
- **No client-writable privilege tables** — `user_roles`, `credit_accounts`
  writes, `credit_transactions`, `usage_events` and `app_config` have no
  client write policies; changes happen only through security-definer
  functions guarded by `is_admin()`.
- **Provider API keys live in Supabase secrets** and are only read inside the
  edge function — they never reach the browser.
- **Credits are charged only after a successful completion**, atomically, via
  `consume_credits()`. Failures record a zero-credit usage event.

## Local development

Requirements: Node.js ≥ 20.19 (CI uses 22).

```bash
cp .env.example .env       # fill in your Supabase URL + anon key
npm install
npm run dev                # http://localhost:5173
```

Useful scripts:

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Vite dev server                       |
| `npm run typecheck` | TypeScript `--noEmit`                 |
| `npm run lint`      | ESLint (flat config)                  |
| `npm test`          | Vitest unit + component tests         |
| `npm run build`     | Typecheck + production build → `dist` |
| `npm run preview`   | Serve the production build            |

## Environment variables

`.env.example` contains placeholders only — never commit `.env`.

| Variable                  | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `VITE_SUPABASE_URL`       | Project URL, e.g. `https://<ref>.supabase.co`                |
| `VITE_SUPABASE_ANON_KEY`  | Publishable anon key (safe for browsers — RLS protects data) |
| `VITE_SITE_URL`           | Public origin of the app (no trailing slash)                 |
| `VITE_AUTH_REDIRECT_URL`  | Exact auth callback URL, e.g. `https://app.example/auth/callback` |

Server-side (Supabase **secrets**, never in the frontend bundle):

| Secret                    | Purpose                                                  |
| ------------------------- | -------------------------------------------------------- |
| `AI_KEY_GROQ` / `AI_BASE_GROQ`             | Groq key; base defaults to `https://api.groq.com/openai/v1` |
| `AI_KEY_OPENROUTER` / `AI_BASE_OPENROUTER` | OpenRouter key; base defaults to `https://openrouter.ai/api/v1` |
| `AI_KEY_MISTRAL` / `AI_BASE_MISTRAL`       | Mistral key; base defaults to `https://api.mistral.ai/v1` |
| `AI_KEY_CUSTOM` / `AI_BASE_CUSTOM`         | `openai-compatible` provider — **both required** (base has no default) |
| `AI_KEY_OLLAMA` / `AI_BASE_OLLAMA`         | Self-hosted Ollama endpoint behind an HTTPS reverse proxy that enforces Bearer-token authentication — **both required** |
| `ENABLE_MOCK_PROVIDER`    | `true` enables the clearly-marked dev mock (never in prod) |

These exact names are read by `functions/ai-chat/index.ts` and documented by
the frontend registry (`src/lib/chat/providers.ts`); the two are kept in sync
by unit tests. The chat UI shows which providers are configured via the
function's `/status` endpoint — no key ever reaches the browser.

## Supabase setup

This repository targets an **existing** Supabase project (do not create a new
one). To apply the schema:

1. Put the SQL files in `supabase/migrations/` in order and run them in the
   Supabase **SQL editor**, or use the Supabase CLI:
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```
2. **Do not run `supabase/tests/rls_tests.sql` against production.** It creates and deletes fixture users, changes credit balances, and toggles model-catalog rows. The supported test path is `npm run test:db`, which runs the migrations and RLS suite in an isolated in-memory PGlite database. Run it in CI or locally before any production release.
3. Deploy the edge function (source of truth: `functions/ai-chat/index.ts`):
   ```bash
   supabase functions deploy ai-chat --no-verify-jwt=false
   ```

### Tables created

`profiles`, `user_roles`, `plans`, `model_catalog`, `conversations`,
`messages`, `credit_accounts`, `credit_transactions`, `usage_events`,
`creations`, `app_config` — all with UUID primary keys, foreign keys,
timestamps, check constraints and indexes; **RLS enabled on all of them**.

## Authentication configuration

In the Supabase Dashboard → **Authentication → URL Configuration** set:

- **Site URL**: your production origin (e.g. `https://your-app.pages.dev`).
- **Redirect URLs**: add every environment you use, e.g.
  - `http://localhost:5173/auth/callback`
  - `https://your-app.pages.dev/auth/callback`
  - `https://your-app.pages.dev/reset-password`

The frontend uses these via `VITE_AUTH_REDIRECT_URL`.

**Email flows:** signup, email verification, forgot-password and password
reset are implemented (`/signup`, `/verify-email`, `/forgot-password`,
`/reset-password`, `/auth/callback`). Supabase's built-in email service sends
the messages; check **Authentication → Emails** for templates and rate limits.

**Google sign-in:** both `/login` and `/signup` now show a
**Continue with Google** button. It uses Supabase OAuth and returns through
`/auth/callback`. The button is ready in the frontend, but Google sign-in will
only work after you add your own OAuth credentials:

1. In Google Cloud Console → Google Auth Platform, create an OAuth client with
   application type **Web application**.
2. Add the production website origin (for example
   `https://createmind.pages.dev`) under **Authorized JavaScript origins**.
3. In Supabase Dashboard → Authentication → Providers → Google, enable Google
   and copy the displayed Supabase callback URL.
4. Add that exact Supabase callback URL to Google's **Authorized redirect URIs**.
5. Paste the Google Client ID and Client Secret into Supabase's Google provider
   settings and save.
6. In Supabase → Authentication → URL Configuration, set the production Site
   URL and allow `https://createmind.pages.dev/auth/callback` (plus any preview
   origins you intend to test).

Keep the Google Client Secret in Supabase only; never put it in frontend
environment variables or GitHub. If the Google OAuth consent screen is in
Testing mode, add your Google account as a test user.

## AI provider setup

AI Chat uses a **provider-adapter architecture**: `model_catalog.provider`
selects an adapter inside the `ai-chat` edge function. Adapters speak the
OpenAI-compatible `chat/completions` API.

**Verified free-tier status: none of the providers below is asserted to be
free.** Free tiers and quotas change frequently and could not be verified from
this environment — every adapter requires you to supply your own key and to
verify the provider's current terms yourself before promising users anything.

To enable a provider:

1. Obtain an API key directly from the provider (respect its terms/rate limits).
2. Store it as a Supabase secret (Dashboard → Edge Functions → Secrets, or):
   ```bash
   supabase secrets set AI_KEY_GROQ=gsk_...
   ```
3. In the **Admin Panel → Models**, set the model's `enabled` toggle on.
4. The chat UI shows a **Ready** badge per model; unconfigured providers show
   **Provider not configured** with the exact secret name in the error.

Seeded catalog entries (all `enabled = false` until you configure a key):

| Provider          | Model                                          | License (declared)            |
| ----------------- | ---------------------------------------------- | ----------------------------- |
| `groq`            | `llama-3.3-70b-versatile`                      | Llama 3.3 Community License   |
| `openrouter`      | `meta-llama/llama-3.3-70b-instruct:free`       | Llama 3.3 Community License   |
| `mistral`         | `mistral-small-latest`                         | Apache 2.0                    |
| `openai-compatible` | `gpt-oss-120b`                               | Apache 2.0                    |
| `groq`            | `llama-3.1-8b-instant` (premium gate example)  | Llama 3.1 Community License   |
| `mock`            | `mock-chat` — **development only**             | synthetic output (never real) |

> The `mock` adapter is disabled unless the secret `ENABLE_MOCK_PROVIDER=true`
> is set, and its output is prefixed with an explicit `[MOCK PROVIDER …]`
> banner. Never enable it in production.

## First-admin bootstrap

The first registered user is **not** an administrator (and never will be
automatically). To grant the first admin, the **project owner** runs this in
the Supabase SQL editor (as `postgres`, which bypasses RLS):

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users
where email = 'you@example.com'
on conflict do nothing;
```

All further role changes go through **Admin Panel → Roles**, which calls the
`admin_assign_role` / `admin_remove_role` RPCs — both reject non-admin callers
with `42501 not_authorized` (verified by the RLS test suite).

## Database migrations & tests

| File                                                | Contents                                     |
| --------------------------------------------------- | -------------------------------------------- |
| `supabase/migrations/20261224000001_initial_schema.sql` | Enums, tables, indexes, triggers         |
| `supabase/migrations/20261224000002_functions.sql`      | `is_admin`, signup trigger, billing RPCs |
| `supabase/migrations/20261224000003_rls_policies.sql`   | RLS enable + policies                   |
| `supabase/migrations/20261224000004_seed_data.sql`      | Plans, app_config, model catalog       |\n| `supabase/migrations/20261225072000_security_hardening.sql` | Private admin predicate, trigger grants, fixed search paths, role-targeted policies |
| `supabase/migrations/20261225072300_message_integrity.sql` | Restrict client message inserts to user messages; make chat history immutable to clients |
| `supabase/migrations/20261225110000_self_hosted_ollama_chat.sql` | Disable the Cloudflare chat model and add a zero-credit self-hosted Ollama model |
| `supabase/tests/rls_tests.sql`                          | 30+ assertions (ownership, escalation, billing) |

All migrations are idempotent (`IF NOT EXISTS` / `OR REPLACE` /
`on conflict do nothing`) so re-running them is safe.

## Deployment (Cloudflare Pages)

1. Push `main` to GitHub.
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Build settings:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Add the environment variables from [Environment variables](#environment-variables)
   (Production and Preview).
5. After the first deploy, add the deployed URL to the Supabase **Redirect
   URLs** list (see Authentication configuration).

`public/_redirects` provides the SPA fallback; `public/_headers` sets basic
security headers.

CI (GitHub Actions, `.github/workflows/ci.yml`) runs typecheck → lint → tests
→ production build on every push and pull request to `main`.

## Testing

```bash
npm test              # unit + component tests (Vitest + Testing Library)
```

Covered in CI:

- credit helpers (affordability, clamping, formatting)
- NDJSON stream parser (split chunks, malformed lines)
- provider registry (env names, no false "free" claims, mock labelling)
- i18n key parity (en ↔ bn), placeholder parity, interpolation
- UI primitives (Button states)
- route guards (anonymous redirect, admin gating, loading states)
- auth flows (invalid credentials, verify redirect, password validation,
  successful signup/login with mocked Supabase)
- **end-to-end chat flow** (conversation creation → message persist →
  streamed reply → balance update → error/retry) with an in-memory Supabase

Database tests run **locally/in CI only** (`npm run test:db`) against an
in-memory PGlite (WASM PostgreSQL) that applies every migration and then
executes `supabase/tests/rls_tests.sql`. The suite covers signup bootstrap,
cross-user isolation, privilege-escalation attempts, admin RPC authorization,
atomic credit accounting, model-catalog visibility, anon access and
message-injection defense. It fails hard if any assertion fails. Never run
this fixture-mutating SQL file in a live Supabase project; production checks
must be read-only catalog/policy audits or use a separate disposable project.

## Project structure

```
├── functions/ai-chat/        # Edge function (server-side inference + billing)
├── public/                   # favicon, hero art, _headers, _redirects
├── supabase/
│   ├── migrations/           # version-controlled SQL
│   └── tests/rls_tests.sql   # security test suite
├── src/
│   ├── components/
│   │   ├── auth/             # route guards
│   │   ├── layout/           # sidebar, topbar, mobile nav, drawer
│   │   ├── ui/               # Button, Field, Modal, Toast, primitives
│   │   └── Logo.tsx
│   ├── hooks/                # useAuth, useConversations, useMessages, useModels
│   ├── lib/                  # supabase client, i18n, theme, credits, chat
│   ├── pages/                # Home, Chat, Image, Video, Creations, Plans,
│   │                         # Settings, Admin, auth/*, NotFound
│   └── test/                 # vitest setup + mocks
├── .github/workflows/ci.yml
├── .env.example
└── vite.config.ts
```

## Roadmap

- **Part 1 (this build)** — core platform: auth, chat with streaming + credit
  accounting, plans/credits UI, admin foundation, security hardening.
- **Part 2** — AI Image & AI Video generation: cloud workers, job queue,
  progress tracking, creation gallery.
- **Part 3** — complete admin capabilities, model/license registry docs,
  performance & security hardening, launch readiness.

---

MIT licensed. Created for the CreateMind platform build.

### Self-hosted AI Chat (Ollama)

The default self-hosted route uses Ollama with the OpenAI-compatible `/v1/chat/completions` endpoint. It does not require Cloudflare Workers AI or a hosted model API.

1. Run Ollama on a server with sufficient RAM/CPU or GPU and install the model:
   ```bash
   ollama pull qwen2.5:7b
   ollama serve
   ```
2. Put the Ollama server behind an HTTPS reverse proxy. Do not expose Ollama's unauthenticated port directly to the public internet. Configure the proxy to require a Bearer token and forward authenticated requests to Ollama.
3. Set Supabase Edge Function secrets:
   ```bash
   supabase secrets set AI_BASE_OLLAMA=https://YOUR-OLLAMA-HOST/v1 AI_KEY_OLLAMA=YOUR_PROXY_BEARER_TOKEN
   ```
4. Enable the `qwen2.5:7b` model in Admin → Models only after the endpoint is reachable from Supabase Edge Functions.

The model uses zero CreateMind credits. This means no internal chat-credit deduction; it does not mean infinite compute. Capacity, concurrency, speed, RAM/VRAM, electricity and hosting availability depend on the server you operate. A small CPU server can be slow; public multi-user use needs adequate GPU capacity and rate limiting. Never expose the server URL or token in a `VITE_*` variable or browser code.
