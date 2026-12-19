import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminUser = {
  id: string;
  email: string;
  name: string;
};

export const ADMIN_SESSION_EXPIRED_MESSAGE =
  "انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.";

/**
 * Resolve the current Supabase Auth user and verify `public.is_admin()` in
 * the database. Returns `null` when there is no valid session, the database
 * check fails, Supabase is not configured/reachable, or the user is not an
 * admin. Never trust the client — call this in every protected page and in
 * every Server Action before using `createAdminClient()`.
 */
export async function getAdminUser(): Promise<AdminUser | null> {
  try {
    // Exclude the Supabase auth read from prerendering: supabase-js calls
    // `Date.now()` internally, which Next flags as an unstable value in the
    // static shell even after `cookies()` under Partial Prefetching. `io()`
    // suspends during prerender (the parent `<Suspense>` fallback ships) and
    // resolves immediately for real requests and Server Actions.
    await io();

    const supabase = await createClient();

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return null;

    const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin");
    if (adminError || isAdmin !== true) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    const email = user.email ?? "";
    const fullName = profile?.full_name?.trim();
    return {
      id: user.id,
      email,
      name: fullName || email || "مدير المتجر",
    };
  } catch (error) {
    // During build-time prerendering Next aborts pending `cookies()` reads with
    // this digest; rethrow so React can handle the prerender abort cleanly.
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      (error as { digest?: unknown }).digest === "HANGING_PROMISE_REJECTION"
    ) {
      throw error;
    }
    console.error("[admin/auth] failed to resolve admin session:", error);
    return null;
  }
}

/**
 * Guard for admin pages: reads the session + admin role and redirects to the
 * login page when the caller is not an admin. Must be called inside a
 * `<Suspense>` boundary (it reads cookies).
 */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAdminUser();
  if (!admin) redirect("/admin/login");
  return admin;
}
