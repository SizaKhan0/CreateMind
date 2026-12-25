import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

/**
 * Lazily create the shared Supabase browser client.
 * The anon key is a publishable key — all data access is protected by RLS.
 */
export function getSupabase(): SupabaseClient {
  if (!client) {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(
        'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
      );
    }
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
  }
  return client;
}

export function getSupabaseUrl(): string {
  if (!supabaseUrl) throw new Error('Missing VITE_SUPABASE_URL');
  return supabaseUrl;
}

/** True when both public Supabase env vars are present. */
export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

/** Base URL of the Supabase Edge Functions gateway. */
export function getFunctionsUrl(): string {
  return `${getSupabaseUrl().replace(/\/$/, '')}/functions/v1`;
}
