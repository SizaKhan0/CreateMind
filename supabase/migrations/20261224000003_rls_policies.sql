-- ============================================================================
-- CreateMind — Row Level Security policies
--
-- Rules enforced here (verified by supabase/tests/rls_tests.sql):
--   * Every user-facing table has RLS ENABLED.
--   * Users read/modify ONLY their own private rows.
--   * Conversation messages are visible only to the conversation owner —
--     administrators cannot read other users' chats.
--   * user_roles, credit_accounts writes, credit_transactions writes and
--     app_config are NOT client-writable (no policies => deny by default).
--   * Model catalog & plans: readable by users, writable by admins only.
-- ============================================================================

-- Helper: the table owner bypasses RLS, so policies below are written for
-- API roles (anon / authenticated / service_role).

-- -------------------------------- profiles --------------------------------
alter table public.profiles enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- (No insert/delete policies: rows are created by the signup trigger and
--  deletions are account-removal operations handled server-side.)

-- -------------------------------- user_roles -------------------------------
alter table public.user_roles enable row level security;

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select using (user_id = auth.uid() or public.is_admin());

-- NO insert / update / delete policies: clients can never grant themselves
-- roles. Writes happen only through admin_assign_role/admin_remove_role
-- (security definer) or by the project owner in the SQL editor.

-- -------------------------------- plans -----------------------------------
alter table public.plans enable row level security;

drop policy if exists plans_select on public.plans;
create policy plans_select on public.plans
  for select using (true);

drop policy if exists plans_admin_write on public.plans;
create policy plans_admin_write on public.plans
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------ app_config ---------------------------------
alter table public.app_config enable row level security;

drop policy if exists app_config_admin_select on public.app_config;
create policy app_config_admin_select on public.app_config
  for select using (public.is_admin());

-- (No client writes at all.)

-- ----------------------------- model_catalog -------------------------------
alter table public.model_catalog enable row level security;

drop policy if exists model_catalog_select on public.model_catalog;
create policy model_catalog_select on public.model_catalog
  for select using (enabled or public.is_admin());

drop policy if exists model_catalog_admin_write on public.model_catalog;
create policy model_catalog_admin_write on public.model_catalog
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------- conversations -------------------------------
alter table public.conversations enable row level security;

drop policy if exists conversations_select on public.conversations;
create policy conversations_select on public.conversations
  for select using (user_id = auth.uid());

drop policy if exists conversations_insert on public.conversations;
create policy conversations_insert on public.conversations
  for insert with check (user_id = auth.uid());

drop policy if exists conversations_update on public.conversations;
create policy conversations_update on public.conversations
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists conversations_delete on public.conversations;
create policy conversations_delete on public.conversations
  for delete using (user_id = auth.uid());

-- -------------------------------- messages ---------------------------------
alter table public.messages enable row level security;

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages
  for select using (user_id = auth.uid());

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert with check (user_id = auth.uid());

drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages
  for delete using (user_id = auth.uid());

-- ---------------------------- credit accounts ------------------------------
alter table public.credit_accounts enable row level security;

drop policy if exists credit_accounts_select on public.credit_accounts;
create policy credit_accounts_select on public.credit_accounts
  for select using (user_id = auth.uid() or public.is_admin());

-- NO insert/update policies: balances change only via consume_credits(),
-- admin_adjust_credits(), grant_plan_credits() and the signup trigger.

-- --------------------------- credit transactions ---------------------------
alter table public.credit_transactions enable row level security;

drop policy if exists credit_transactions_select on public.credit_transactions;
create policy credit_transactions_select on public.credit_transactions
  for select using (user_id = auth.uid() or public.is_admin());

-- NO client writes: ledger rows are appended by security-definer functions.

-- ------------------------------ usage events -------------------------------
alter table public.usage_events enable row level security;

drop policy if exists usage_events_select on public.usage_events;
create policy usage_events_select on public.usage_events
  for select using (user_id = auth.uid() or public.is_admin());

-- NO client writes.

-- -------------------------------- creations --------------------------------
alter table public.creations enable row level security;

drop policy if exists creations_select on public.creations;
create policy creations_select on public.creations
  for select using (user_id = auth.uid());

drop policy if exists creations_insert on public.creations;
create policy creations_insert on public.creations
  for insert with check (user_id = auth.uid());

drop policy if exists creations_update on public.creations;
create policy creations_update on public.creations
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists creations_delete on public.creations;
create policy creations_delete on public.creations
  for delete using (user_id = auth.uid());
