import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleDollarSign, Info, Settings, Truck } from "lucide-react";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import {
  SettingsForm,
  type SettingsFormInitial,
} from "@/components/admin/SettingsForm";
import { requireAdminPage } from "@/lib/admin/auth";
import { centsToUsdInput } from "@/lib/admin/format";
import { getAdminSettings } from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";
import { SITE_NAME } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "إعدادات المتجر",
  description:
    "تحديث سعر صرف الدولار مقابل الليرة السورية وقيمة التوصيل وحدّ التوصيل المجاني وطرق الدفع ورقم واتساب المتجر.",
};

const DEFAULT_SYP_RATE = "15000";

async function SettingsContent() {
  await requireAdminPage();
  const settings = await getAdminSettings();

  const initial: SettingsFormInitial = {
    store_name: settings?.store_name ?? SITE_NAME,
    syp_exchange_rate: settings
      ? String(settings.syp_exchange_rate)
      : DEFAULT_SYP_RATE,
    shipping_fee: centsToUsdInput(settings?.shipping_fee ?? 0),
    free_shipping_threshold: centsToUsdInput(
      settings?.free_shipping_threshold ?? null,
    ),
    cod_enabled: settings?.cod_enabled ?? true,
    sham_cash_enabled: settings?.sham_cash_enabled ?? false,
    sham_cash_deposit_percent: String(
      settings?.sham_cash_deposit_percent ?? 20,
    ),
    sham_cash_account_number: settings?.sham_cash_account_number ?? "",
    sham_cash_account_name: settings?.sham_cash_account_name ?? "",
    sham_cash_instructions: settings?.sham_cash_instructions ?? "",
    whatsapp_number: settings?.whatsapp_number ?? "",
    contact_email: settings?.contact_email ?? "",
    contact_phone: settings?.contact_phone ?? "",
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
          <Settings className="size-4" aria-hidden="true" />
          الإعدادات العامة
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          إعدادات المتجر
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          تحكّم في سعر صرف الدولار مقابل الليرة السورية، وقيمة التوصيل وحدّ
          التوصيل المجاني، وطرق الدفع (الدفع عند الاستلام وشام كاش)، ورقم واتساب
          المتجر وبيانات التواصل.
        </p>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-labelledby="settings-form-title"
          className={adminCardClass}
        >
          <h2
            id="settings-form-title"
            className="mb-5 text-base font-extrabold text-foreground"
          >
            الإعدادات الحالية
          </h2>
          <SettingsForm initial={initial} />
        </section>

        <aside className="space-y-4">
          <div className={adminCardClass}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <CircleDollarSign
                className="size-4 text-brand"
                aria-hidden="true"
              />
              أين تظهر هذه الإعدادات؟
            </h2>
            <ul className="mt-3 space-y-3 text-xs leading-6 text-muted-foreground">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    سعر الصرف:
                  </span>{" "}
                  يُستخدم لعرض الأسعار التقريبية بالليرة السورية بجانب أسعار
                  الدولار في المتجر وصفحات المنتجات وسلة الشراء.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    التوصيل والحد المجاني:
                  </span>{" "}
                  تُحسب قيمة التوصيل تلقائياً عند إتمام الطلب، ويصبح مجانياً عند
                  بلوغ إجمالي السلة الحد المحدد.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    طرق الدفع:
                  </span>{" "}
                  يمكن تفعيل الدفع عند الاستلام و/أو شام كاش. في شام كاش يُدفع
                  العربون المحدد مسبقاً عبر الحساب المُدخل، والباقي نقداً عند
                  الاستلام.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>
                  <span className="font-bold text-foreground">
                    رقم واتساب:
                  </span>{" "}
                  يظهر في زر التواصل العائم وفي صفحة «تواصل معنا» وروابط الطلبات.
                </span>
              </li>
            </ul>
          </div>

          <div className={adminCardClass}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <Truck className="size-4 text-brand" aria-hidden="true" />
              ملاحظة حول الحفظ
            </h2>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              بعد الحفظ تُحدَّث واجهة المتجر تلقائياً. قد تستغرق بعض الصفحات
              المخزّنة مؤقتاً طلب تحديث واحداً إضافياً قبل ظهور القيم الجديدة.
            </p>
            {settings ? (
              <p className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
                آخر تحديث للإعدادات: {formatDateTime(settings.updated_at)}
              </p>
            ) : (
              <p className="mt-3 flex items-start gap-1.5 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                لم يتم العثور على صف الإعدادات بعد؛ سيتم إنشاؤه تلقائياً عند أول
                حفظ.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل الإعدادات…" />}>
      <SettingsContent />
    </Suspense>
  );
}
