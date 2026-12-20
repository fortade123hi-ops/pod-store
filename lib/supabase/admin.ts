import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createFetchWithTimeout } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client. Bypasses Row Level Security — never import
 * this in Client Components.
 *
 * Only use it after verifying the caller's session and `is_admin()` (or from
 * trusted server-only jobs such as payment webhooks).
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase admin client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.",
    );
  }

  return createSupabaseClient<Database>(url, serviceRoleKey, {
    // Admin client also handles image uploads/signed URLs, so allow a bit
    // more time than public reads while still bounding stalled requests.
    global: { fetch: createFetchWithTimeout(30_000) },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
