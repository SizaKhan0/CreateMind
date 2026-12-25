-- ============================================================================
-- CreateMind — Part 1 initial application schema
-- Repeatable/idempotent: all statements use IF NOT EXISTS / OR REPLACE.
-- ============================================================================

-- pgcrypto is present on Supabase; it is only needed for crypt()/gen_salt()
-- (used by the test fixtures). gen_random_uuid() is core PostgreSQL ≥ 13, so
-- the schema itself does not depend on the extension.
do $$ begin
  create schema if not exists extensions;
  create extension if not exists pgcrypto with schema extensions;
exception when others then
  raise notice 'pgcrypto not available here (%) — continuing without it', sqlerrm;
end $$;

-- ----------------------------- Enum types ----------------------------------

do $$ begin
  create type public.user_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.model_modality as enum ('chat', 'image', 'video');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.msg_role as enum ('user', 'assistant', 'system');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.msg_status as enum ('complete', 'partial', 'error');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.credit_tx_kind as enum ('signup_grant', 'usage', 'admin_adjustment', 'monthly_grant');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.creation_status as enum ('pending', 'processing', 'completed', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.usage_status as enum ('success', 'failed');
exception when duplicate_object then null; end $$;

-- --------------------------- Shared utilities ------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------ app_config ---------------------------------
-- Small key/value store for server-side configuration (admin readable only).

create table if not exists public.app_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- --------------------------------- plans ----------------------------------

create table if not exists public.plans (
  code             text primary key check (code in ('free', 'premium')),
  name             text not null check (length(name) between 1 and 60),
  description      text check (description is null or length(description) <= 500),
  monthly_credits  integer not null default 0 check (monthly_credits >= 0),
  is_active        boolean not null default true,
  features         jsonb not null default '[]'::jsonb
                   check (jsonb_typeof(features) = 'array'),
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists plans_set_updated_at on public.plans;
create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

-- -------------------------------- profiles --------------------------------
-- One row per auth user. `email` is copied from auth.users by trigger so the
-- admin panel can list users without exposing the auth admin API to browsers.

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  username     text unique check (username is null or username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (display_name is null or length(display_name) between 1 and 60),
  avatar_url   text check (avatar_url is null or length(avatar_url) <= 500),
  locale       text not null default 'en' check (locale in ('en', 'bn')),
  theme        text not null default 'dark' check (theme in ('dark', 'light')),
  plan_code    text not null default 'free' references public.plans (code),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists profiles_email_idx on public.profiles (email);
create index if not exists profiles_plan_idx on public.profiles (plan_code);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ------------------------------ user_roles --------------------------------
-- Privileged rows: NEVER writable by clients (no RLS insert/update/delete
-- policies). Managed only by security-definer admin functions or the project
-- owner directly in the SQL editor.

create table if not exists public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.user_role not null,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null,
  primary key (user_id, role)
);

create index if not exists user_roles_role_idx on public.user_roles (role);

-- ----------------------------- model_catalog ------------------------------

create table if not exists public.model_catalog (
  id               uuid primary key default gen_random_uuid(),
  provider         text not null check (length(provider) between 1 and 60),
  model_key        text not null unique check (length(model_key) between 1 and 200),
  display_name     text not null check (length(display_name) between 1 and 120),
  modality         public.model_modality not null,
  license          text check (license is null or length(license) <= 200),
  description      text check (description is null or length(description) <= 1000),
  enabled          boolean not null default false,
  credit_cost      integer not null default 1 check (credit_cost >= 0),
  requires_premium boolean not null default false,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists model_catalog_lookup_idx
  on public.model_catalog (modality, enabled, sort_order);

drop trigger if exists model_catalog_set_updated_at on public.model_catalog;
create trigger model_catalog_set_updated_at
  before update on public.model_catalog
  for each row execute function public.set_updated_at();

-- ----------------------------- conversations ------------------------------

create table if not exists public.conversations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null default 'New conversation'
             check (length(title) between 1 and 120),
  model_key  text references public.model_catalog (model_key) on delete set null,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- -------------------------------- messages --------------------------------

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            public.msg_role not null,
  content         text not null check (length(content) between 1 and 100000),
  status          public.msg_status not null default 'complete',
  credits_used    integer not null default 0 check (credits_used >= 0),
  model_key       text,
  created_at      timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);
create index if not exists messages_user_created_idx
  on public.messages (user_id, created_at desc);

-- A message must belong to the same owner as its conversation (defense in
-- depth on top of RLS: prevents cross-user message injection).
create or replace function public.enforce_message_conversation_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from conversations where id = new.conversation_id;
  if v_owner is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  if v_owner <> new.user_id then
    raise exception 'conversation_owner_mismatch' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_owner_check on public.messages;
create trigger messages_owner_check
  before insert on public.messages
  for each row execute function public.enforce_message_conversation_owner();

-- ----------------------------- credit accounts ----------------------------

create table if not exists public.credit_accounts (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  balance       integer not null default 0 check (balance >= 0),
  lifetime_used integer not null default 0 check (lifetime_used >= 0),
  updated_at    timestamptz not null default now()
);

drop trigger if exists credit_accounts_set_updated_at on public.credit_accounts;
create trigger credit_accounts_set_updated_at
  before update on public.credit_accounts
  for each row execute function public.set_updated_at();

-- --------------------------- credit transactions --------------------------

create table if not exists public.credit_transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  amount       integer not null,
  balance_after integer not null check (balance_after >= 0),
  kind         public.credit_tx_kind not null,
  ref_type     text,
  ref_id       uuid,
  note         text check (note is null or length(note) <= 500),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists credit_transactions_user_created_idx
  on public.credit_transactions (user_id, created_at desc);

-- ------------------------------ usage events ------------------------------

create table if not exists public.usage_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  action     text not null check (length(action) between 1 and 100),
  model_key  text,
  credits    integer not null default 0 check (credits >= 0),
  status     public.usage_status not null default 'success',
  metadata   jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists usage_events_user_created_idx
  on public.usage_events (user_id, created_at desc);
create index if not exists usage_events_created_idx
  on public.usage_events (created_at desc);

-- -------------------------------- creations -------------------------------
-- Image/video outputs (Part 2 fills in worker writes; schema ready now).

create table if not exists public.creations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  kind          public.model_modality not null check (kind in ('image', 'video')),
  prompt        text not null check (length(prompt) between 1 and 10000),
  model_key     text,
  status        public.creation_status not null default 'completed',
  media_url     text check (media_url is null or length(media_url) <= 2000),
  thumbnail_url text check (thumbnail_url is null or length(thumbnail_url) <= 2000),
  credits_used  integer not null default 0 check (credits_used >= 0),
  metadata      jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at    timestamptz not null default now()
);

create index if not exists creations_user_created_idx
  on public.creations (user_id, created_at desc);
