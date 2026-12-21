"use client";

import { useActionState, useState } from "react";
import { Save, Wallet } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { updateSettingsAction } from "@/lib/admin/settings-actions";
import {
  adminCheckboxClass,
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { parseDecimalNumber, toLatinDigits } from "@/lib/admin/format";
import { formatSYP } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SettingsFormInitial = {
  store_name: string;
  syp_exchange_rate: string;
  shipping_fee: string;
  free_shipping_threshold: string;
  cod_enabled: boolean;
  sham_cash_enabled: boolean;
  sham_cash_deposit_percent: string;
  sham_cash_account_number: string;
  sham_cash_account_name: string;
  sham_cash_instructions: string;
  whatsapp_number: string;
  contact_email: string;
  contact_phone: string;
};

type SettingsFormProps = {
  initial: SettingsFormInitial;
};

/** Store settings form: exchange rate, shipping, COD and contact details. */
export function SettingsForm({ initial }: SettingsFormProps) {
  const [state, formAction, pending] = useActionState(
    updateSettingsAction,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [values, setValues] = useState<SettingsFormInitial>(initial);
  const [edited, setEdited] = useState<Record<string, boolean>>({});

  function update<K extends keyof SettingsFormInitial>(
    key: K,
    value: SettingsFormInitial[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setEdited((previous) => ({ ...previous, [key]: true }));
  }

  const hasEdited = Object.keys(edited).length > 0;
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !hasEdited;
  const showError = state.status === "error" && !hasEdited;

  const parsedRate = parseDecimalNumber(toLatinDigits(values.syp_exchange_rate), {
    min: 0,
    max: 10_000_000,
  });
  const validRate = parsedRate !== null && parsedRate > 1 ? parsedRate : null;

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setEdited({})}
      className="space-y-6"
    >
      {showSuccess ? (
        <AdminAlert variant="success">{state.message}</AdminAlert>
      ) : null}
      {showError ? (
        <AdminAlert variant="error">{state.message}</AdminAlert>
      ) : null}

      <fieldset className="space-y-4">
        <legend className="text-sm font-extrabold text-foreground">
          هوية المتجر
        </legend>
        <div>
          <label htmlFor="settings-store-name" className={adminLabelClass}>
            اسم المتجر
          </label>
          <input
            id="settings-store-name"
            name="store_name"
            type="text"
            required
            maxLength={80}
            placeholder="ستايلك"
            value={values.store_name}
            onChange={(event) => update("store_name", event.target.value)}
            aria-invalid={fieldErrors?.store_name ? true : undefined}
            aria-describedby={
              fieldErrors?.store_name ? "settings-store-name-error" : undefined
            }
            className={adminInputClass}
          />
          <AdminFieldError
            id="settings-store-name-error"
            message={fieldErrors?.store_name}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-border pt-6">
        <legend className="text-sm font-extrabold text-foreground">
          العملة وسعر الصرف
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-syp-rate" className={adminLabelClass}>
              سعر صرف الدولار مقابل الليرة السورية
            </label>
            <div className="relative">
              <input
                id="settings-syp-rate"
                name="syp_exchange_rate"
                type="text"
                dir="ltr"
                inputMode="decimal"
                required
                maxLength={12}
                placeholder="15000"
                value={values.syp_exchange_rate}
                onChange={(event) =>
                  update("syp_exchange_rate", event.target.value)
                }
                aria-invalid={fieldErrors?.syp_exchange_rate ? true : undefined}
                aria-describedby={
                  fieldErrors?.syp_exchange_rate
                    ? "settings-syp-rate-error"
                    : "settings-syp-rate-hint"
                }
                className={cn(adminInputClass, "pe-20 text-start tabular-nums")}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground"
              >
                ل.س / $
              </span>
            </div>
            <AdminFieldError
              id="settings-syp-rate-error"
              message={fieldErrors?.syp_exchange_rate}
            />
            <p id="settings-syp-rate-hint" className={adminHintClass}>
              عدد الليرات السورية لكل دولار واحد. تُستخدم لعرض الأسعار التقريبية
              بالليرة في المتجر.
              {validRate !== null ? (
                <span className="mt-1 block font-bold text-foreground">
                  مثال: سعر 15.00$ ≈ {formatSYP(1500, validRate)}
                </span>
              ) : null}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs leading-6 text-muted-foreground">
            <p className="font-bold text-foreground">كيف تُحسب الأسعار؟</p>
            <p className="mt-1">
              جميع الأسعار في قاعدة البيانات مخزّنة بالدولار الأمريكي (سنتات
              صحيحة). الليرة السورية تُستخدم للعرض التقريبي فقط، ولا تتأثر
              الطلبات المسجّلة سابقاً بتغيير سعر الصرف.
            </p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-border pt-6">
        <legend className="text-sm font-extrabold text-foreground">
          التوصيل والدفع
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-shipping-fee" className={adminLabelClass}>
              قيمة التوصيل (بالدولار)
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground"
              >
                $
              </span>
              <input
                id="settings-shipping-fee"
                name="shipping_fee"
                type="text"
                dir="ltr"
                inputMode="decimal"
                required
                maxLength={10}
                placeholder="5.00"
                value={values.shipping_fee}
                onChange={(event) => update("shipping_fee", event.target.value)}
                aria-invalid={fieldErrors?.shipping_fee ? true : undefined}
                aria-describedby={
                  fieldErrors?.shipping_fee
                    ? "settings-shipping-fee-error"
                    : "settings-shipping-fee-hint"
                }
                className={cn(adminInputClass, "ps-8 text-start tabular-nums")}
              />
            </div>
            <AdminFieldError
              id="settings-shipping-fee-error"
              message={fieldErrors?.shipping_fee}
            />
            <p id="settings-shipping-fee-hint" className={adminHintClass}>
              تُضاف إلى كل طلب ما لم يتجاوز إجمالي السلة حدّ التوصيل المجاني.
              أدخل 0 لجعل التوصيل مجانياً دائماً.
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-free-shipping"
              className={adminLabelClass}
            >
              حدّ التوصيل المجاني (بالدولار، اختياري)
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground"
              >
                $
              </span>
              <input
                id="settings-free-shipping"
                name="free_shipping_threshold"
                type="text"
                dir="ltr"
                inputMode="decimal"
                maxLength={10}
                placeholder="50.00"
                value={values.free_shipping_threshold}
                onChange={(event) =>
                  update("free_shipping_threshold", event.target.value)
                }
                aria-invalid={
                  fieldErrors?.free_shipping_threshold ? true : undefined
                }
                aria-describedby={
                  fieldErrors?.free_shipping_threshold
                    ? "settings-free-shipping-error"
                    : "settings-free-shipping-hint"
                }
                className={cn(adminInputClass, "ps-8 text-start tabular-nums")}
              />
            </div>
            <AdminFieldError
              id="settings-free-shipping-error"
              message={fieldErrors?.free_shipping_threshold}
            />
            <p id="settings-free-shipping-hint" className={adminHintClass}>
              اتركه فارغاً لتعطيل التوصيل المجاني. عند بلوغ إجمالي السلة هذه
              القيمة يصبح التوصيل مجانياً.
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 transition-colors hover:bg-muted/40">
          <input
            type="checkbox"
            name="cod_enabled"
            checked={values.cod_enabled}
            onChange={(event) => update("cod_enabled", event.target.checked)}
            className={cn(adminCheckboxClass, "mt-0.5")}
          />
          <span>
            <span className="block text-sm font-bold text-foreground">
              تفعيل الدفع عند الاستلام (COD)
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              يسمح للعملاء بإتمام الطلب والدفع نقداً عند التوصيل. عند الإلغاء
              يُعطَّل إتمام الطلبات من المتجر ما لم تكن طريقة دفع أخرى مفعّلة.
            </span>
          </span>
        </label>

        <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-brand" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-foreground">
              شام كاش (عربون مقدّم + الباقي عند الاستلام)
            </h3>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 transition-colors hover:bg-muted/40">
            <input
              type="checkbox"
              name="sham_cash_enabled"
              checked={values.sham_cash_enabled}
              onChange={(event) =>
                update("sham_cash_enabled", event.target.checked)
              }
              className={cn(adminCheckboxClass, "mt-0.5")}
            />
            <span>
              <span className="block text-sm font-bold text-foreground">
                تفعيل الدفع عبر شام كاش
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                يتطلب إدخال رقم الحساب واسم المستلم أدناه. لا تظهر الطريقة
                للعملاء قبل استكمال البيانات.
              </span>
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-sham-cash-percent"
                className={adminLabelClass}
              >
                نسبة العربون المقدّم (%)
              </label>
              <input
                id="settings-sham-cash-percent"
                name="sham_cash_deposit_percent"
                type="text"
                dir="ltr"
                inputMode="numeric"
                required
                maxLength={3}
                placeholder="20"
                value={values.sham_cash_deposit_percent}
                onChange={(event) =>
                  update("sham_cash_deposit_percent", event.target.value)
                }
                aria-invalid={
                  fieldErrors?.sham_cash_deposit_percent ? true : undefined
                }
                aria-describedby={
                  fieldErrors?.sham_cash_deposit_percent
                    ? "settings-sham-cash-percent-error"
                    : "settings-sham-cash-percent-hint"
                }
                className={cn(adminInputClass, "text-start tabular-nums")}
              />
              <AdminFieldError
                id="settings-sham-cash-percent-error"
                message={fieldErrors?.sham_cash_deposit_percent}
              />
              <p
                id="settings-sham-cash-percent-hint"
                className={adminHintClass}
              >
                يُدفع هذا الجزء من إجمالي الطلب عبر شام كاش قبل التجهيز،
                والباقي نقداً عند الاستلام. القيمة بين 1 و100.
              </p>
            </div>

            <div>
              <label
                htmlFor="settings-sham-cash-number"
                className={adminLabelClass}
              >
                رقم حساب / محفظة شام كاش
              </label>
              <input
                id="settings-sham-cash-number"
                name="sham_cash_account_number"
                type="text"
                dir="ltr"
                maxLength={60}
                placeholder="مثال: 09xxxxxxxx"
                value={values.sham_cash_account_number}
                onChange={(event) =>
                  update("sham_cash_account_number", event.target.value)
                }
                aria-invalid={
                  fieldErrors?.sham_cash_account_number ? true : undefined
                }
                aria-describedby={
                  fieldErrors?.sham_cash_account_number
                    ? "settings-sham-cash-number-error"
                    : undefined
                }
                className={cn(adminInputClass, "text-start")}
              />
              <AdminFieldError
                id="settings-sham-cash-number-error"
                message={fieldErrors?.sham_cash_account_number}
              />
            </div>

            <div>
              <label
                htmlFor="settings-sham-cash-name"
                className={adminLabelClass}
              >
                اسم المستلم في شام كاش
              </label>
              <input
                id="settings-sham-cash-name"
                name="sham_cash_account_name"
                type="text"
                maxLength={100}
                placeholder="الاسم الظاهر على الحساب"
                value={values.sham_cash_account_name}
                onChange={(event) =>
                  update("sham_cash_account_name", event.target.value)
                }
                aria-invalid={
                  fieldErrors?.sham_cash_account_name ? true : undefined
                }
                aria-describedby={
                  fieldErrors?.sham_cash_account_name
                    ? "settings-sham-cash-name-error"
                    : undefined
                }
                className={adminInputClass}
              />
              <AdminFieldError
                id="settings-sham-cash-name-error"
                message={fieldErrors?.sham_cash_account_name}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-sham-cash-instructions"
              className={adminLabelClass}
            >
              تعليمات تظهر للعميل في صفحتي الدفع والتأكيد (اختياري)
            </label>
            <textarea
              id="settings-sham-cash-instructions"
              name="sham_cash_instructions"
              rows={3}
              maxLength={500}
              placeholder="حوّل مبلغ العربون عبر تطبيق شام كاش إلى رقم الحساب أدناه، ثم أرسل لنا رقم عملية التحويل…"
              value={values.sham_cash_instructions}
              onChange={(event) =>
                update("sham_cash_instructions", event.target.value)
              }
              aria-invalid={fieldErrors?.sham_cash_instructions ? true : undefined}
              aria-describedby={
                fieldErrors?.sham_cash_instructions
                  ? "settings-sham-cash-instructions-error"
                  : "settings-sham-cash-instructions-hint"
              }
              className={cn(adminInputClass, "resize-y py-3 leading-7")}
            />
            <AdminFieldError
              id="settings-sham-cash-instructions-error"
              message={fieldErrors?.sham_cash_instructions}
            />
            <p id="settings-sham-cash-instructions-hint" className={adminHintClass}>
              إن تُركت فارغة تُستخدم التعليمات الافتراضية. اذكر خطوات التحويل
              ورقم العملية المطلوب.
            </p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-border pt-6">
        <legend className="text-sm font-extrabold text-foreground">
          التواصل
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-whatsapp" className={adminLabelClass}>
              رقم واتساب المتجر
            </label>
            <input
              id="settings-whatsapp"
              name="whatsapp_number"
              type="text"
              dir="ltr"
              inputMode="tel"
              maxLength={20}
              placeholder="9639xxxxxxxx"
              value={values.whatsapp_number}
              onChange={(event) => update("whatsapp_number", event.target.value)}
              aria-invalid={fieldErrors?.whatsapp_number ? true : undefined}
              aria-describedby={
                fieldErrors?.whatsapp_number
                  ? "settings-whatsapp-error"
                  : "settings-whatsapp-hint"
              }
              className={cn(adminInputClass, "text-start")}
            />
            <AdminFieldError
              id="settings-whatsapp-error"
              message={fieldErrors?.whatsapp_number}
            />
            <p id="settings-whatsapp-hint" className={adminHintClass}>
              أرقام فقط مع رمز الدولة (مثال: 9639xxxxxxxx). يُستخدم في زر
              الواتساب وروابط التواصل في المتجر.
            </p>
          </div>

          <div>
            <label htmlFor="settings-email" className={adminLabelClass}>
              البريد الإلكتروني (اختياري)
            </label>
            <input
              id="settings-email"
              name="contact_email"
              type="email"
              dir="ltr"
              maxLength={120}
              placeholder="hello@example.com"
              value={values.contact_email}
              onChange={(event) => update("contact_email", event.target.value)}
              aria-invalid={fieldErrors?.contact_email ? true : undefined}
              aria-describedby={
                fieldErrors?.contact_email ? "settings-email-error" : undefined
              }
              className={cn(adminInputClass, "text-start")}
            />
            <AdminFieldError
              id="settings-email-error"
              message={fieldErrors?.contact_email}
            />
          </div>

          <div>
            <label htmlFor="settings-phone" className={adminLabelClass}>
              رقم الهاتف (اختياري)
            </label>
            <input
              id="settings-phone"
              name="contact_phone"
              type="text"
              dir="ltr"
              inputMode="tel"
              maxLength={30}
              placeholder="+963 9xx xxx xxx"
              value={values.contact_phone}
              onChange={(event) => update("contact_phone", event.target.value)}
              aria-invalid={fieldErrors?.contact_phone ? true : undefined}
              aria-describedby={
                fieldErrors?.contact_phone ? "settings-phone-error" : undefined
              }
              className={cn(adminInputClass, "text-start")}
            />
            <AdminFieldError
              id="settings-phone-error"
              message={fieldErrors?.contact_phone}
            />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ حفظ الإعدادات…"
        >
          <Save className="size-4" aria-hidden="true" />
          حفظ الإعدادات
        </AdminSubmitButton>
        <p className="text-xs leading-6 text-muted-foreground">
          تنعكس التغييرات على واجهة المتجر مباشرةً بعد الحفظ.
        </p>
      </div>
    </form>
  );
}
