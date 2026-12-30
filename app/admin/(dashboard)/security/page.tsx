import type { Metadata } from "next";
import { Suspense } from "react";
import { Info, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { MfaPanel, type MfaFactorSummary } from "@/components/admin/MfaPanel";
import { requireAdminPage } from "@/lib/admin/auth";
import { adminCardClass } from "@/lib/admin/styles";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "الأمان",
  description:
    "إعدادات أمان حساب المدير: تفعيل أو تعطيل التحقق بخطوتين عبر تطبيق المصادقة.",
};

async function getVerifiedTotpFactors(): Promise<MfaFactorSummary[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error || !data) return [];
    return data.totp.map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name?.trim() || "تطبيق المصادقة",
      createdAtLabel: formatDateTime(factor.created_at),
    }));
  } catch {
    return [];
  }
}

async function SecurityContent() {
  const admin = await requireAdminPage();
  const factors = await getVerifiedTotpFactors();

  return (
    <div className="space-y-6">
      <header>
        <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
          <ShieldCheck className="size-4" aria-hidden="true" />
          حماية الحساب
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          الأمان
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          تحكّم في التحقق بخطوتين (2FA) لحساب المدير. عند التفعيل يُطلب رمز
          متغيّر كل 30 ثانية من تطبيق المصادقة بعد كلمة المرور، ما يحمي لوحة
          التحكم حتى لو تسرّبت كلمة المرور.
        </p>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="security-mfa-title" className={adminCardClass}>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="security-mfa-title"
                className="text-base font-extrabold text-foreground"
              >
                التحقق بخطوتين (تطبيق مصادقة)
              </h2>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                الحساب الحالي:{" "}
                <span dir="ltr" className="font-semibold text-foreground">
                  {admin.email}
                </span>
              </p>
            </div>
            <span
              className={
                factors.length > 0
                  ? "inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800"
                  : "inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-bold text-muted-foreground"
              }
            >
              <span
                aria-hidden="true"
                className={
                  factors.length > 0
                    ? "size-1.5 rounded-full bg-emerald-600"
                    : "size-1.5 rounded-full bg-muted-foreground/50"
                }
              />
              {factors.length > 0 ? "مفعّل" : "غير مفعّل"}
            </span>
          </div>

          <MfaPanel factors={factors} adminEmail={admin.email} />
        </section>

        <aside className="space-y-4">
          <div className={adminCardClass}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <Smartphone className="size-4 text-brand" aria-hidden="true" />
              كيف يعمل التحقق بخطوتين؟
            </h2>
            <ul className="mt-3 space-y-3 text-xs leading-6 text-muted-foreground">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    تطبيق مصادقة:
                  </span>{" "}
                  ثبّت Google Authenticator أو Authy أو أي تطبيق TOTP، ثم امسح
                  رمز QR من صفحة التفعيل.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    عند تسجيل الدخول:
                  </span>{" "}
                  أدخل البريد وكلمة المرور كالمعتاد، ثم الرمز المكوّن من 6 أرقام
                  من التطبيق.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    إن فقدت الهاتف:
                  </span>{" "}
                  استخدم المفتاح السري المحفوظ في مكان آمن على جهاز آخر، أو أعد
                  تعيين عامل التحقق من لوحة تحكم Supabase (Authentication ←
                  Users).
                </span>
              </li>
            </ul>
          </div>

          <div className={adminCardClass}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <KeyRound className="size-4 text-brand" aria-hidden="true" />
              ملاحظات أمنية
            </h2>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              تفعيل أو تعطيل التحقق بخطوتين يُسجَّل في سجل النشاط ويُرسل إشعار
              تيليجرام للمتجر. لا يمكن تعطيل العامل المفعّل إلا من جلسة أكملت
              خطوة التحقق (AAL2).
            </p>
            <p className="mt-3 flex items-start gap-1.5 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              لا تُشارك رمز QR أو المفتاح السري مع أي شخص. أي شخص يملكهما يستطيع
              توليد رموز الدخول لحسابك.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function AdminSecurityPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل إعدادات الأمان…" />}>
      <SecurityContent />
    </Suspense>
  );
}
