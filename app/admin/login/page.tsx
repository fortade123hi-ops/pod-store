import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getAdminLoginContext } from "@/lib/admin/auth";

export const metadata: Metadata = {
  title: "تسجيل دخول المدير",
  description: "دخول مخصّص لمديري متجر ستايلك.",
};

function LoginFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-[100dvh] place-items-center bg-muted/40 px-4"
    >
      <span className="sr-only">جارٍ تحميل صفحة الدخول…</span>
      <div
        aria-hidden="true"
        className="h-[480px] w-full max-w-md animate-pulse rounded-3xl border border-border bg-card"
      />
    </div>
  );
}

/**
 * Redirects already-authenticated admins straight to the dashboard; an admin
 * session that still needs the second factor sees the MFA step instead.
 */
async function LoginGate() {
  const context = await getAdminLoginContext();
  if (context.status === "authenticated") redirect("/admin");
  if (context.status === "mfa_pending") {
    return <AdminLoginForm key="mfa" initialMfaEmail={context.email} />;
  }
  return <AdminLoginForm key="credentials" />;
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginGate />
    </Suspense>
  );
}
