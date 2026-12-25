import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  MessageSquare,
  Trash2,
  Pencil,
  Send,
  RefreshCw,
  Sparkles,
  AlertTriangle,
  ChevronDown,
  Zap,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../hooks/useAuth';
import { useConversations } from '../hooks/useConversations';
import { useMessages } from '../hooks/useMessages';
import { useModels } from '../hooks/useModels';
import { getSupabase } from '../lib/supabase';
import { ChatApiError, saveLocalChatCompletion, streamChatCompletion } from '../lib/chat/api';
import { streamLocalCompletion } from '../lib/chat/localEngine';
import { cn, truncate } from '../lib/utils';
import { formatCredits } from '../lib/credits';
import type { ChatStreamEvent, Message } from '../lib/types';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Field';
import { Badge, Spinner } from '../components/ui/Primitives';
import { LogoMark } from '../components/Logo';
import { useToast } from '../components/ui/Toast';

const SUGGESTIONS = [
  'Explain how solar panels work in simple terms',
  'Write a short poem about the sea at night',
  'Give me 5 startup ideas for Dhaka',
  'Debug: why is my React useEffect running twice?',
];

interface SendFailure {
  code: string;
  message: string;
}

export default function Chat() {
  const { t } = useI18n();
  const { user, profile, refresh: refreshAuth } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeId = searchParams.get('c');
  const setActiveId = useCallback(
    (id: string | null) => {
      setSearchParams(id ? { c: id } : {}, { replace: true });
    },
    [setSearchParams],
  );

  const conversations = useConversations(activeId);
  const { models, loading: modelsLoading, isConfigured } = useModels('chat');
  const { messages, loading: msgsLoading, hasMore, load, loadEarlier, append, upsertServer, removeById, setMessages } =
    useMessages(activeId);

  const [modelKey, setModelKey] = useState<string>('');
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [localProgress, setLocalProgress] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const [failure, setFailure] = useState<SendFailure | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const streamStartedRef = useRef(false);

  const activeConv = useMemo(
    () => conversations.items.find((c) => c.id === activeId) ?? null,
    [conversations.items, activeId],
  );
  const selectedModel = useMemo(
    () => models.find((m) => m.model_key === modelKey) ?? null,
    [models, modelKey],
  );

  // Default model: first configured model, else first enabled model.
  useEffect(() => {
    if (modelKey || models.length === 0) return;
    const preferred = models.find((m) => isConfigured(m)) ?? models[0];
    if (preferred) setModelKey(preferred.model_key);
  }, [models, modelKey, isConfigured]);

  // Persist conversation's model preference when it differs.
  useEffect(() => {
    if (activeConv?.model_key && !modelKey) setModelKey(activeConv.model_key);
  }, [activeConv, modelKey]);

  // Load credit balance.
  const reloadBalance = useCallback(async () => {
    if (!user) return;
    const { data } = await getSupabase()
      .from('credit_accounts')
      .select('balance')
      .eq('user_id', user.id)
      .maybeSingle();
    if (data) setBalance(data.balance as number);
  }, [user]);

  useEffect(() => {
    void reloadBalance();
  }, [reloadBalance]);

  // Auto-scroll on new content.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, liveText, activeId]);

  const modelNotConfigured = !!selectedModel && !isConfigured(selectedModel);
  const premiumLocked = !!selectedModel?.requires_premium && profile?.plan_code !== 'premium';

  const canSend =
    !!user &&
    !streaming &&
    draft.trim().length > 0 &&
    !!selectedModel &&
    !modelNotConfigured &&
    !premiumLocked &&
    (balance === null || balance >= selectedModel.credit_cost);

  /* ------------------------------ sending ------------------------------- */

  const runCompletion = useCallback(
    async (conversationId: string, contextMessages: Message[] = messages) => {
      if (!selectedModel) return;
      setStreaming(true);
      setFailure(null);
      setLiveText('');
      setLocalProgress('');
      streamStartedRef.current = false;

      let sawDone = false;
      try {
        if (selectedModel.provider === 'webllm') {
          const history = contextMessages.slice(-24).map((message) => ({
            role: message.role as 'user' | 'assistant',
            content: message.content,
          }));
          const answer = await streamLocalCompletion(
            [
              {
                role: 'system',
                content: 'You are CreateMind, a helpful, accurate, friendly AI assistant. Reply in the language used by the user.',
              },
              ...history,
            ],
            (token) => setLiveText((prev) => prev + token),
            (progress) => setLocalProgress(progress),
          );
          const saved = await saveLocalChatCompletion(conversationId, selectedModel.model_key, answer);
          upsertServer(saved.message);
          setBalance(saved.balance);
          sawDone = true;
        } else {
          await streamChatCompletion(conversationId, (ev: ChatStreamEvent) => {
            if (ev.type === 'start') {
              streamStartedRef.current = true;
            } else if (ev.type === 'delta') {
              setLiveText((prev) => prev + ev.text);
            } else if (ev.type === 'done') {
              sawDone = true;
              upsertServer(ev.message);
              setBalance(ev.balance);
            } else if (ev.type === 'error') {
              setFailure({ code: ev.code, message: ev.message });
            }
          });
          if (!sawDone && streamStartedRef.current) {
            setFailure({
              code: 'stream_interrupted',
              message: t('chat.streamInterrupted'),
            });
            await load();
          }
        }
      } catch (e) {
        if (e instanceof ChatApiError) setFailure({ code: e.code, message: e.message });
        else setFailure({ code: 'local_or_unknown_error', message: e instanceof Error ? e.message : t('chat.error.send') });
        await load();
      } finally {
        setStreaming(false);
        setLiveText('');
        setLocalProgress('');
        conversations.touch(conversationId);
        void refreshAuth();
      }
    },
    [selectedModel, messages, upsertServer, load, t, conversations, refreshAuth],
  );

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || streaming || !selectedModel || !user) return;
    setFailure(null);

    // 1) Create the conversation on first send (navigation happens AFTER the
    //    message is stored, so the initial message load sees it — this avoids
    //    a race where a slow load could overwrite the optimistic append).
    let conversationId = activeId;
    const isNewConversation = !conversationId;
    if (!conversationId) {
      const conv = await conversations.create(text);
      if (!conv) {
        setFailure({ code: 'conversation_failed', message: t('chat.error.send') });
        return;
      }
      conversationId = conv.id;
    }

    // 2) Persist the user message (RLS enforces ownership).
    const { data, error } = await getSupabase()
      .from('messages')
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: 'user',
        content: text,
        model_key: selectedModel.model_key,
      })
      .select()
      .single();

    if (error || !data) {
      setFailure({ code: 'message_failed', message: error?.message ?? t('chat.error.send') });
      return;
    }
    if (isNewConversation) {
      setActiveId(conversationId);
    } else {
      append(data as Message);
    }
    setDraft('');
    conversations.touch(conversationId);

    // 3) Run the selected model. Browser-local WebLLM runs on this device
    //    and saves its answer through the authenticated Edge Function at zero credits.
    const generationContext = isNewConversation ? [data as Message] : [...messages, data as Message];
    await runCompletion(conversationId, generationContext);
  }, [draft, streaming, selectedModel, user, activeId, conversations, setActiveId, t, append, runCompletion]);

  /** Retry after a failed/interrupted attempt. */
  const retry = useCallback(async () => {
    if (!activeId || streaming) return;
    const last = messages[messages.length - 1];
    if (last && last.role === 'assistant' && last.status !== 'complete') {
      await getSupabase().from('messages').delete().eq('id', last.id);
      removeById(last.id);
    }
    setFailure(null);
    const context = last?.role === 'assistant' ? messages.filter((m) => m.id !== last.id) : messages;
    await runCompletion(activeId, context);
  }, [activeId, streaming, messages, removeById, runCompletion]);

  /** Regenerate the last complete assistant reply. */
  const regenerate = useCallback(async () => {
    if (!activeId || streaming) return;
    const last = messages[messages.length - 1];
    if (last && last.role === 'assistant') {
      await getSupabase().from('messages').delete().eq('id', last.id);
      removeById(last.id);
    }
    setFailure(null);
    const context = last?.role === 'assistant' ? messages.filter((m) => m.id !== last.id) : messages;
    await runCompletion(activeId, context);
  }, [activeId, streaming, messages, removeById, runCompletion]);

  /* --------------------------- rename / delete -------------------------- */

  const confirmRename = async () => {
    if (!renameTarget) return;
    const ok = await conversations.rename(renameTarget.id, renameValue);
    if (ok) toast(t('common.success'), 'success');
    else toast(t('common.error'), 'error');
    setRenameTarget(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const removed = await conversations.remove(deleteTarget.id);
    setDeleteTarget(null);
    if (removed) {
      setActiveId(null);
      setMessages([]);
      toast(t('common.delete'), 'info');
    } else {
      toast(t('common.error'), 'error');
    }
  };

  const lastMessage = messages[messages.length - 1];
  const showRegenerate =
    !streaming &&
    !!activeId &&
    !!lastMessage &&
    lastMessage.role === 'assistant' &&
    lastMessage.status === 'complete' &&
    messages.some((m) => m.role === 'user');

  /* -------------------------------- render ------------------------------ */

  return (
    <div className="flex gap-4 animate-fade-up">
      {/* ---------------------- Conversation sidebar ---------------------- */}
      <aside className="hidden w-64 shrink-0 flex-col md:flex">
        <Button
          onClick={() => {
            setActiveId(null);
            setMessages([]);
            setFailure(null);
            setDraft('');
          }}
          className="w-full"
          disabled={streaming}
        >
          <Plus size={16} aria-hidden />
          {t('chat.new')}
        </Button>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto pr-1 scrollbar-thin">
          <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
            {t('chat.conversations')}
          </p>
          {conversations.loading && <Spinner className="m-3" />}
          {!conversations.loading && conversations.items.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted">{t('chat.noConversations')}</p>
          )}
          {conversations.items.map((c) => (
            <div
              key={c.id}
              className={cn(
                'group flex items-center gap-1 rounded-xl px-2 py-2 text-sm transition',
                c.id === activeId ? 'bg-elevated text-ink' : 'text-muted hover:bg-elevated/60 hover:text-ink',
              )}
            >
              <button
                type="button"
                onClick={() => setActiveId(c.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-current={c.id === activeId ? 'page' : undefined}
              >
                <MessageSquare size={15} className="shrink-0" aria-hidden />
                <span className="truncate">{truncate(c.title, 26)}</span>
              </button>
              <button
                type="button"
                aria-label={t('common.rename')}
                onClick={() => {
                  setRenameTarget({ id: c.id, title: c.title });
                  setRenameValue(c.title);
                }}
                className="hidden rounded p-1 hover:bg-surface-2 group-hover:block"
              >
                <Pencil size={13} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={t('common.delete')}
                onClick={() => setDeleteTarget({ id: c.id, title: c.title })}
                className="hidden rounded p-1 text-danger hover:bg-danger/10 group-hover:block"
              >
                <Trash2 size={13} aria-hidden />
              </button>
            </div>
          ))}
          {conversations.hasMore && (
            <button
              type="button"
              onClick={() => void conversations.loadMore()}
              className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-gold-400 hover:bg-elevated"
            >
              + {t('chat.loadMore')}
            </button>
          )}
        </div>
      </aside>

      {/* ---------------------------- Chat panel --------------------------- */}
      <section className="flex min-h-[calc(100dvh-8.5rem)] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
        {/* Header: conversation switcher (mobile), model selector + balance */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5 sm:px-4">
          {/* Mobile conversation switcher */}
          <div className="w-full md:hidden">
            <label htmlFor="mobile-conv" className="sr-only">
              {t('chat.conversations')}
            </label>
            <select
              id="mobile-conv"
              value={activeId ?? ''}
              onChange={(e) => setActiveId(e.target.value || null)}
              className="h-9 w-full appearance-none rounded-lg border border-border bg-elevated px-3 text-sm font-medium text-ink"
            >
              <option value="">{t('chat.new')}</option>
              {conversations.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {truncate(c.title, 40)}
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <label htmlFor="model-select" className="sr-only">
              {t('chat.selectModel')}
            </label>
            <select
              id="model-select"
              value={modelKey}
              onChange={(e) => setModelKey(e.target.value)}
              disabled={modelsLoading || models.length === 0 || streaming}
              className="h-9 max-w-56 appearance-none truncate rounded-lg border border-border bg-elevated py-1 pl-3 pr-8 text-sm font-medium text-ink disabled:opacity-60"
            >
              {models.length === 0 && <option value="">{t('chat.noModels')}</option>}
              {models.map((m) => (
                <option key={m.model_key} value={m.model_key}>
                  {m.display_name} · {m.credit_cost}⚡
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              aria-hidden
              className="pointer-events-none absolute right-2.5 top-3 text-muted"
            />
          </div>

          {selectedModel && (
            <Badge tone={modelNotConfigured ? 'danger' : premiumLocked ? 'warning' : 'success'}>
              {modelNotConfigured
                ? t('common.notConfigured')
                : premiumLocked
                  ? t('common.premium')
                  : t('common.ready')}
            </Badge>
          )}

          <div className="ml-auto flex items-center gap-2 text-sm">
            <Zap size={15} className="text-gold-400" aria-hidden />
            <span className="font-semibold text-ink">
              {balance === null ? '—' : formatCredits(balance)}
            </span>
            <span className="hidden text-muted sm:inline">{t('common.credits')}</span>
            <Link
              to="/plans"
              className="ml-1 hidden rounded-lg border border-gold-500/40 px-2.5 py-1 text-xs font-bold text-gold-400 hover:bg-gold-500/10 sm:inline"
            >
              {t('nav.plans')}
            </Link>
          </div>
        </div>

        {/* Model / provider notices */}
        {models.length === 0 && !modelsLoading && (
          <div className="border-b border-border bg-warning/10 px-4 py-2.5 text-sm text-ink">
            <strong className="font-semibold">{t('chat.noModels')}</strong>{' '}
            <span className="text-muted">{t('chat.noModels.hint')}</span>
          </div>
        )}
        {modelNotConfigured && (
          <div className="border-b border-border bg-danger/10 px-4 py-2.5 text-sm text-ink">
            <AlertTriangle size={14} className="mr-1.5 inline text-danger" aria-hidden />
            {t('chat.error.provider')}{' '}
            <span className="text-muted">
              Set the provider API key as a Supabase secret (see README → AI provider setup).
            </span>
          </div>
        )}
        {premiumLocked && (
          <div className="border-b border-border bg-gold-500/10 px-4 py-2.5 text-sm text-ink">
            <Sparkles size={14} className="mr-1.5 inline text-gold-400" aria-hidden />
            {t('chat.error.balance')}{' '}
            <Link to="/plans" className="font-semibold text-gold-400 underline">
              {t('plans.choosePremium')}
            </Link>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin sm:px-5">
          {activeId && msgsLoading && (
            <div className="space-y-3">
              <div className="skeleton h-16 w-2/3 rounded-2xl" />
              <div className="ml-auto skeleton h-12 w-1/2 rounded-2xl" />
              <div className="skeleton h-24 w-3/4 rounded-2xl" />
            </div>
          )}

          {!activeId && !msgsLoading && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <LogoMark size={44} />
              <h2 className="mt-4 font-display text-xl font-bold text-ink">{t('chat.empty.title')}</h2>
              <p className="mt-1.5 max-w-md text-sm text-muted">{t('chat.empty.desc')}</p>
              <div className="mt-5 grid w-full max-w-lg gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDraft(s)}
                    className="rounded-xl border border-border bg-elevated px-3.5 py-2.5 text-left text-xs text-muted transition hover:border-gold-500/40 hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeId && hasMore && (
            <div className="mb-3 text-center">
              <button
                type="button"
                onClick={() => void loadEarlier()}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gold-400 hover:bg-elevated"
              >
                {t('chat.loadMore')}
              </button>
            </div>
          )}

          <div className="space-y-4">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} isSelf={m.role === 'user'} />
            ))}

            {streaming && (
              <div className="flex items-start gap-3 animate-fade-up">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-700">
                  <LogoMark size={18} />
                </span>
                <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-border bg-elevated px-4 py-3 text-sm text-ink">
                  {localProgress && <p className="mb-2 text-xs text-muted">{localProgress}</p>}
                  {liveText ? (
                    <span className="whitespace-pre-wrap break-words">{liveText}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      {t('chat.generating')}
                      <span className="typing-dot inline-block size-1.5 rounded-full bg-gold-400" />
                      <span className="typing-dot inline-block size-1.5 rounded-full bg-gold-400" />
                      <span className="typing-dot inline-block size-1.5 rounded-full bg-gold-400" />
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {failure && (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm"
            >
              <AlertTriangle size={16} className="text-danger" aria-hidden />
              <span className="flex-1 text-ink">{failure.message}</span>
              <Button size="sm" variant="danger" onClick={() => void retry()}>
                <RefreshCw size={13} aria-hidden />
                {t('chat.retry')}
              </Button>
            </div>
          )}

          {showRegenerate && (
            <div className="mt-4 text-center">
              <Button size="sm" variant="ghost" onClick={() => void regenerate()}>
                <RefreshCw size={13} aria-hidden />
                {t('chat.regen')}
              </Button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="border-t border-border p-3 sm:p-4"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-elevated p-2 focus-within:border-gold-500/50">
            <label htmlFor="chat-input" className="sr-only">
              {t('chat.input.placeholder')}
            </label>
            <textarea
              id="chat-input"
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={t('chat.input.placeholder')}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-ink placeholder:text-faint focus:outline-none"
            />
            <Button
              type="submit"
              size="md"
              disabled={!canSend}
              loading={streaming}
              aria-label={t('common.send')}
              className="size-10 shrink-0 rounded-xl px-0"
            >
              {!streaming && <Send size={17} aria-hidden />}
            </Button>
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-faint">
            {selectedModel
              ? t('chat.chargeInfo', { n: selectedModel.credit_cost })
              : t('chat.selectModel')}
            {balance !== null && <> · {t('chat.balance', { n: formatCredits(balance) })}</>}
          </p>
        </form>
      </section>

      {/* Rename dialog */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title={t('chat.renameTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void confirmRename()}>{t('common.save')}</Button>
          </>
        }
      >
        <Input
          label={t('common.rename')}
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          maxLength={120}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void confirmRename();
          }}
        />
      </Modal>

      {/* Delete dialog */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={t('common.delete')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {t('chat.deleteConfirm')} — <span className="text-ink">{deleteTarget?.title}</span>
        </p>
      </Modal>

    </div>
  );
}

/* ------------------------------ Message bubble ----------------------------- */

function MessageBubble({ message, isSelf }: { message: Message; isSelf: boolean }) {
  const { t } = useI18n();

  if (isSelf) {
    return (
      <div className="flex justify-end animate-fade-up">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-gold-gradient px-4 py-2.5 text-sm font-medium text-navy-950 sm:max-w-[70%]">
          <span className="whitespace-pre-wrap break-words">{message.content}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 animate-fade-up">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-700">
        <LogoMark size={18} />
      </span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-border bg-elevated px-4 py-2.5 text-sm text-ink sm:max-w-[75%]">
        <span className="whitespace-pre-wrap break-words">
          {message.content}
          {message.status !== 'complete' && (
            <span className="mt-2 block text-xs text-danger">
              {t('chat.streamInterrupted')}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
