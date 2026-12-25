-- CreateMind production security hardening.
-- Safe/idempotent: no user rows, balances, model catalog rows, or auth settings are changed.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- Keep the admin predicate out of the exposed public API schema.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'::public.user_role
  );
$$;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;

-- Harden trigger functions. Trigger execution does not require client EXECUTE grants.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grant integer;
begin
  insert into public.profiles (id, email, display_name, locale, theme)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'en'),
    coalesce(nullif(new.raw_user_meta_data ->> 'theme', ''), 'dark')
  )
  on conflict (id) do nothing;

  insert into public.credit_accounts (user_id, balance, lifetime_used)
  values (new.id, 0, 0)
  on conflict (user_id) do nothing;

  select coalesce(
    nullif(public.app_config.value ->> 'signup_grant_credits', '')::integer,
    100
  )
  into v_grant
  from (select 1) one
  left join public.app_config on public.app_config.key = 'signup_grant_credits';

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
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.enforce_message_conversation_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner
  from public.conversations
  where id = new.conversation_id;

  if v_owner is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  if v_owner <> new.user_id then
    raise exception 'conversation_owner_mismatch' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_message_conversation_owner() from public, anon, authenticated;

create or replace function public.enforce_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'profile_id_immutable' using errcode = '42501';
  end if;
  if new.plan_code is distinct from old.plan_code and not private.is_admin() then
    raise exception 'plan_change_forbidden' using errcode = '42501';
  end if;
  if new.email is distinct from old.email and not private.is_admin() then
    raise exception 'email_change_forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_profile_update() from public, anon, authenticated;

-- Admin RPCs retain their authenticated-only entry points and explicit admin guard.
create or replace function public.admin_assign_role(
  p_user_id uuid,
  p_role public.user_role
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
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
revoke all on function public.admin_assign_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_assign_role(uuid, public.user_role) to authenticated, service_role;

create or replace function public.admin_remove_role(
  p_user_id uuid,
  p_role public.user_role
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;

  delete from public.user_roles where user_id = p_user_id and role = p_role;
  return true;
end;
$$;
revoke all on function public.admin_remove_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_remove_role(uuid, public.user_role) to authenticated, service_role;

create or replace function public.admin_adjust_credits(
  p_user_id uuid,
  p_amount integer,
  p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
  v_new integer;
begin
  if not private.is_admin() then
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
    (p_user_id, p_amount, v_new, 'admin_adjustment',
     left(coalesce(p_note, 'Admin adjustment'), 500), auth.uid());

  return v_new;
end;
$$;
revoke all on function public.admin_adjust_credits(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text) to authenticated, service_role;

create or replace function public.grant_plan_credits(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount integer;
  v_balance integer;
  v_new integer;
begin
  if not private.is_admin() then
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
revoke all on function public.grant_plan_credits(uuid) from public, anon;
grant execute on function public.grant_plan_credits(uuid) to authenticated, service_role;

-- Explicit role targeting avoids invoking private admin helpers for anonymous requests.
alter policy app_config_admin_select on public.app_config to authenticated
  using (private.is_admin());

alter policy conversations_delete on public.conversations to authenticated;
alter policy conversations_insert on public.conversations to authenticated;
alter policy conversations_select on public.conversations to authenticated;
alter policy conversations_update on public.conversations to authenticated;

alter policy creations_delete on public.creations to authenticated;
alter policy creations_insert on public.creations to authenticated;
alter policy creations_select on public.creations to authenticated;
alter policy creations_update on public.creations to authenticated;

alter policy messages_delete on public.messages to authenticated;
alter policy messages_insert on public.messages to authenticated;
alter policy messages_select on public.messages to authenticated;
alter policy messages_update on public.messages to authenticated;

alter policy credit_accounts_select on public.credit_accounts to authenticated
  using ((user_id = auth.uid()) or private.is_admin());
alter policy credit_transactions_select on public.credit_transactions to authenticated
  using ((user_id = auth.uid()) or private.is_admin());

alter policy model_catalog_admin_write on public.model_catalog to authenticated
  using (private.is_admin()) with check (private.is_admin());
drop policy model_catalog_select on public.model_catalog;
create policy model_catalog_select_anon on public.model_catalog
  for select to anon using (enabled);
create policy model_catalog_select_authenticated on public.model_catalog
  for select to authenticated using (enabled or private.is_admin());

alter policy plans_admin_write on public.plans to authenticated
  using (private.is_admin()) with check (private.is_admin());

alter policy profiles_select on public.profiles to authenticated
  using ((id = auth.uid()) or private.is_admin());
alter policy profiles_update on public.profiles to authenticated
  using ((id = auth.uid()) or private.is_admin())
  with check ((id = auth.uid()) or private.is_admin());

alter policy usage_events_select on public.usage_events to authenticated
  using ((user_id = auth.uid()) or private.is_admin());
alter policy user_roles_select on public.user_roles to authenticated
  using ((user_id = auth.uid()) or private.is_admin());

-- The old exposed helper is no longer referenced by policies or RPCs.
drop function if exists public.is_admin();
