"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { buttonVariants } from "@/components/ui/button";
import { loginAction } from "@/lib/admin/auth-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { SITE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Email + password login form for store administrators. */
export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(
    loginAction,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const emailError = fieldErrors?.email;
  const passwordError = fieldErrors?.password;
  const formError = state.status === "error" ? state.message : undefined;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Let the browser's built-in required validation run before the action.
    if (!email.trim() || !password) {
      event.preventDefault();
      return;
    }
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
            تسجيل دخول المدير
          </h1>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى إدارة الطلبات
            والمنتجات وإعدادات المتجر.
          </p>

          {formError ? (
            <AdminAlert variant="error" className="mt-5">
              {formError}
            </AdminAlert>
          ) : null}

          <form action={formAction} onSubmit={handleSubmit} className="mt-6 space-y-5">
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
                  aria-describedby={emailError ? "admin-email-error" : undefined}
                  className={cn(adminInputClass, "ps-10")}
                />
              </div>
              <AdminFieldError id="admin-email-error" message={emailError} />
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
                    showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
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
              <AdminFieldError id="admin-password-error" message={passwordError} />
            </div>

            <AdminSubmitButton
              pending={pending}
              pendingLabel="جارٍ التحقق من الصلاحيات…"
              className="h-12 w-full text-base"
            >
              <ShieldCheck className="size-5" aria-hidden="true" />
              دخول إلى لوحة التحكم
            </AdminSubmitButton>
          </form>

          <p className={cn(adminHintClass, "mt-5 text-center")}>
            الوصول مقتصر على حسابات المديرين المصرّح لها فقط.
          </p>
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
