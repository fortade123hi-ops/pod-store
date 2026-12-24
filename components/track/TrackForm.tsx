"use client";

import Link from "next/link";
import {
  useActionState,
  useState,
  type ChangeEvent,
} from "react";
import {
  ArrowLeft,
  Clock,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  PackageSearch,
  Search,
  ShoppingBag,
  Truck,
  TriangleAlert,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import { formatDateTime, formatUSD } from "@/lib/format";
import {
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@/lib/orders/labels";
import { trackOrderAction } from "@/lib/track/actions";
import type {
  TrackField,
  TrackFieldErrors,
  TrackOrderResult,
  TrackedOrder,
} from "@/lib/track/types";
import { cn } from "@/lib/utils";

const FIELD_IDS: Record<TrackField, string> = {
  order_number: "track-order-number",
  phone: "track-phone",
};

const inputClass =
  "h-12 w-full rounded-2xl border border-border bg-background px-4 text-base text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

const labelClass = "mb-1.5 block text-sm font-bold text-foreground";
const hintClass = "mt-1.5 text-xs leading-5 text-muted-foreground";

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold leading-5 text-danger"
    >
      <TriangleAlert
        className="mt-0.5 size-3.5 shrink-0"
        aria-hidden="true"
      />
      {message}
    </p>
  );
}

function statusTone(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return "bg-warning/10 text-warning";
    case "cancelled":
      return "bg-danger/10 text-danger";
    case "delivered":
    case "confirmed":
      return "bg-brand-soft text-brand";
    default:
      return "bg-muted text-foreground";
  }
}

function TrackResultCard({ order }: { order: TrackedOrder }) {
  const isCancelled = order.status === "cancelled";
  const isDelivered = order.status === "delivered";

  const deliveryTitle = isCancelled
    ? "تم إلغاء هذا الطلب"
    : isDelivered
      ? "تم تسليم الطلب"
      : order.isAleppo
        ? "التوصيل المتوقع إلى حلب"
        : "التوصيل المتوقع";

  const deliveryBody = isCancelled
    ? "إذا كان لديك استفسار حول سبب الإلغاء أو ترغب بإنشاء طلب جديد، تواصل معنا وسنساعدك بكل سرور."
    : isDelivered
      ? "نأمل أن تنال قطعك إعجابك. يمكن إرجاع أو استبدال القطع الجاهزة خلال يوم واحد من الاستلام وفق الشروط، بينما لا يمكن إرجاع أو استبدال القطع المصممة خصيصاً. وإذا لاحظت أي عيب في الطباعة أو التصنيع فتواصل معنا خلال 48 ساعة من الاستلام مع صور توضّح المشكلة."
      : "خلال أسبوع (7 أيام) من تأكيد الطلب.";

  return (
    <article
      aria-label={`تفاصيل الطلب ${order.orderNumber}`}
      className="space-y-4"
    >
      <header className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand">نتيجة التتبّع</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight">
              طلب رقم{" "}
              <span dir="ltr" className="font-mono text-lg">
                {order.orderNumber}
              </span>
            </h2>
          </div>
          <span
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-bold",
              statusTone(order.status),
            )}
          >
            {ORDER_STATUS_LABELS[order.status]}
          </span>
        </div>

        <dl className="mt-5 grid gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl bg-muted/60 px-4 py-3">
            <dt className="text-xs text-muted-foreground">تاريخ الطلب</dt>
            <dd className="mt-1 text-sm font-bold">
              {formatDateTime(order.createdAt)}
            </dd>
          </div>
          <div className="rounded-2xl bg-muted/60 px-4 py-3">
            <dt className="text-xs text-muted-foreground">مدينة التوصيل</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-sm font-bold">
              <MapPin className="size-4 shrink-0 text-brand" aria-hidden="true" />
              <span className="line-clamp-1">{order.city}</span>
            </dd>
          </div>
          <div className="rounded-2xl bg-muted/60 px-4 py-3">
            <dt className="text-xs text-muted-foreground">إجمالي الطلب</dt>
            <dd dir="ltr" className="mt-1 text-sm font-extrabold tabular-nums">
              {formatUSD(order.totalCents)}
            </dd>
          </div>
        </dl>

        {order.trackingNumber ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand/20 bg-brand-soft/50 px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Truck className="size-4 shrink-0 text-brand" aria-hidden="true" />
              رقم الشحنة / التتبع
            </p>
            <p
              dir="ltr"
              className="select-all break-all text-start font-mono text-sm font-extrabold text-foreground"
            >
              {order.trackingNumber}
            </p>
          </div>
        ) : null}
      </header>

      <section
        aria-labelledby="track-delivery-title"
        className={cn(
          "rounded-3xl border p-5 sm:p-6",
          isCancelled
            ? "border-danger/20 bg-danger/5"
            : isDelivered
              ? "border-brand/20 bg-brand-soft/60"
              : "border-brand/20 bg-brand-soft/60",
        )}
      >
        <h2
          id="track-delivery-title"
          className="flex items-center gap-2 text-base font-extrabold"
        >
          {isCancelled ? (
            <Info className="size-5 text-danger" aria-hidden="true" />
          ) : (
            <Truck className="size-5 text-brand" aria-hidden="true" />
          )}
          {deliveryTitle}
        </h2>
        <p className="mt-2 text-sm leading-7 text-foreground/90">
          {deliveryBody}
        </p>
        {!isCancelled && !isDelivered && (
          <p className="mt-3 flex items-start gap-2 text-xs leading-6 text-muted-foreground">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            المدة تقديرية وتبدأ من لحظة تأكيد الطلب هاتفياً، وقد تتأخر قليلاً
            بسبب الأحوال الجوية أو أوضاع الطرق أو انقطاع الاتصال. يرجى إبقاء
            هاتفك متاحاً ليتواصل معك المندوب.
          </p>
        )}
      </section>

      <section
        aria-labelledby="track-items-title"
        className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="track-items-title"
            className="flex items-center gap-2 text-lg font-extrabold"
          >
            <ShoppingBag className="size-5 text-brand" aria-hidden="true" />
            ملخص القطع
          </h2>
          {order.itemCount > 0 && (
            <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">
              {order.itemCount} {order.itemCount === 1 ? "قطعة" : "قطع"}
            </span>
          )}
        </div>

        {order.items.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-muted/60 px-4 py-3 text-sm leading-7 text-muted-foreground">
            تفاصيل القطع غير متاحة حالياً لهذا الطلب. تواصل معنا إن احتجت أي
            توضيح حول محتوياته.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-3 py-4 first:pt-0 last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="mt-1 grid size-11 shrink-0 place-items-center rounded-2xl border border-border bg-muted"
                >
                  <span
                    className="size-5 rounded-full border border-black/10"
                    style={{ backgroundColor: item.colorHex }}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-sm font-bold leading-6">
                      {item.productTitle}
                    </h3>
                    {item.kind === "custom" && (
                      <span className="rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                        تصميم خاص
                      </span>
                    )}
                  </div>
                  <ul className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <li>{GARMENT_TYPE_LABELS[item.garmentType]}</li>
                    <li className="inline-flex items-center gap-1.5">
                      <span className="sr-only">اللون:</span>
                      {item.colorName}
                    </li>
                    <li>
                      المقاس:{" "}
                      <span dir="ltr" className="font-bold text-foreground">
                        {item.size}
                      </span>
                    </li>
                    <li>
                      الكمية:{" "}
                      <span className="font-bold tabular-nums text-foreground">
                        {item.quantity}
                      </span>
                    </li>
                  </ul>
                </div>
                <p
                  dir="ltr"
                  className="shrink-0 pt-0.5 text-sm font-extrabold tabular-nums"
                >
                  {formatUSD(item.lineTotalCents)}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm font-extrabold">إجمالي الطلب</span>
          <span dir="ltr" className="text-base font-extrabold tabular-nums">
            {formatUSD(order.totalCents)}
          </span>
        </div>
        <p className="mt-3 text-xs leading-6 text-muted-foreground">
          المبلغ يُدفع نقداً لمندوب التوصيل عند الاستلام. لتفاصيل أكثر عن
          الإرجاع والاستبدال راجع{" "}
          <Link
            href="/terms"
            className="font-semibold text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand"
          >
            الشروط والأحكام
          </Link>
          .
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/contact"
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          تواصل معنا
        </Link>
        <Link href="/shop" className={buttonVariants({ size: "md" })}>
          متابعة التسوق
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function TrackHelpCard() {
  return (
    <aside
      aria-labelledby="track-help-title"
      className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
        <PackageSearch className="size-6" aria-hidden="true" />
      </span>
      <h2
        id="track-help-title"
        className="mt-4 text-lg font-extrabold tracking-tight"
      >
        اطمئن على طلبك خطوة بخطوة
      </h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">
        أدخل رقم الطلب ورقم الهاتف نفسه الذي استخدمته عند الشراء لتظهر لك حالة
        الطلب وتفاصيل القطع والموعد المتوقع للتوصيل. لا نعرض أي بيانات إلا بعد
        مطابقة الرقمين.
      </p>

      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-brand/20 bg-brand-soft/60 p-4">
          <dt className="flex items-center gap-2 text-sm font-extrabold">
            <MapPin className="size-4 text-brand" aria-hidden="true" />
            مدينة التوصيل
          </dt>
          <dd className="mt-1.5 text-sm leading-7 text-muted-foreground">
            مدينة حلب فقط.
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-muted/50 p-4">
          <dt className="flex items-center gap-2 text-sm font-extrabold">
            <Truck className="size-4 text-brand" aria-hidden="true" />
            مدة التوصيل
          </dt>
          <dd className="mt-1.5 text-sm leading-7 text-muted-foreground">
            خلال <strong className="font-extrabold text-foreground">أسبوع (7 أيام)</strong>{" "}
            من تأكيد الطلب.
          </dd>
        </div>
      </dl>

      <ul className="mt-5 space-y-2.5 text-sm leading-7 text-muted-foreground">
        <li className="flex gap-2.5">
          <span
            aria-hidden="true"
            className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-brand-foreground"
          >
            ١
          </span>
          تجد رقم الطلب في صفحة تأكيد الطلب بعد الشراء.
        </li>
        <li className="flex gap-2.5">
          <span
            aria-hidden="true"
            className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-brand-foreground"
          >
            ٢
          </span>
          نتصل بك هاتفياً أو عبر واتساب لتأكيد الطلب قبل بدء التجهيز.
        </li>
        <li className="flex gap-2.5">
          <span
            aria-hidden="true"
            className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-brand-foreground"
          >
            ٣
          </span>
          حدّث حالة الطلب تلقائياً هنا كلما تقدم في التجهيز والتوصيل.
        </li>
      </ul>
    </aside>
  );
}

/**
 * Order tracking form + result. Posts to `trackOrderAction`, which verifies
 * the order number and phone server-side; validation and lookup errors are
 * shown inline without clearing what the customer typed.
 */
export function TrackForm() {
  const [values, setValues] = useState<Record<TrackField, string>>({
    order_number: "",
    phone: "",
  });
  const [edited, setEdited] = useState<Partial<Record<TrackField, boolean>>>(
    {},
  );
  const [state, formAction, isPending] = useActionState<
    TrackOrderResult | null,
    FormData
  >(trackOrderAction, null);

  // A new action result clears the "edited since result" flags so the fresh
  // result or error is visible; existing input values stay intact.
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    setEdited({});
  }

  const hasEdited = Object.keys(edited).length > 0;
  const fieldErrors: TrackFieldErrors | undefined =
    !hasEdited && state?.status === "error" ? state.fieldErrors : undefined;
  const showResult =
    !isPending && !hasEdited && state?.status === "success";
  const showError = !isPending && !hasEdited && state?.status === "error";

  function handleChange(
    field: TrackField,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const value = event.target.value;
    setValues((previous) => ({ ...previous, [field]: value }));
    setEdited((previous) => ({ ...previous, [field]: true }));
  }

  function describedBy(field: TrackField, hintId?: string): string | undefined {
    const error = fieldErrors?.[field];
    if (error) return `${FIELD_IDS[field]}-error`;
    return hintId;
  }

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-12 lg:items-start">
      <form
        action={formAction}
        noValidate
        aria-busy={isPending || undefined}
        onSubmit={() => setEdited({})}
        className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7 lg:col-span-5"
      >
        <h2 className="text-xl font-extrabold tracking-tight">
          ابحث عن طلبك
        </h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          أدخل رقم الطلب ورقم الهاتف المستخدم عند الطلب. الحقول المعلّمة بـ
          <span className="mx-1 text-danger" aria-hidden="true">
            *
          </span>
          مطلوبة.
        </p>

        {showError ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-2xl border border-danger/25 bg-red-50 p-4 text-sm font-semibold leading-7 text-red-800"
          >
            <TriangleAlert
              className="mt-1 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{state.message}</span>
          </div>
        ) : null}

        <div className="mt-5 space-y-5">
          <div>
            <label htmlFor={FIELD_IDS.order_number} className={labelClass}>
              رقم الطلب{" "}
              <span className="text-danger" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id={FIELD_IDS.order_number}
              name="order_number"
              type="text"
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ORD-261220-01005"
              required
              aria-required="true"
              maxLength={40}
              value={values.order_number}
              onChange={(event) => handleChange("order_number", event)}
              aria-invalid={fieldErrors?.order_number ? true : undefined}
              aria-describedby={describedBy(
                "order_number",
                `${FIELD_IDS.order_number}-hint`,
              )}
              className={cn(inputClass, "text-start font-mono")}
            />
            <FieldError
              id={`${FIELD_IDS.order_number}-error`}
              message={fieldErrors?.order_number}
            />
            <p id={`${FIELD_IDS.order_number}-hint`} className={hintClass}>
              يبدأ عادةً بـ ORD ويظهر في صفحة تأكيد الطلب.
            </p>
          </div>

          <div>
            <label htmlFor={FIELD_IDS.phone} className={labelClass}>
              رقم الهاتف{" "}
              <span className="text-danger" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id={FIELD_IDS.phone}
              name="phone"
              type="tel"
              dir="ltr"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+9639xxxxxxxx"
              required
              aria-required="true"
              maxLength={24}
              value={values.phone}
              onChange={(event) => handleChange("phone", event)}
              aria-invalid={fieldErrors?.phone ? true : undefined}
              aria-describedby={describedBy(
                "phone",
                `${FIELD_IDS.phone}-hint`,
              )}
              className={cn(inputClass, "text-start tabular-nums")}
            />
            <FieldError
              id={`${FIELD_IDS.phone}-error`}
              message={fieldErrors?.phone}
            />
            <p id={`${FIELD_IDS.phone}-hint`} className={hintClass}>
              الرقم نفسه الذي أدخلته عند الطلب، بصيغة 09xxxxxxxx أو
              +9639xxxxxxxx.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className={buttonVariants({
            size: "lg",
            className: "mt-6 w-full",
          })}
        >
          {isPending ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              جارٍ البحث…
            </>
          ) : (
            <>
              <Search className="size-5" aria-hidden="true" />
              تتبّع الطلب
            </>
          )}
        </button>

        <p className="mt-4 flex items-start gap-2 text-xs leading-6 text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          لأمان بياناتك، لا تظهر تفاصيل الطلب إلا بعد مطابقة رقم الطلب مع رقم
          الهاتف المسجّل عليه.
        </p>
      </form>

      <div className="min-w-0 lg:col-span-7" aria-live="polite">
        {isPending ? (
          <div
            role="status"
            className="flex flex-col items-center justify-center rounded-3xl border border-border bg-card p-10 text-center shadow-soft"
          >
            <Loader2
              className="size-8 animate-spin text-brand"
              aria-hidden="true"
            />
            <p className="mt-4 text-sm font-bold">جارٍ البحث عن طلبك…</p>
            <p className="mt-1.5 text-xs leading-6 text-muted-foreground">
              نطابق رقم الطلب مع رقم الهاتف المسجّل خلال لحظات.
            </p>
          </div>
        ) : showResult ? (
          <TrackResultCard order={state.order} />
        ) : (
          <TrackHelpCard />
        )}
      </div>
    </div>
  );
}
