-- ============================================================================
-- CreateMind — server-side functions, triggers and RPCs
--
-- Security model:
--   * is_admin()            : SECURITY DEFINER, safe to expose (reads own JWT).
--   * handle_new_user()     : signup bootstrap (profile + welcome credits).
--   * consume_credits()     : atomic billing — SERVICE ROLE ONLY.
--   * record_usage_failure()：failed ops cost 0 — SERVICE ROLE ONLY.
--   * admin_*()             : privileged RPCs, guarded by is_admin().
-- ============================================================================

-- ------------------------------- is_admin ---------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

-- Callable by everyone: it only reveals whether the *caller's own* JWT has
-- the admin role, and policies depend on it.
grant execute on function public.is_admin() to public;

-- --------------------------- signup bootstrap -----------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grant integer;
begin
  -- Profile
  insert into public.profiles (id, email, display_name, locale, theme)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'en'),
    coalesce(nullif(new.raw_user_meta_data ->> 'theme', ''), 'dark')
  )
  on conflict (id) do nothing;

  -- Credit account
  insert into public.credit_accounts (user_id, balance, lifetime_used)
  values (new.id, 0, 0)
  on conflict (user_id) do nothing;

  -- Welcome grant (configured in app_config; default 100)
  select coalesce(
    nullif(app_config.value ->> 'signup_grant_credits', '')::integer,
    100
  )
  into v_grant
  from (select 1) one
  left join public.app_config on app_config.key = 'signup_grant_credits';

  if v_grant > 0 then
    update public.credit_accounts
       set balance = balance + v_grant, updated_at = now()
     where user_id = new.id;

    insert into public.credit_transactions (user_id, amount, balance_after, kind, note)
    values (new.id, v_grant, v_grant, 'signup_grant', 'Welcome to CreateMind');
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------- billing (service) ----------------------------

-- Atomic credit consumption. Charges ONLY on success; raises on insufficient
-- balance without any side effects (single transaction).
create or replace function public.consume_credits(
  p_user_id   uuid,
  p_amount    integer,
  p_model_key text,
  p_action    text,
  p_ref_type  text default null,
  p_ref_id    uuid default null,
  p_metadata  jsonb default '{}'::jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  if p_user_id is null or p_amount is null or p_amount < 0 then
    raise exception 'invalid_credit_request' using errcode = '22023';
  end if;

  select balance into v_balance
  from public.credit_accounts
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'credit_account_not_found' using errcode = 'P0002';
  end if;

  if v_balance < p_amount then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;

  update public.credit_accounts
     set balance = balance - p_amount,
         lifetime_used = lifetime_used + p_amount,
         updated_at = now()
   where user_id = p_user_id;

  insert into public.credit_transactions
    (user_id, amount, balance_after, kind, ref_type, ref_id, note)
  values
    (p_user_id, -p_amount, v_balance - p_amount, 'usage', p_ref_type, p_ref_id, p_action);

  insert into public.usage_events (user_id, action, model_key, credits, status, metadata)
  values (p_user_id, p_action, p_model_key, p_amount, 'success', coalesce(p_metadata, '{}'::jsonb));

  return v_balance - p_amount;
end;
$$;

revoke execute on function public.consume_credits(uuid, integer, text, text, text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.consume_credits(uuid, integer, text, text, text, uuid, jsonb)
  to service_role;

-- Failed operations must never charge: record the attempt with zero credits.
create or replace function public.record_usage_failure(
  p_user_id   uuid,
  p_action    text,
  p_model_key text default null,
  p_metadata  jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    raise exception 'invalid_user' using errcode = '22023';
  end if;
  insert into public.usage_events (user_id, action, model_key, credits, status, metadata)
  values (p_user_id, p_action, p_model_key, 0, 'failed', coalesce(p_metadata, '{}'::jsonb));
end;
$$;

revoke execute on function public.record_usage_failure(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_usage_failure(uuid, text, text, jsonb)
  to service_role;

-- --------------------------- admin-guarded RPCs ---------------------------

-- Grant or revoke a role. Only existing admins may call this — users can
-- never escalate their own privileges (RLS also blocks direct writes).
create or replace function public.admin_assign_role(
  p_user_id uuid,
  p_role    public.user_role
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  insert into public.user_roles (user_id, role, granted_by)
  values (p_user_id, p_role, auth.uid())
  on conflict (user_id, role) do nothing;

  return true;
end;
$$;

revoke execute on function public.admin_assign_role(uuid, public.user_role)
  from public, anon;
grant execute on function public.admin_assign_role(uuid, public.user_role)
  to authenticated, service_role;

create or replace function public.admin_remove_role(
  p_user_id uuid,
  p_role    public.user_role
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;

  delete from public.user_roles
  where user_id = p_user_id and role = p_role;

  return true;
end;
$$;

revoke execute on function public.admin_remove_role(uuid, public.user_role)
  from public, anon;
grant execute on function public.admin_remove_role(uuid, public.user_role)
  to authenticated, service_role;

-- Server-side credit adjustment (admin only). Balance can never go below 0.
create or replace function public.admin_adjust_credits(
  p_user_id uuid,
  p_amount  integer,
  p_note    text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_new     integer;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_user_id is null or p_amount is null or p_amount = 0 then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;

  select balance into v_balance
  from public.credit_accounts
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'credit_account_not_found' using errcode = 'P0002';
  end if;

  v_new := v_balance + p_amount;
  if v_new < 0 then
    raise exception 'balance_cannot_go_negative' using errcode = '22023';
  end if;

  update public.credit_accounts
     set balance = v_new, updated_at = now()
   where user_id = p_user_id;

  insert into public.credit_transactions
    (user_id, amount, balance_after, kind, note, created_by)
  values
    (p_user_id, p_amount, v_new, 'admin_adjustment', left(coalesce(p_note, 'Admin adjustment'), 500), auth.uid());

  return v_new;
end;
$$;

revoke execute on function public.admin_adjust_credits(uuid, integer, text)
  from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text)
  to authenticated, service_role;

-- Monthly plan grant (admin-triggered in Part 1; cron-ready for later).
create or replace function public.grant_plan_credits(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount integer;
  v_balance integer;
  v_new    integer;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;

  select coalesce(p.monthly_credits, 0) into v_amount
  from public.profiles pf
  join public.plans p on p.code = pf.plan_code
  where pf.id = p_user_id;

  if not found or v_amount <= 0 then
    raise exception 'no_monthly_credits_for_plan' using errcode = 'P0002';
  end if;

  select balance into v_balance
  from public.credit_accounts
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'credit_account_not_found' using errcode = 'P0002';
  end if;

  v_new := v_balance + v_amount;

  update public.credit_accounts
     set balance = v_new, updated_at = now()
   where user_id = p_user_id;

  insert into public.credit_transactions
    (user_id, amount, balance_after, kind, note, created_by)
  values
    (p_user_id, v_amount, v_new, 'monthly_grant', 'Monthly plan credits', auth.uid());

  return v_new;
end;
$$;

revoke execute on function public.grant_plan_credits(uuid) from public, anon;
grant execute on function public.grant_plan_credits(uuid) to authenticated, service_role;

-- --------------------- profile protection trigger --------------------------
-- Users may edit their own profile, but never their plan_code, email or id.
-- Admins (via RLS) may change plans server-side.

create or replace function public.enforce_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'profile_id_immutable' using errcode = '42501';
  end if;
  if new.plan_code is distinct from old.plan_code and not public.is_admin() then
    raise exception 'plan_change_forbidden' using errcode = '42501';
  end if;
  if new.email is distinct from old.email and not public.is_admin() then
    raise exception 'email_change_forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.enforce_profile_update();
