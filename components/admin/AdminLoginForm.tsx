"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { buttonVariants } from "@/components/ui/button";
import {
  cancelPendingLoginAction,
  loginAction,
  verifyMfaLoginAction,
} from "@/lib/admin/auth-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_LOGIN_STATE } from "@/lib/admin/types";
import { SITE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Email + password login form for store administrators, with an optional
 * second step for the 6-digit TOTP code when the admin has two-factor
 * verification enabled. `initialMfaEmail` is set by the login page when an
 * `aal1` admin session is already waiting for its second step (e.g. reload).
 */
export function AdminLoginForm({
  initialMfaEmail,
}: {
  initialMfaEmail?: string;
}) {
  const [loginState, loginFormAction, loginPending] = useActionState(
    loginAction,
    IDLE_ADMIN_LOGIN_STATE,
  );
  const [verifyState, verifyFormAction, verifyPending] = useActionState(
    verifyMfaLoginAction,
    IDLE_ADMIN_LOGIN_STATE,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const mfaActive =
    loginState.status === "mfa_required" || Boolean(initialMfaEmail);
  const mfaEmail =
    (loginState.status === "mfa_required" ? loginState.email : undefined) ??
    initialMfaEmail ??
    email;

  const loginFieldErrors =
    loginState.status === "error" ? loginState.fieldErrors : undefined;
  const emailError = loginFieldErrors?.email;
  const passwordError = loginFieldErrors?.password;
  const loginError = loginState.status === "error" ? loginState.message : undefined;

  const verifyFieldErrors =
    verifyState.status === "error" ? verifyState.fieldErrors : undefined;
  const codeError = verifyFieldErrors?.code;
  const verifyError = verifyState.status === "error" ? verifyState.message : undefined;

  function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    // Let the browser's built-in required validation run before the action.
    if (!email.trim() || !password) {
      event.preventDefault();
      return;
    }
  }

  async function handleMfaCancel() {
    if (cancelling) return;
    setCancelling(true);
    try {
      await cancelPendingLoginAction();
    } catch {
      // Ignore: reloading the login page still shows the correct step.
    }
    // Hard navigation clears the client router cache after cancelling the
    // half-authenticated (AAL1) session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin/login");
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-muted/40 px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -start-24 size-80 rounded-full bg-brand/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -end-24 size-80 rounded-full bg-foreground/5 blur-3xl"
      />

      <div className="relative w-full max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-11 place-items-center rounded-2xl bg-foreground text-xl font-extrabold leading-none text-background"
            >
              س
            </span>
            <div>
              <p className="text-xs font-bold text-brand">{SITE_NAME}</p>
              <p className="text-sm font-extrabold text-foreground">
                لوحة التحكم
              </p>
            </div>
          </div>

          <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {mfaActive ? "التحقق بخطوتين" : "تسجيل دخول المدير"}
          </h1>

          {mfaActive ? (
            <>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة على هاتفك (مثل
                Google Authenticator أو Authy) لإكمال تسجيل الدخول.
              </p>

              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-border bg-muted/40 px-4 py-3">
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"
                >
                  <KeyRound className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-foreground">
                    رمز تطبيق المصادقة
                  </p>
                  {mfaEmail ? (
                    <p
                      dir="ltr"
                      className="truncate text-start text-xs text-muted-foreground"
                    >
                      {mfaEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              {verifyError ? (
                <AdminAlert variant="error" className="mt-5">
                  {verifyError}
                </AdminAlert>
              ) : null}

              <form action={verifyFormAction} className="mt-6 space-y-5">
                <div>
                  <label htmlFor="admin-mfa-code" className={adminLabelClass}>
                    رمز التحقق
                  </label>
                  <div className="relative">
                    <KeyRound
                      aria-hidden="true"
                      className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="admin-mfa-code"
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
                        codeError
                          ? "admin-mfa-code-error"
                          : "admin-mfa-code-hint"
                      }
                      className={cn(
                        adminInputClass,
                        "ps-10 text-center text-lg font-extrabold tracking-[0.4em]",
                      )}
                    />
                  </div>
                  <AdminFieldError
                    id="admin-mfa-code-error"
                    message={codeError}
                  />
                  <p id="admin-mfa-code-hint" className={adminHintClass}>
                    يتغيّر الرمز كل 30 ثانية. تأكد من أن ساعة الهاتف مضبوطة
                    تلقائياً.
                  </p>
                </div>

                <AdminSubmitButton
                  pending={verifyPending}
                  pendingLabel="جارٍ التحقق من الرمز…"
                  className="h-12 w-full text-base"
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                  تأكيد ودخول
                </AdminSubmitButton>
              </form>

              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={handleMfaCancel}
                  disabled={cancelling}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  {cancelling ? (
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  )}
                  {cancelling ? "جارٍ الإلغاء…" : "العودة لتسجيل الدخول"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى إدارة الطلبات
                والمنتجات وإعدادات المتجر.
              </p>

              {loginError ? (
                <AdminAlert variant="error" className="mt-5">
                  {loginError}
                </AdminAlert>
              ) : null}

              <form
                action={loginFormAction}
                onSubmit={handleCredentialsSubmit}
                className="mt-6 space-y-5"
              >
                <div>
                  <label htmlFor="admin-email" className={adminLabelClass}>
                    البريد الإلكتروني
                  </label>
                  <div className="relative">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="admin-email"
                      name="email"
                      type="email"
                      dir="ltr"
                      inputMode="email"
                      autoComplete="email"
                      required
                      placeholder="admin@example.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      aria-invalid={emailError ? true : undefined}
                      aria-describedby={
                        emailError ? "admin-email-error" : undefined
                      }
                      className={cn(adminInputClass, "ps-10")}
                    />
                  </div>
                  <AdminFieldError
                    id="admin-email-error"
                    message={emailError}
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className={adminLabelClass}>
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="admin-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      dir="ltr"
                      autoComplete="current-password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      aria-invalid={passwordError ? true : undefined}
                      aria-describedby={
                        passwordError ? "admin-password-error" : undefined
                      }
                      className={cn(adminInputClass, "ps-10 pe-11")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={
                        showPassword
                          ? "إخفاء كلمة المرور"
                          : "إظهار كلمة المرور"
                      }
                      aria-pressed={showPassword}
                      className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <AdminFieldError
                    id="admin-password-error"
                    message={passwordError}
                  />
                </div>

                <AdminSubmitButton
                  pending={loginPending}
                  pendingLabel="جارٍ التحقق من الصلاحيات…"
                  className="h-12 w-full text-base"
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                  دخول إلى لوحة التحكم
                </AdminSubmitButton>
              </form>

              <p className={cn(adminHintClass, "mt-5 text-center")}>
                الوصول مقتصر على حسابات المديرين المصرّح لها فقط. إذا كان
                التحقق بخطوتين مفعّلاً لحسابك فستظهر لك خطوة إدخال الرمز بعد
                كلمة المرور.
              </p>
            </>
          )}
        </div>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            العودة إلى متجر {SITE_NAME}
          </Link>
        </div>
      </div>
    </div>
  );
}
