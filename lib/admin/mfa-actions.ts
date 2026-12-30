"use server";

import { revalidatePath } from "next/cache";
import { recordAdminAudit } from "@/lib/admin/audit";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type {
  AdminActionState,
  MfaEnrollmentState,
} from "@/lib/admin/types";
import {
  firstFieldErrors,
  mfaCodeSchema,
  mfaFactorIdSchema,
} from "@/lib/admin/validation";
import {
  RATE_LIMIT_MESSAGES,
  checkAdminMfaRateLimit,
} from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

/**
 * Start TOTP enrollment for the signed-in admin (must be at `aal2`, or have no
 * verified factor yet). Returns the QR code + manual setup secret; the factor
 * only becomes active after the first valid 6-digit code is verified.
 */
export async function startMfaEnrollmentAction(
  _prevState: MfaEnrollmentState,
): Promise<MfaEnrollmentState> {
  void _prevState;
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  try {
    const supabase = await createClient();
    const { data: factors, error: factorsError } =
      await supabase.auth.mfa.listFactors();
    if (factorsError || !factors) {
      return {
        status: "error",
        message: "تعذر قراءة إعدادات التحقق بخطوتين حالياً. حاول مرة أخرى.",
      };
    }
    if (factors.totp.length > 0) {
      return {
        status: "error",
        message: "التحقق بخطوتين مفعّل بالفعل لهذا الحساب.",
      };
    }

    // Clean up any abandoned (unverified) TOTP enrollment first so repeated
    // clicks do not pile up pending factors.
    const { data: userData } = await supabase.auth.getUser();
    const staleFactors = (userData.user?.factors ?? []).filter(
      (factor) =>
        factor.factor_type === "totp" && factor.status !== "verified",
    );
    for (const factor of staleFactors) {
      try {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      } catch (cleanupError) {
        console.error(
          "[admin/mfa] failed to remove stale factor:",
          errorName(cleanupError),
        );
      }
    }

    const { data: enrollment, error: enrollError } =
      await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `ستايلك — ${admin.email || "لوحة التحكم"}`,
        issuer: "ستايلك",
      });
    const totp = enrollment?.totp;
    if (enrollError || !enrollment || !totp) {
      console.error(
        "[admin/mfa] enroll failed:",
        enrollError?.code ?? "unknown",
      );
      return {
        status: "error",
        message: "تعذر بدء تفعيل التحقق بخطوتين حالياً. حاول مرة أخرى.",
      };
    }

    return {
      status: "enroll_pending",
      factorId: enrollment.id,
      qrCode: totp.qr_code,
      secret: totp.secret,
    };
  } catch (error) {
    console.error("[admin/mfa] enroll threw:", errorName(error));
    return {
      status: "error",
      message: "تعذر بدء تفعيل التحقق بخطوتين حالياً. حاول مرة أخرى.",
    };
  }
}

/**
 * Confirm TOTP enrollment: verifies the first 6-digit code from the
 * authenticator app, activates the factor, records an audit entry and sends a
 * best-effort Telegram notification.
 */
export async function verifyMfaEnrollmentAction(
  _prevState: MfaEnrollmentState,
  formData: FormData,
): Promise<MfaEnrollmentState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const factorParsed = mfaFactorIdSchema.safeParse(
    readString(formData, "factorId"),
  );
  if (!factorParsed.success) {
    return {
      status: "error",
      message: "انتهت صلاحية طلب التفعيل. يرجى البدء من جديد.",
    };
  }
  const factorId = factorParsed.data;

  const parsed = mfaCodeSchema.safeParse({
    code: readString(formData, "code"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى إدخال رمز التحقق المكوّن من 6 أرقام.",
      fieldErrors: firstFieldErrors(parsed.error),
      factorId,
    };
  }

  const limit = await checkAdminMfaRateLimit({ userId: admin.id });
  if (!limit.allowed) {
    return {
      status: "error",
      message: RATE_LIMIT_MESSAGES.adminMfa,
      factorId,
    };
  }

  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) {
      return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
    }

    const factor = (user.factors ?? []).find(
      (item) => item.id === factorId && item.factor_type === "totp",
    );
    if (!factor) {
      return {
        status: "error",
        message: "انتهت صلاحية طلب التفعيل. يرجى البدء من جديد.",
        factorId,
      };
    }
    if (factor.status === "verified") {
      revalidatePath("/admin/security");
      return {
        status: "success",
        message: "التحقق بخطوتين مفعّل بالفعل لهذا الحساب.",
      };
    }

    const { data: challenge, error: challengeError } =
      await supabase.auth.mfa.challenge({ factorId });
    if (challengeError || !challenge) {
      console.error(
        "[admin/mfa] challenge failed:",
        challengeError?.code ?? "unknown",
      );
      return {
        status: "error",
        message: "تعذر التحقق من الرمز حالياً. يرجى المحاولة مرة أخرى.",
        factorId,
      };
    }

    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: parsed.data.code,
    });
    if (verifyError) {
      return {
        status: "error",
        message: "رمز التحقق غير صحيح أو منتهي الصلاحية. حاول مرة أخرى.",
        fieldErrors: { code: "رمز التحقق غير صحيح." },
        factorId,
      };
    }

    recordAdminAudit(admin, {
      action: "admin.mfa_enable",
      entityType: "admin_user",
      entityId: admin.id,
      summary: "تفعيل التحقق بخطوتين (TOTP) لحساب المدير",
    });
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "🛡️",
        title: "تم تفعيل التحقق بخطوتين",
        source: "admin",
        details: [{ label: "الحساب", value: admin.email || admin.name }],
      }),
    );
    revalidatePath("/admin/security");

    return {
      status: "success",
      message:
        "تم تفعيل التحقق بخطوتين بنجاح. سيُطلب منك الرمز المكوّن من 6 أرقام عند كل تسجيل دخول جديد.",
    };
  } catch (error) {
    console.error("[admin/mfa] verify enrollment threw:", errorName(error));
    return {
      status: "error",
      message: "تعذر التحقق من الرمز حالياً. يرجى المحاولة مرة أخرى.",
      factorId,
    };
  }
}

/** Remove an unverified pending factor (cancel an in-progress enrollment). */
export async function cancelMfaEnrollmentAction(
  _prevState: MfaEnrollmentState,
  formData: FormData,
): Promise<MfaEnrollmentState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }
  const factorParsed = mfaFactorIdSchema.safeParse(
    readString(formData, "factorId"),
  );
  if (!factorParsed.success) {
    return { status: "error", message: "طلب التفعيل غير صالح." };
  }
  try {
    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    const factor = (userData.user?.factors ?? []).find(
      (item) => item.id === factorParsed.data && item.factor_type === "totp",
    );
    if (factor && factor.status === "verified") {
      return {
        status: "error",
        message: "لا يمكن إلغاء عامل تحقق مفعّل من هنا؛ استخدم زر التعطيل.",
      };
    }
    if (factor) {
      const { error } = await supabase.auth.mfa.unenroll({
        factorId: factorParsed.data,
      });
      if (error) {
        return {
          status: "error",
          message: "تعذر إلغاء التفعيل حالياً. حاول مرة أخرى.",
        };
      }
    }
    revalidatePath("/admin/security");
    return {
      status: "success",
      message: "تم إلغاء تفعيل التحقق بخطوتين.",
      factorId: factorParsed.data,
    };
  } catch (error) {
    console.error("[admin/mfa] cancel enrollment threw:", errorName(error));
    return {
      status: "error",
      message: "تعذر إلغاء التفعيل حالياً. حاول مرة أخرى.",
    };
  }
}

/**
 * Disable a verified TOTP factor. Only reachable from an `aal2` admin session
 * (getAdminUser refuses `aal1` sessions while a verified factor exists).
 */
export async function disableMfaAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }
  const factorParsed = mfaFactorIdSchema.safeParse(
    readString(formData, "factorId"),
  );
  if (!factorParsed.success) {
    return { status: "error", message: "معرّف عامل التحقق غير صالح." };
  }
  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) {
      return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
    }
    const factor = (user.factors ?? []).find(
      (item) =>
        item.id === factorParsed.data &&
        item.factor_type === "totp" &&
        item.status === "verified",
    );
    if (!factor) {
      return {
        status: "error",
        message: "لم يتم العثور على عامل التحقق. حدّث الصفحة وحاول مرة أخرى.",
      };
    }

    const { error } = await supabase.auth.mfa.unenroll({
      factorId: factor.id,
    });
    if (error) {
      console.error("[admin/mfa] unenroll failed:", error.code ?? "unknown");
      return {
        status: "error",
        message: "تعذر تعطيل التحقق بخطوتين حالياً. حاول مرة أخرى.",
      };
    }

    recordAdminAudit(admin, {
      action: "admin.mfa_disable",
      entityType: "admin_user",
      entityId: admin.id,
      summary: "تعطيل التحقق بخطوتين (TOTP) لحساب المدير",
    });
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "⚠️",
        title: "تم تعطيل التحقق بخطوتين",
        source: "admin",
        details: [{ label: "الحساب", value: admin.email || admin.name }],
      }),
    );
    revalidatePath("/admin/security");

    return {
      status: "success",
      message: "تم تعطيل التحقق بخطوتين. سيكفي البريد وكلمة المرور عند الدخول.",
    };
  } catch (error) {
    console.error("[admin/mfa] disable threw:", errorName(error));
    return {
      status: "error",
      message: "تعذر تعطيل التحقق بخطوتين حالياً. حاول مرة أخرى.",
    };
  }
}
