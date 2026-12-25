-- Prevent clients from forging assistant output or editing persisted chat history.
-- Assistant messages are inserted only by the ai-chat service-role Edge Function.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'user'::public.msg_role
    and status = 'complete'::public.msg_status
    and credits_used = 0
  );

-- Chat history is immutable to clients; server-side service_role writes assistant replies.
drop policy if exists messages_update on public.messages;
