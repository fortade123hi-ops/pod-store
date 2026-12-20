import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createFetchWithTimeout } from "@/lib/supabase/fetch";
import type { Database } from "@/types/database";

/**
 * Refreshes the Supabase auth session on every matched request and writes
 * updated cookies to both the request and the response.
 *
 * Runs from the root `proxy.ts` (Next.js 16's replacement for middleware).
 * If Supabase env vars are missing (e.g. first local run before setup), the
 * request passes through untouched so the marketing pages still render.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return supabaseResponse;

  const supabase = createServerClient<Database>(url, anonKey, {
    global: { fetch: createFetchWithTimeout(8_000) },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers ?? {})) {
          supabaseResponse.headers.set(key, value);
        }
      },
    },
  });

  // Do not run code between createServerClient and getUser(): a token refresh
  // here must be committed to the response before it is returned.
  await supabase.auth.getUser();

  return supabaseResponse;
}
