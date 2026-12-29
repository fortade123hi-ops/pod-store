"use server";

import { redirect } from "next/navigation";
import type { AdminActionState } from "@/lib/admin/types";
import { adminLoginSchema, firstFieldErrors } from "@/lib/admin/validation";
import {
  RATE_LIMIT_MESSAGES,
  checkAdminLoginRateLimit,
} from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Admin login. Signs in with email + password, then verifies the database
 * role via `public.is_admin()` before redirecting to the dashboard. A valid
 * non-admin account is signed straight back out.
 */
export async function loginAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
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

  let outcome: "ok" | "invalid" | "forbidden" | "unexpected" = "unexpected";

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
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
        outcome = "ok";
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
  if (outcome !== "ok") {
    return {
      status: "error",
      message: "تعذر تسجيل الدخول حالياً. يرجى المحاولة مرة أخرى.",
    };
  }

  const loginEmail = parsed.data.email;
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
