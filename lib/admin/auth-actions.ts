"use server";

import { redirect } from "next/navigation";
import type { AdminLoginState } from "@/lib/admin/types";
import {
  adminLoginSchema,
  firstFieldErrors,
  mfaCodeSchema,
} from "@/lib/admin/validation";
import {
  RATE_LIMIT_MESSAGES,
  checkAdminLoginRateLimit,
  checkAdminMfaRateLimit,
} from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function hasVerifiedTotpFactor(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ ok: boolean; hasFactor: boolean }> {
  try {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error || !data) return { ok: false, hasFactor: false };
    return { ok: true, hasFactor: data.totp.length > 0 };
  } catch {
    return { ok: false, hasFactor: false };
  }
}

/**
 * Admin login. Signs in with email + password, verifies the database role via
 * `public.is_admin()` and then either:
 * - redirects to the dashboard (no verified authenticator factor), or
 * - returns `mfa_required` so the form asks for the 6-digit TOTP code.
 *
 * A valid non-admin account is signed straight back out.
 */
export async function loginAction(
  _prevState: AdminLoginState,
  formData: FormData,
): Promise<AdminLoginState> {
  const parsed = adminLoginSchema.safeParse({
    email: readString(formData, "email"),
    password: readString(formData, "password"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const limit = await checkAdminLoginRateLimit({ email: parsed.data.email });
  if (!limit.allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGES.adminLogin };
  }

  const loginEmail = parsed.data.email;
  let outcome:
    | "ok"
    | "mfa_required"
    | "invalid"
    | "forbidden"
    | "unexpected" = "unexpected";

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: parsed.data.password,
    });

    if (error) {
      outcome = "invalid";
    } else {
      const { data: isAdmin, error: adminError } = await supabase.rpc(
        "is_admin",
      );
      if (adminError || isAdmin !== true) {
        outcome = "forbidden";
        try {
          await supabase.auth.signOut();
        } catch (signOutError) {
          console.error(
            "[admin/auth] failed to sign out non-admin user:",
            signOutError,
          );
        }
      } else {
        const factors = await hasVerifiedTotpFactor(supabase);
        if (!factors.ok) {
          // Fail closed: never skip the second step because of a lookup error.
          outcome = "unexpected";
          try {
            await supabase.auth.signOut();
          } catch (signOutError) {
            console.error(
              "[admin/auth] failed to sign out after factor check failure:",
              signOutError,
            );
          }
        } else {
          outcome = factors.hasFactor ? "mfa_required" : "ok";
        }
      }
    }
  } catch (error) {
    console.error("[admin/auth] login failed:", error);
    outcome = "unexpected";
  }

  if (outcome === "invalid") {
    return {
      status: "error",
      message: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    };
  }
  if (outcome === "forbidden") {
    return {
      status: "error",
      message:
        "ليس لديك صلاحية الوصول إلى لوحة التحكم. هذه الصفحة مخصّصة لمديري المتجر فقط.",
    };
  }
  if (outcome === "mfa_required") {
    return {
      status: "mfa_required",
      email: loginEmail,
    };
  }
  if (outcome !== "ok") {
    return {
      status: "error",
      message: "تعذر تسجيل الدخول حالياً. يرجى المحاولة مرة أخرى.",
    };
  }

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🔐",
      title: "تسجيل دخول إلى لوحة التحكم",
      source: "admin",
      details: [{ label: "البريد الإلكتروني", value: loginEmail }],
    }),
  );

  redirect("/admin");
}

/**
 * Second login step: verify the 6-digit TOTP code for the pending `aal1`
 * admin session. Creates a fresh challenge on every attempt, rate-limits by
 * IP + account and promotes the session to `aal2` on success.
 */
export async function verifyMfaLoginAction(
  _prevState: AdminLoginState,
  formData: FormData,
): Promise<AdminLoginState> {
  const parsed = mfaCodeSchema.safeParse({
    code: readString(formData, "code"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى إدخال رمز التحقق المكوّن من 6 أرقام.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  let outcome: "ok" | "invalid_code" | "expired" | "rate_limited" | "unexpected" =
    "unexpected";
  let loginEmail = "";

  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) {
      outcome = "expired";
    } else {
      loginEmail = user.email ?? "";
      const limit = await checkAdminMfaRateLimit({ userId: user.id });
      if (!limit.allowed) {
        outcome = "rate_limited";
      } else {
        const { data: isAdmin, error: adminError } = await supabase.rpc(
          "is_admin",
        );
        if (adminError || isAdmin !== true) {
          outcome = "expired";
          try {
            await supabase.auth.signOut();
          } catch (signOutError) {
            console.error(
              "[admin/auth] failed to sign out non-admin user:",
              signOutError,
            );
          }
        } else {
          const { data: factorData, error: factorError } =
            await supabase.auth.mfa.listFactors();
          const factor = factorData?.totp[0];
          if (factorError || !factor) {
            outcome = "expired";
          } else {
            const { data: challenge, error: challengeError } =
              await supabase.auth.mfa.challenge({ factorId: factor.id });
            if (challengeError || !challenge) {
              outcome = "unexpected";
            } else {
              const { error: verifyError } = await supabase.auth.mfa.verify({
                factorId: factor.id,
                challengeId: challenge.id,
                code: parsed.data.code,
              });
              outcome = verifyError ? "invalid_code" : "ok";
            }
          }
        }
      }
    }
  } catch (error) {
    console.error("[admin/auth] mfa verify failed:", error);
    outcome = "unexpected";
  }

  if (outcome === "rate_limited") {
    return { status: "error", message: RATE_LIMIT_MESSAGES.adminMfa };
  }
  if (outcome === "expired") {
    return {
      status: "error",
      message:
        "انتهت صلاحية جلسة التحقق. يرجى العودة وتسجيل الدخول من جديد.",
    };
  }
  if (outcome === "invalid_code") {
    return {
      status: "error",
      message: "رمز التحقق غير صحيح أو منتهي الصلاحية. حاول مرة أخرى.",
      fieldErrors: { code: "رمز التحقق غير صحيح." },
    };
  }
  if (outcome !== "ok") {
    return {
      status: "error",
      message: "تعذر التحقق من الرمز حالياً. يرجى المحاولة مرة أخرى.",
    };
  }

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🔐",
      title: "تسجيل دخول إلى لوحة التحكم (تحقق بخطوتين)",
      source: "admin",
      details: [{ label: "البريد الإلكتروني", value: loginEmail }],
    }),
  );

  redirect("/admin");
}

/**
 * Abandon a pending `aal1` login (the "back to login" button on the MFA
 * step): signs the half-authenticated session out. The client reloads the
 * login page afterwards.
 */
export async function cancelPendingLoginAction(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("[admin/auth] failed to cancel pending login:", error);
  }
}

/** Sign the current admin out and return to the login page. */
export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("[admin/auth] logout failed:", error);
  }
  redirect("/admin/login");
}
