-- ============================================================================
-- CreateMind — database & RLS test suite (Part 1)
--
-- Run as a single script against the project (Supabase SQL editor or the
-- Supabase connector execute_query). Produces a result table:
--   test_name | status (PASS/FAIL) | details
-- Test rows are cleaned up at the end (no rollback needed, works on hosts
-- that run each statement in autocommit).
--
-- Covered:
--   1. signup bootstrap (profile + credit account + welcome grant)
--   2. cross-user isolation on conversations / messages (incl. admin)
--   3. privilege-escalation attempts (user_roles, credit_accounts, plans)
--   4. admin RPC authorization (positive + negative)
--   5. atomic credit accounting (charge, insufficient-balance rollback,
--      failed operations cost 0)
--   6. model catalog visibility + admin write
--   7. profile field protection (plan_code / email)
--   8. message↔conversation ownership trigger
--   9. schema/RLS verification catalog
-- ============================================================================

create temporary table if not exists _results (
  id        serial primary key,
  test_name text not null,
  status    text not null,
  details   text default ''
);

-- Clear previous runs of this script in the same session.
delete from _results;

-- Remove any leftover fixtures from an earlier partial run.
delete from auth.users
where email in ('createmind_rls_a@test.example', 'createmind_rls_b@test.example');
delete from public.model_catalog where model_key = 'evil-model';

-- Tests record results while temporarily switched to API roles.
grant select, insert on table _results to authenticated, anon, service_role;
grant usage, select on sequence _results_id_seq to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Test fixtures: two confirmed users (signup trigger must bootstrap them)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous
) values
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'authenticated', 'authenticated',
    'createmind_rls_a@test.example',
    extensions.crypt('test-password-123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"RLS Test A"}',
    false, false
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'authenticated', 'authenticated',
    'createmind_rls_b@test.example',
    extensions.crypt('test-password-123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"RLS Test B"}',
    false, false
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Signup bootstrap
-- ---------------------------------------------------------------------------
do $$
declare
  v_count int;
  v_balance int;
  v_tx int;
begin
  select count(*) into v_count from public.profiles
   where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into _results (test_name, status, details)
  values ('signup_creates_profile', case when v_count = 1 then 'PASS' else 'FAIL' end,
          'rows=' || v_count);

  select count(*) into v_count from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into _results (test_name, status, details)
  values ('signup_creates_credit_account', case when v_count = 1 then 'PASS' else 'FAIL' end,
          'rows=' || v_count);

  select balance into v_balance from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select count(*) into v_tx from public.credit_transactions
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and kind = 'signup_grant';
  insert into _results (test_name, status, details)
  values (
    'signup_welcome_grant_recorded',
    case when v_balance > 0 and v_tx = 1 then 'PASS' else 'FAIL' end,
    'balance=' || coalesce(v_balance::text, 'null') || ' tx=' || v_tx
  );

  select count(*) into v_count from public.profiles
   where email = 'createmind_rls_b@test.example';
  insert into _results (test_name, status, details)
  values ('signup_copies_email_to_profile', case when v_count = 1 then 'PASS' else 'FAIL' end,
          'rows=' || v_count);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Cross-user isolation (conversations + messages)
-- ---------------------------------------------------------------------------
insert into public.conversations (id, user_id, title)
values ('cccccccc-cccc-cccc-cccc-cccccccccccc',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Secret A conversation');

insert into public.messages (id, conversation_id, user_id, role, content)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd',
        'cccccccc-cccc-cccc-cccc-cccccccccccc',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'user', 'My private message');

-- 2a. User B must see zero of A's conversations/messages
do $$
declare
  v_conv int;
  v_msg int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    select count(*) into v_conv from public.conversations;
    select count(*) into v_msg from public.messages;
    execute 'reset role';
    execute $q$set local request.jwt.claims = '{}'$q$;
    insert into _results (test_name, status, details)
    values ('user_cannot_see_other_conversations',
            case when v_conv = 0 then 'PASS' else 'FAIL' end, 'conv_rows=' || v_conv);
    insert into _results (test_name, status, details)
    values ('user_cannot_see_other_messages',
            case when v_msg = 0 then 'PASS' else 'FAIL' end, 'msg_rows=' || v_msg);
  exception when others then
    execute 'reset role';
    insert into _results (test_name, status, details)
    values ('user_cannot_see_other_conversations', 'FAIL', SQLERRM);
  end;
end $$;

-- 2b. User A sees exactly their own conversation
do $$
declare
  v_conv int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}'$q$;
  begin
    select count(*) into v_conv from public.conversations
     where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    execute 'reset role';
    execute $q$set local request.jwt.claims = '{}'$q$;
    insert into _results (test_name, status, details)
    values ('owner_sees_own_conversation',
            case when v_conv = 1 then 'PASS' else 'FAIL' end, 'rows=' || v_conv);
  exception when others then
    execute 'reset role';
    insert into _results (test_name, status, details)
    values ('owner_sees_own_conversation', 'FAIL', SQLERRM);
  end;
end $$;

-- 2c. Admin CANNOT read other users' private messages (privacy for everyone)
do $$
declare
  v_msg int;
begin
  -- make B an admin (owner-level grant, as bootstrap would)
  insert into public.user_roles (user_id, role)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
  on conflict do nothing;

  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    select count(*) into v_msg from public.messages;
    execute 'reset role';
    execute $q$set local request.jwt.claims = '{}'$q$;
    insert into _results (test_name, status, details)
    values ('admin_cannot_read_private_messages',
            case when v_msg = 0 then 'PASS' else 'FAIL' end, 'rows=' || v_msg);
  exception when others then
    execute 'reset role';
    insert into _results (test_name, status, details)
    values ('admin_cannot_read_private_messages', 'FAIL', SQLERRM);
  end;
end $$;

-- 2d. Admin CAN see all profiles (user overview)
do $$
declare
  v_profiles int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    select count(*) into v_profiles from public.profiles;
    execute 'reset role';
    execute $q$set local request.jwt.claims = '{}'$q$;
    insert into _results (test_name, status, details)
    values ('admin_sees_all_profiles',
            case when v_profiles >= 2 then 'PASS' else 'FAIL' end, 'rows=' || v_profiles);
  exception when others then
    execute 'reset role';
    insert into _results (test_name, status, details)
    values ('admin_sees_all_profiles', 'FAIL', SQLERRM);
  end;
end $$;

-- 2e. Regular user sees ONLY their own profile
do $$
declare
  v_profiles int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}'$q$;
  begin
    select count(*) into v_profiles from public.profiles;
    execute 'reset role';
    execute $q$set local request.jwt.claims = '{}'$q$;
    insert into _results (test_name, status, details)
    values ('user_sees_only_own_profile',
            case when v_profiles = 1 then 'PASS' else 'FAIL' end, 'rows=' || v_profiles);
  exception when others then
    execute 'reset role';
    insert into _results (test_name, status, details)
    values ('user_sees_only_own_profile', 'FAIL', SQLERRM);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Privilege escalation attempts (as user A)
-- ---------------------------------------------------------------------------
do $$
declare
  v_detail text := '';
  v_status text := 'FAIL';
  v_rc int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}'$q$;

  -- 3a. insert own admin role
  begin
    insert into public.user_roles (user_id, role)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin');
    v_detail := 'insert succeeded';
    v_status := 'FAIL';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_self_assign_admin', v_status, v_detail);

  -- 3b. update own credit balance directly
  v_status := 'FAIL'; v_detail := '';
  begin
    update public.credit_accounts
       set balance = 999999
     where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    get diagnostics v_rc = row_count;
    v_detail := 'rows=' || v_rc;
    if v_rc = 0 then v_status := 'PASS'; else v_status := 'FAIL'; end if;
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_edit_own_balance', v_status, v_detail);

  -- 3c. insert fake credit transaction
  v_status := 'FAIL'; v_detail := '';
  begin
    insert into public.credit_transactions (user_id, amount, balance_after, kind)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100000, 100000, 'admin_adjustment');
    v_status := 'FAIL'; v_detail := 'insert succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_fabricate_credit_transactions', v_status, v_detail);

  -- 3d. change own plan to premium via profiles update
  v_status := 'FAIL'; v_detail := '';
  begin
    update public.profiles set plan_code = 'premium'
     where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_status := 'FAIL'; v_detail := 'update succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_self_upgrade_plan', v_status, v_detail);

  -- 3e. change own email via profiles update
  v_status := 'FAIL'; v_detail := '';
  begin
    update public.profiles set email = 'hijacked@test.example'
     where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_status := 'FAIL'; v_detail := 'update succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_change_profile_email', v_status, v_detail);

  -- 3f. write usage events directly
  v_status := 'FAIL'; v_detail := '';
  begin
    insert into public.usage_events (user_id, action, credits, status)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'chat_completion', 0, 'success');
    v_status := 'FAIL'; v_detail := 'insert succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_insert_usage_events', v_status, v_detail);

  -- 3g. write model catalog directly
  v_status := 'FAIL'; v_detail := '';
  begin
    insert into public.model_catalog (provider, model_key, display_name, modality, enabled)
    values ('evil', 'evil-model', 'Evil Model', 'chat', true);
    v_status := 'FAIL'; v_detail := 'insert succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_insert_models', v_status, v_detail);

  -- 3g1. users may only insert their own completed user messages (never assistant output)
  v_status := 'FAIL'; v_detail := '';
  begin
    insert into public.messages (conversation_id, user_id, role, content)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'assistant', 'forged assistant output');
    v_status := 'FAIL'; v_detail := 'assistant insert succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_forge_assistant_messages', v_status, v_detail);

  -- 3g2. users cannot mutate persisted message role/content/billing metadata
  v_status := 'FAIL'; v_detail := '';
  begin
    update public.messages
       set role = 'assistant', content = 'forged', credits_used = 999
     where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
    get diagnostics v_rc = row_count;
    v_status := case when v_rc = 0 then 'PASS' else 'FAIL' end;
    v_detail := 'rows=' || v_rc;
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('user_cannot_mutate_message_history', v_status, v_detail);

  -- 3h. call admin RPCs as non-admin
  v_status := 'FAIL'; v_detail := '';
  begin
    perform public.admin_assign_role('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin');
    v_status := 'FAIL'; v_detail := 'rpc succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('non_admin_cannot_call_admin_assign_role', v_status, v_detail);

  v_status := 'FAIL'; v_detail := '';
  begin
    perform public.admin_adjust_credits('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100000, 'cheat');
    v_status := 'FAIL'; v_detail := 'rpc succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  insert into _results (test_name, status, details)
  values ('non_admin_cannot_call_admin_adjust_credits', v_status, v_detail);

  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;
end $$;

-- 3i. user A must still have 0 admin roles and unchanged balance
do $$
declare
  v_roles int;
  v_balance int;
  v_expected int;
begin
  select count(*) into v_roles from public.user_roles
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select balance into v_balance from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select balance - (select balance from public.credit_accounts
                     where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
    into v_expected from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into _results (test_name, status, details)
  values ('escalation_attempts_left_no_roles',
          case when v_roles = 0 then 'PASS' else 'FAIL' end, 'roles=' || v_roles);
  insert into _results (test_name, status, details)
  values ('escalation_attempts_left_balance_intact',
          case when v_balance >= 0 and v_balance < 100000 then 'PASS' else 'FAIL' end,
          'balance=' || v_balance::text);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Admin RPCs as an actual admin (user B)
-- ---------------------------------------------------------------------------
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
  v_new_balance int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    select public.admin_adjust_credits(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 50, 'test grant'
    ) into v_new_balance;
    v_status := 'PASS';
    v_detail := 'new_balance=' || v_new_balance::text;
  exception when others then
    v_status := 'FAIL'; v_detail := SQLERRM;
  end;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;

  insert into _results (test_name, status, details)
  values ('admin_adjust_credits_succeeds', v_status, v_detail);

  -- verify ledger row written by the RPC
  declare
    v_tx int;
  begin
    select count(*) into v_tx from public.credit_transactions
     where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
       and kind = 'admin_adjustment' and amount = 50
       and created_by = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    insert into _results (test_name, status, details)
    values ('admin_adjust_writes_ledger', case when v_tx = 1 then 'PASS' else 'FAIL' end,
            'rows=' || v_tx);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Credit accounting (service role — mirrors the edge function path)
-- ---------------------------------------------------------------------------
-- Give user A a known balance of 10 for deterministic assertions.
update public.credit_accounts
   set balance = 10, lifetime_used = 0
 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
delete from public.credit_transactions
 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
delete from public.usage_events
 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- 5a. successful charge
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
  v_balance int;
begin
  execute 'set local role service_role';
  begin
    select public.consume_credits(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 3, 'llama-3.3-70b-versatile',
      'chat_completion', 'message', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '{}'::jsonb
    ) into v_balance;
    v_status := 'PASS'; v_detail := 'balance_after=' || v_balance::text;
  exception when others then
    v_status := 'FAIL'; v_detail := SQLERRM;
  end;
  execute 'reset role';

  insert into _results (test_name, status, details)
  values ('consume_credits_success', v_status, v_detail);
end $$;

do $$
declare
  v_balance int;
  v_tx int;
  v_usage int;
begin
  select balance into v_balance from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select count(*) into v_tx from public.credit_transactions
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and kind = 'usage' and amount = -3;
  select count(*) into v_usage from public.usage_events
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
     and status = 'success' and credits = 3;
  insert into _results (test_name, status, details)
  values ('consume_credits_balance_and_ledger',
          case when v_balance = 7 and v_tx = 1 and v_usage = 1 then 'PASS' else 'FAIL' end,
          'balance=' || v_balance::text || ' tx=' || v_tx || ' usage=' || v_usage);
end $$;

-- 5b. insufficient balance must fail atomically (no partial writes)
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
begin
  execute 'set local role service_role';
  begin
    perform public.consume_credits(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 999, 'llama-3.3-70b-versatile',
      'chat_completion', 'message', null, '{}'::jsonb
    );
    v_status := 'FAIL'; v_detail := 'charge succeeded without balance';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  execute 'reset role';
  insert into _results (test_name, status, details)
  values ('consume_credits_insufficient_rejected', v_status, v_detail);
end $$;

do $$
declare
  v_balance int;
  v_tx int;
begin
  select balance into v_balance from public.credit_accounts
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  select count(*) into v_tx from public.credit_transactions
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and amount <= -100;
  insert into _results (test_name, status, details)
  values ('failed_charge_writes_nothing',
          case when v_balance = 7 and v_tx = 0 then 'PASS' else 'FAIL' end,
          'balance=' || v_balance::text || ' tx=' || v_tx);
end $$;

-- 5c. failed operations are recorded at zero cost
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
begin
  execute 'set local role service_role';
  begin
    perform public.record_usage_failure(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'chat_completion',
      'llama-3.3-70b-versatile', '{"error":"provider_unavailable"}'::jsonb
    );
    v_status := 'PASS';
  exception when others then
    v_status := 'FAIL'; v_detail := SQLERRM;
  end;
  execute 'reset role';

  declare
    v_failed int;
    v_balance int;
  begin
    select count(*) into v_failed from public.usage_events
     where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
       and status = 'failed' and credits = 0;
    select balance into v_balance from public.credit_accounts
     where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    insert into _results (test_name, status, details)
    values ('failed_operation_recorded_zero_cost',
            case when v_status = 'PASS' and v_failed = 1 and v_balance = 7
                 then 'PASS' else 'FAIL' end,
            v_detail || ' failed_events=' || v_failed || ' balance=' || v_balance::text);
  end;
end $$;

-- 5d. consume_credits is NOT callable by authenticated users
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}'$q$;
  begin
    perform public.consume_credits(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1, 'x', 'chat_completion'
    );
    v_status := 'FAIL'; v_detail := 'rpc succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;
  insert into _results (test_name, status, details)
  values ('consume_credits_denied_to_users', v_status, v_detail);
end $$;

-- ---------------------------------------------------------------------------
-- 6. Model catalog visibility
-- ---------------------------------------------------------------------------
update public.model_catalog set enabled = true
 where model_key = 'llama-3.3-70b-versatile';

do $$
declare
  v_user_models int;
  v_admin_models int;
  v_total int;
  v_enabled int;
begin
  select count(*) into v_total from public.model_catalog;
  select count(*) into v_enabled from public.model_catalog where enabled = true;

  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}'$q$;
  select count(*) into v_user_models from public.model_catalog;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;

  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  select count(*) into v_admin_models from public.model_catalog;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;

  insert into _results (test_name, status, details)
  values ('user_sees_only_enabled_models',
          case when v_user_models = v_enabled then 'PASS' else 'FAIL' end,
          'user=' || v_user_models || ' enabled=' || v_enabled || ' (must expose enabled models only)');
  insert into _results (test_name, status, details)
  values ('admin_sees_all_models',
          case when v_admin_models = v_total and v_total > 1 then 'PASS' else 'FAIL' end,
          'admin=' || v_admin_models || ' total=' || v_total);
end $$;

-- admin can toggle a model
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
  v_rc int;
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    update public.model_catalog set enabled = false
     where model_key = 'llama-3.3-70b-versatile';
    get diagnostics v_rc = row_count;
    v_detail := 'rows=' || v_rc;
    if v_rc = 1 then v_status := 'PASS'; end if;
  exception when others then
    v_status := 'FAIL'; v_detail := SQLERRM;
  end;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;
  insert into _results (test_name, status, details)
  values ('admin_can_toggle_models', v_status, v_detail);
end $$;

-- ---------------------------------------------------------------------------
-- 7. Message ↔ conversation ownership trigger
-- ---------------------------------------------------------------------------
do $$
declare
  v_status text := 'FAIL';
  v_detail text := '';
begin
  execute 'set local role authenticated';
  execute $q$set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}'$q$;
  begin
    -- B tries to attach a message to A's conversation (own user_id passes RLS,
    -- but the ownership trigger must reject it).
    insert into public.messages (conversation_id, user_id, role, content)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc',
            'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'user', 'injected message');
    v_status := 'FAIL'; v_detail := 'insert succeeded';
  exception when others then
    v_status := 'PASS'; v_detail := SQLERRM;
  end;
  execute 'reset role';
  execute $q$set local request.jwt.claims = '{}'$q$;
  insert into _results (test_name, status, details)
  values ('cross_conversation_message_injection_blocked', v_status, v_detail);
end $$;

-- ---------------------------------------------------------------------------
-- 8. Anon access
-- ---------------------------------------------------------------------------
do $$
declare
  v_conv int;
  v_plans int;
  v_bal int;
begin
  execute 'set local role anon';

  select count(*) into v_conv from public.conversations;
  select count(*) into v_plans from public.plans;
  begin
    select count(*) into v_bal from public.credit_accounts;
  exception when others then
    v_bal := -1;
  end;

  execute 'reset role';

  insert into _results (test_name, status, details)
  values ('anon_sees_no_conversations', case when v_conv = 0 then 'PASS' else 'FAIL' end,
          'rows=' || v_conv);
  insert into _results (test_name, status, details)
  values ('anon_sees_public_plans', case when v_plans >= 2 then 'PASS' else 'FAIL' end,
          'rows=' || v_plans);
  insert into _results (test_name, status, details)
  values ('anon_sees_no_credit_accounts', case when v_bal = 0 or v_bal = -1 then 'PASS' else 'FAIL' end,
          'rows=' || v_bal);
end $$;

-- ---------------------------------------------------------------------------
-- 9. Schema / RLS verification catalog (informational PASS/FAIL)
-- ---------------------------------------------------------------------------
do $$
declare
  v_missing int;
  v_no_policies int;
begin
  -- every application table must have RLS enabled
  select count(*) into v_missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and c.relname in (
      'profiles','user_roles','model_catalog','conversations','messages',
      'credit_accounts','credit_transactions','usage_events','plans',
      'creations','app_config'
    )
    and c.relrowsecurity = false;

  insert into _results (test_name, status, details)
  values ('all_tables_have_rls_enabled',
          case when v_missing = 0 then 'PASS' else 'FAIL' end,
          'missing=' || v_missing);

  -- user_roles / ledger tables must have NO client write policies
  select count(*) into v_no_policies
  from pg_policies
  where schemaname = 'public'
    and tablename in ('user_roles','credit_accounts','credit_transactions','usage_events','app_config')
    and cmd in ('INSERT','UPDATE','DELETE');

  insert into _results (test_name, status, details)
  values ('privileged_tables_have_no_client_write_policies',
          case when v_no_policies = 0 then 'PASS' else 'FAIL' end,
          'write_policies=' || v_no_policies);
end $$;

-- ---------------------------------------------------------------------------
-- Summary
-- ---------------------------------------------------------------------------
select test_name, status, details
from _results
order by id;

select
  count(*) filter (where status = 'PASS') as passed,
  count(*) filter (where status = 'FAIL') as failed,
  count(*) as total
from _results;

-- Verification queries for the audit report
select tablename, rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
order by tablename;

select schemaname, tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- ---------------------------------------------------------------------------
-- Cleanup: remove test fixtures (cascades to profiles, roles, credits, ...)
-- ---------------------------------------------------------------------------
delete from auth.users
where email in ('createmind_rls_a@test.example', 'createmind_rls_b@test.example');

delete from public.model_catalog where model_key = 'evil-model';

-- ---------------------------------------------------------------------------
-- Hard gate: when executed as a migration, fail the whole run if ANY test
-- failed (the migration runner then rolls everything back).
-- ---------------------------------------------------------------------------
do $$
declare
  v_failed int;
  v_details text;
begin
  select count(*) into v_failed from _results where status = 'FAIL';
  if v_failed > 0 then
    select string_agg(test_name || ' [' || details || ']', '; ')
      into v_details
      from _results
     where status = 'FAIL';
    raise exception 'RLS TEST SUITE FAILED: % test(s) — %', v_failed, v_details;
  end if;
end $$;
