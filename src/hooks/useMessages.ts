import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import type { Message } from '../lib/types';

const PAGE_SIZE = 30;

/** Messages of one conversation, newest page first with "load earlier". */
export function useMessages(conversationId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const load = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      setHasMore(false);
      return;
    }
    setLoading(true);
    const requestStartedAt = Date.now();
    const { data } = await getSupabase()
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    const rows = ((data as Message[]) ?? []).slice().reverse();
    // A new conversation can receive its first assistant reply while this
    // initial history request is still in flight. Preserve same-conversation
    // messages added after the request began instead of overwriting them with
    // the older response snapshot.
    setMessages((current) => {
      const addedDuringRequest = current.filter(
        (message) =>
          message.conversation_id === conversationId &&
          Date.parse(message.created_at) >= requestStartedAt,
      );
      const merged = new Map(rows.map((message) => [message.id, message]));
      for (const message of addedDuringRequest) merged.set(message.id, message);
      return Array.from(merged.values()).sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
    });
    setHasMore((data?.length ?? 0) === PAGE_SIZE);
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadEarlier = useCallback(async () => {
    if (!conversationId || messages.length === 0) return;
    const oldest = messages[0];
    const { data } = await getSupabase()
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .lt('created_at', oldest.created_at)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (data && data.length > 0) {
      setMessages((prev) => [...(data as Message[]).slice().reverse(), ...prev]);
      setHasMore(data.length === PAGE_SIZE);
    } else {
      setHasMore(false);
    }
  }, [conversationId, messages]);

  /** Append a locally-created message (optimistic UI). */
  const append = useCallback((message: Message) => {
    setMessages((prev) => [...prev, message]);
  }, []);

  /** Replace/patch a message by id (used while streaming). */
  const patch = useCallback((id: string, patch: Partial<Message>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  /** Insert a message that the server created (assistant reply). */
  const upsertServer = useCallback((message: Message) => {
    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) {
        return prev.map((m) => (m.id === message.id ? message : m));
      }
      return [...prev, message];
    });
  }, []);

  const removeById = useCallback((id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  return { messages, loading, hasMore, load, loadEarlier, append, patch, upsertServer, removeById, setMessages };
}
