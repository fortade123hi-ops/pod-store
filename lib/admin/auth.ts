import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminUser = {
  id: string;
  email: string;
  name: string;
};

/**
 * Result of resolving the current admin session, including the optional
 * two-factor step: an admin with a verified TOTP factor whose session is still
 * at `aal1` (password only) is reported as `mfa_pending` instead of signed in.
 */
export type AdminLoginContext =
  | { status: "authenticated"; admin: AdminUser }
  | { status: "mfa_pending"; email: string }
  | { status: "anonymous" };

export const ADMIN_SESSION_EXPIRED_MESSAGE =
  "انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Read the `aal` claim from a Supabase access token (already validated server-side). */
function readAssuranceLevel(accessToken: string | undefined): string | null {
  if (!accessToken) return null;
  try {
    const segment = accessToken.split(".")[1];
    if (!segment) return null;
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "=",
    );
    const payload = JSON.parse(
      Buffer.from(padded, "base64").toString("utf8"),
    ) as { aal?: unknown };
    return typeof payload.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

function hasVerifiedFactor(user: {
  factors?: Array<{ status?: string; factor_type?: string }>;
}): boolean {
  return (user.factors ?? []).some(
    (factor) =>
      factor.factor_type === "totp" && factor.status === "verified",
  );
}

async function resolveAdminContext(
  supabase: SupabaseServerClient,
): Promise<AdminLoginContext> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return { status: "anonymous" };

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError || isAdmin !== true) return { status: "anonymous" };

  const email = user.email ?? "";

  // Optional TOTP two-factor: once the account has a verified factor, only an
  // `aal2` session counts as signed in. Password-only login keeps working for
  // admins who have not enrolled an authenticator.
  if (hasVerifiedFactor(user)) {
    const { data: sessionData } = await supabase.auth.getSession();
    const currentLevel = readAssuranceLevel(sessionData.session?.access_token);
    if (currentLevel !== "aal2") {
      return { status: "mfa_pending", email };
    }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const fullName = profile?.full_name?.trim();
  return {
    status: "authenticated",
    admin: {
      id: user.id,
      email,
      name: fullName || email || "مدير المتجر",
    },
  };
}

function isPrerenderAbort(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: unknown }).digest === "HANGING_PROMISE_REJECTION"
  );
}

/**
 * Resolve the signed-in admin, or the pending two-factor step for the login
 * page. Excludes the Supabase Auth read from prerendering: supabase-js calls
 * `Date.now()` internally, which Next flags as an unstable value in the static
 * shell even after `cookies()` under Partial Prefetching. `io()` suspends
 * during prerender (the parent `<Suspense>` fallback ships) and resolves
 * immediately for real requests and Server Actions.
 */
export async function getAdminLoginContext(): Promise<AdminLoginContext> {
  try {
    await io();
    const supabase = await createClient();
    return await resolveAdminContext(supabase);
  } catch (error) {
    // During build-time prerendering Next aborts pending `cookies()` reads with
    // this digest; rethrow so React can handle the prerender abort cleanly.
    if (isPrerenderAbort(error)) throw error;
    console.error("[admin/auth] failed to resolve admin session:", error);
    return { status: "anonymous" };
  }
}

/**
 * Resolve the current Supabase Auth user and verify `public.is_admin()` in
 * the database. Returns `null` when there is no valid session, the database
 * check fails, the admin has a verified authenticator factor but the session
 * has not completed the second step (`aal2`), Supabase is not
 * configured/reachable, or the user is not an admin. Never trust the client —
 * call this in every protected page and in every Server Action before using
 * `createAdminClient()`.
 */
export async function getAdminUser(): Promise<AdminUser | null> {
  const context = await getAdminLoginContext();
  return context.status === "authenticated" ? context.admin : null;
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
