"use client";

import { useActionState, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  QrCode,
  ShieldCheck,
  ShieldOff,
  X,
} from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { InlineActionForm } from "@/components/admin/InlineActionForm";
import {
  cancelMfaEnrollmentAction,
  disableMfaAction,
  startMfaEnrollmentAction,
  verifyMfaEnrollmentAction,
} from "@/lib/admin/mfa-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_MFA_ENROLLMENT_STATE } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

export type MfaFactorSummary = {
  id: string;
  friendlyName: string;
  createdAtLabel: string;
};

/**
 * Two-factor authentication settings panel: enroll an authenticator app (QR
 * code + manual secret + 6-digit confirmation) or disable an active TOTP
 * factor. All verification happens in Server Actions.
 */
export function MfaPanel({
  factors,
  adminEmail,
}: {
  factors: MfaFactorSummary[];
  adminEmail: string;
}) {
  const [startState, startFormAction, startPending] = useActionState(
    startMfaEnrollmentAction,
    IDLE_MFA_ENROLLMENT_STATE,
  );
  const [verifyState, verifyFormAction, verifyPending] = useActionState(
    verifyMfaEnrollmentAction,
    IDLE_MFA_ENROLLMENT_STATE,
  );
  const [cancelState, cancelFormAction, cancelPending] = useActionState(
    cancelMfaEnrollmentAction,
    IDLE_MFA_ENROLLMENT_STATE,
  );
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  const verifiedIds = new Set(factors.map((factor) => factor.id));
  const pendingFactorId =
    startState.factorId && !verifiedIds.has(startState.factorId)
      ? startState.factorId
      : verifyState.factorId && !verifiedIds.has(verifyState.factorId)
        ? verifyState.factorId
        : null;
  const pendingCancelled =
    pendingFactorId !== null &&
    cancelState.status === "success" &&
    cancelState.factorId === pendingFactorId;
  const showEnrollment =
    factors.length === 0 &&
    startState.status === "enroll_pending" &&
    pendingFactorId !== null &&
    !pendingCancelled;

  const pendingQr = startState.status === "enroll_pending" ? startState.qrCode : undefined;
  const pendingSecret =
    startState.status === "enroll_pending" ? startState.secret : undefined;

  const verifyErrors =
    verifyState.status === "error" ? verifyState.fieldErrors : undefined;
  const codeError = verifyErrors?.code;

  async function copySecret() {
    if (!pendingSecret) return;
    try {
      await navigator.clipboard.writeText(pendingSecret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable over plain HTTP; the secret is visible.
    }
  }

  return (
    <div className="space-y-5">
      {factors.length > 0 ? (
        <AdminAlert variant="success" title="التحقق بخطوتين مفعّل">
          حساب <span dir="ltr">{adminEmail}</span> محميّ برمز متغيّر كل 30
          ثانية. عند كل تسجيل دخول جديد ستحتاج إلى كلمة المرور ثم الرمز من
          تطبيق المصادقة.
        </AdminAlert>
      ) : (
        <AdminAlert variant="info" title="التحقق بخطوتين غير مفعّل">
          ننصح بتفعيله لحماية لوحة التحكم. عند التفعيل ستحتاج إلى تطبيق مصادقة
          (مثل Google Authenticator أو Authy أو 1Password) لإكمال تسجيل الدخول.
        </AdminAlert>
      )}

      {verifyState.status === "success" && verifyState.message ? (
        <AdminAlert variant="success">{verifyState.message}</AdminAlert>
      ) : null}
      {verifyState.status === "error" && verifyState.message ? (
        <AdminAlert variant="error">{verifyState.message}</AdminAlert>
      ) : null}
      {startState.status === "error" && startState.message ? (
        <AdminAlert variant="error">{startState.message}</AdminAlert>
      ) : null}
      {cancelState.status === "error" && cancelState.message ? (
        <AdminAlert variant="error">{cancelState.message}</AdminAlert>
      ) : null}

      {factors.length > 0 ? (
        <div className="space-y-3">
          {factors.map((factor) => (
            <div
              key={factor.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 px-4 py-3.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"
                >
                  <ShieldCheck className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
                    <CheckCircle2
                      className="size-4 text-brand"
                      aria-hidden="true"
                    />
                    {factor.friendlyName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    مفعّل منذ {factor.createdAtLabel}
                  </p>
                </div>
              </div>
              <InlineActionForm
                action={disableMfaAction}
                fields={{ factorId: factor.id }}
                label="تعطيل التحقق بخطوتين"
                pendingLabel="جارٍ التعطيل…"
                confirmMessage="هل أنت متأكد من تعطيل التحقق بخطوتين؟ بعد التعطيل سيكفي البريد الإلكتروني وكلمة المرور لتسجيل الدخول."
                variant="outline"
                size="sm"
                icon={<ShieldOff className="size-4" aria-hidden="true" />}
              />
            </div>
          ))}
        </div>
      ) : null}

      {showEnrollment ? (
        <div className="rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"
            >
              <QrCode className="size-5" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-foreground">
                امسح الرمز بتطبيق المصادقة
              </h3>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                افتح تطبيق المصادقة على هاتفك، أضف حساباً جديداً وامسح رمز QR
                الظاهر أدناه. إن لم يعمل الماسح، أدخل المفتاح السري يدوياً.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
            <div className="mx-auto w-full max-w-[200px] rounded-2xl border border-border bg-white p-3 shadow-sm">
              {pendingQr ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={pendingQr}
                  alt="رمز QR لتهيئة تطبيق المصادقة"
                  width={176}
                  height={176}
                  className="mx-auto block size-44"
                />
              ) : null}
            </div>

            <div className="min-w-0 space-y-4">
              {pendingSecret ? (
                <div>
                  <p className={adminLabelClass}>المفتاح السري (الإدخال اليدوي)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code
                      dir="ltr"
                      className="min-w-0 flex-1 break-all rounded-xl border border-border bg-background px-3 py-2.5 text-start font-mono text-sm font-bold tracking-wider text-foreground"
                    >
                      {pendingSecret}
                    </code>
                    <button
                      type="button"
                      onClick={copySecret}
                      className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-foreground transition-colors hover:bg-muted"
                    >
                      {copied ? "تم النسخ" : "نسخ المفتاح"}
                    </button>
                  </div>
                  <p className={adminHintClass}>
                    احتفظ بهذا المفتاح في مكان آمن (مثل مدير كلمات المرور) أو
                    أضف الحساب إلى أكثر من جهاز، لأن فقدان تطبيق المصادقة قد
                    يتطلب إعادة تعيين العامل من لوحة تحكم Supabase.
                  </p>
                </div>
              ) : null}

              <form action={verifyFormAction} className="space-y-4">
                <input
                  type="hidden"
                  name="factorId"
                  value={pendingFactorId ?? ""}
                />
                <div>
                  <label
                    htmlFor="mfa-enroll-code"
                    className={adminLabelClass}
                  >
                    أدخل الرمز المكوّن من 6 أرقام لتأكيد التفعيل
                  </label>
                  <div className="relative max-w-xs">
                    <KeyRound
                      aria-hidden="true"
                      className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="mfa-enroll-code"
                      name="code"
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      placeholder="123456"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      aria-invalid={codeError ? true : undefined}
                      aria-describedby={
                        codeError ? "mfa-enroll-code-error" : undefined
                      }
                      className={cn(
                        adminInputClass,
                        "ps-10 text-center text-lg font-extrabold tracking-[0.35em]",
                      )}
                    />
                  </div>
                  <AdminFieldError
                    id="mfa-enroll-code-error"
                    message={codeError}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <AdminSubmitButton
                    pending={verifyPending}
                    pendingLabel="جارٍ التحقق من الرمز…"
                  >
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    تأكيد وتفعيل التحقق بخطوتين
                  </AdminSubmitButton>
                </div>
              </form>
            </div>
          </div>

          <form
            action={cancelFormAction}
            onSubmit={(event) => {
              if (
                !window.confirm(
                  "هل تريد إلغاء تفعيل التحقق بخطوتين؟ لن يتم حفظ أي تغيير.",
                )
              ) {
                event.preventDefault();
                return;
              }
              setCode("");
            }}
            className="mt-4 border-t border-border pt-4"
          >
            <input
              type="hidden"
              name="factorId"
              value={pendingFactorId ?? ""}
            />
            <button
              type="submit"
              disabled={cancelPending}
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
            >
              <X className="size-4" aria-hidden="true" />
              {cancelPending ? "جارٍ الإلغاء…" : "إلغاء التفعيل"}
            </button>
          </form>
        </div>
      ) : null}

      {factors.length === 0 && !showEnrollment ? (
        <form
          action={startFormAction}
          onSubmit={() => {
            setCode("");
          }}
        >
          <AdminSubmitButton
            pending={startPending}
            pendingLabel="جارٍ تجهيز رمز QR…"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            تفعيل التحقق بخطوتين
          </AdminSubmitButton>
          <p className={cn(adminHintClass, "max-w-md")}>
            لن يتغيّر شيء حتى تُدخل أول رمز صحيح من تطبيق المصادقة. يمكنك
            الإلغاء في أي وقت قبل التأكيد.
          </p>
        </form>
      ) : null}
    </div>
  );
}
