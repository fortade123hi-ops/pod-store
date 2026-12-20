import "server-only";

import {
  createClient as createSupabaseClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createFetchWithTimeout } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Anonymous, cookie-less Supabase client for public catalog reads.
 *
 * Unlike `lib/supabase/server.ts`, this client never touches cookies, so it can
 * be used inside `"use cache"` functions and statically prerendered pages.
 * RLS still applies (anon role): only active rows are visible.
 *
 * Returns `null` when the Supabase env vars are missing so callers can degrade
 * gracefully before the project is configured.
 */
export function createPublicClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return createSupabaseClient<Database>(url, anonKey, {
    global: { fetch: createFetchWithTimeout(10_000) },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
