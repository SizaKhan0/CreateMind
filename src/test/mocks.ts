/**
 * Test doubles for the Supabase browser client. Tests import this module and
 * mock `src/lib/supabase` so no network traffic ever leaves the test runner.
 */
import { vi } from 'vitest';

type Row = Record<string, unknown>;

/** Chainable query builder that resolves with a canned result. */
function builder(result: { data?: unknown; error?: unknown }) {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  for (const method of [
    'select',
    'insert',
    'update',
    'delete',
    'upsert',
    'eq',
    'neq',
    'gt',
    'lt',
    'gte',
    'lte',
    'in',
    'ilike',
    'is',
    'order',
    'limit',
    'range',
    'single',
    'maybeSingle',
    'count',
    'abortSignal',
  ]) {
    b[method] = vi.fn(chain);
  }
  b.then = (
    onFulfilled: (value: unknown) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected);
  return b;
}

export interface MockSupabaseOptions {
  /** Rows returned by the next select-ish call. */
  selectResult?: { data?: unknown; error?: { message: string } | null };
  insertResult?: { data?: unknown; error?: { message: string } | null };
  session?: { access_token: string; user: { id: string; email?: string } } | null;
}

export function createMockSupabase(options: MockSupabaseOptions = {}) {
  const selectResult = options.selectResult ?? { data: [], error: null };
  const insertResult = options.insertResult ?? { data: null, error: null };

  const insert = vi.fn(() => builder(insertResult));

  return {
    from: vi.fn((table: string) => {
      const b = builder(selectResult);
      (b.insert as ReturnType<typeof vi.fn>) = insert;
      void table;
      return b;
    }),
    rpc: vi.fn(() => builder({ data: null, error: null })),
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: options.session ?? null },
        error: null,
      })),
      getUser: vi.fn(async () => ({
        data: { user: options.session?.user ?? null },
        error: null,
      })),
      signInWithPassword: vi.fn(async () => ({ data: { session: options.session }, error: null })),
      signUp: vi.fn(async () => ({ data: { session: options.session, user: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      resetPasswordForEmail: vi.fn(async () => ({ error: null })),
      resend: vi.fn(async () => ({ error: null })),
      updateUser: vi.fn(async () => ({ error: null })),
      exchangeCodeForSession: vi.fn(async () => ({ error: null })),
    },
  };
}

/** Convenience for asserting user_id filters etc. */
export function row(partial: Row): Row {
  return partial;
}
