// ============================================================================
// Type-check shims for Supabase Edge (Deno) sources.
//
// The deployed runtime is Deno, but this repo type-checks `functions/` with
// the same TypeScript as the app (see functions/tsconfig.json, wired into
// `npm run typecheck` and CI). Deno globals and Deno-style `npm:` specifiers
// are declared here so real type errors in function code surface BEFORE
// deployment. Nothing in this file ships to the edge runtime.
// ============================================================================

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

declare module 'npm:@supabase/supabase-js@2' {
  export { createClient } from '@supabase/supabase-js';
  export type { SupabaseClient } from '@supabase/supabase-js';
}
