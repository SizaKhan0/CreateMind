import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import type { Conversation } from '../lib/types';
import { titleFromMessage } from '../lib/utils';

const PAGE_SIZE = 20;

/**
 * Conversation list with cursor-style pagination (oldest loaded on demand),
 * create / rename / delete — all enforced by RLS to the signed-in owner.
 */
export function useConversations(activeId: string | null) {
  const [items, setItems] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await getSupabase()
      .from('conversations')
      .select('*')
      .eq('archived', false)
      .order('updated_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (err) setError(err.message);
    else {
      setItems((data as Conversation[]) ?? []);
      setHasMore((data?.length ?? 0) === PAGE_SIZE);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = useCallback(async () => {
    const oldest = items[items.length - 1];
    if (!oldest) return;
    const { data } = await getSupabase()
      .from('conversations')
      .select('*')
      .eq('archived', false)
      .lt('updated_at', oldest.updated_at)
      .order('updated_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (data && data.length > 0) {
      setItems((prev) => [...prev, ...(data as Conversation[])]);
      setHasMore(data.length === PAGE_SIZE);
    } else {
      setHasMore(false);
    }
  }, [items]);

  const create = useCallback(async (firstMessage?: string): Promise<Conversation | null> => {
    const supabase = getSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data, error: err } = await supabase
      .from('conversations')
      .insert({ user_id: user.id, title: firstMessage ? titleFromMessage(firstMessage) : 'New conversation' })
      .select()
      .single();
    if (err || !data) return null;
    const conv = data as Conversation;
    setItems((prev) => [conv, ...prev]);
    return conv;
  }, []);

  const rename = useCallback(async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return false;
    const { error: err } = await getSupabase()
      .from('conversations')
      .update({ title: trimmed.slice(0, 120), updated_at: new Date().toISOString() })
      .eq('id', id);
    if (!err) setItems((prev) => prev.map((c) => (c.id === id ? { ...c, title: trimmed } : c)));
    return !err;
  }, []);

  const remove = useCallback(
    async (id: string) => {
      const { error: err } = await getSupabase().from('conversations').delete().eq('id', id);
      if (!err) {
        setItems((prev) => prev.filter((c) => c.id !== id));
        if (activeId === id) return true; // caller should navigate away
      }
      return false;
    },
    [activeId],
  );

  /** Bump a conversation to the top after new activity. */
  const touch = useCallback((id: string) => {
    setItems((prev) => {
      const found = prev.find((c) => c.id === id);
      if (!found) return prev;
      const updated: Conversation = { ...found, updated_at: new Date().toISOString() };
      return [updated, ...prev.filter((c) => c.id !== id)];
    });
  }, []);

  return { items, loading, hasMore, error, load, loadMore, create, rename, remove, touch };
}
