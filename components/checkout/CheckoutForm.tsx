"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  ArrowRight,
  Banknote,
  Check,
  Loader2,
  Lock,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { CartSkeleton } from "@/components/cart/CartSkeleton";
import { EmptyCart } from "@/components/cart/EmptyCart";
import { TotalsBreakdown } from "@/components/cart/TotalsBreakdown";
import { ProductPlaceholder } from "@/components/catalog/ProductPlaceholder";
import { buttonVariants } from "@/components/ui/button";
import { getAnalyticsIds, trackEvent } from "@/lib/analytics/client";
import { clearCart, useCartItems } from "@/lib/cart/store";
import { getCartTotals } from "@/lib/cart/totals";
import type { CartItem } from "@/lib/cart/types";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import { displaySypRate } from "@/lib/catalog/selectors";
import type { StoreSettings } from "@/lib/catalog/types";
import { placeOrderAction } from "@/lib/checkout/actions";
import { serializeCheckoutLines } from "@/lib/checkout/lines";
import {
  buildReceiptCustomer,
  buildReceiptItems,
  saveReceipt,
} from "@/lib/checkout/receipt";
import {
  DEFAULT_SHAM_CASH_DEPOSIT_PERCENT,
  calculateShamCashSplit,
} from "@/lib/checkout/sham-cash";
import type {
  CheckoutField,
  CheckoutProviderOption,
  PlaceOrderActionResult,
} from "@/lib/checkout/types";
import {
  ALEPPO_ONLY_DELIVERY_MESSAGE,
  getSupportWhatsAppUrl,
} from "@/lib/constants";
import { formatSYP, formatUSD } from "@/lib/format";
import { useIsClient } from "@/lib/hooks/useIsClient";
import { cn } from "@/lib/utils";

export type { CheckoutProviderOption };

type CheckoutFormProps = {
  /** `null` when `store_settings` has no row yet. */
  settings: StoreSettings | null;
  /** Payment providers enabled by the store settings (serialisable). */
  providers: CheckoutProviderOption[];
};

type FormValues = {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  payment_reference: string;
};

const EMPTY_VALUES: FormValues = {
  name: "",
  phone: "",
  city: "",
  address: "",
  notes: "",
  payment_reference: "",
};

const FIELD_IDS: Record<CheckoutField, string> = {
  name: "checkout-name",
  phone: "checkout-phone",
  city: "checkout-city",
  address: "checkout-address",
  notes: "checkout-notes",
  payment_reference: "checkout-payment-reference",
};

const inputClass =
  "w-full rounded-2xl border border-border bg-background px-4 text-base text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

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

function CheckoutItemThumb({ item }: { item: CartItem }) {
  const imageUrl = item.kind === "ready_made" ? item.imageUrl : item.previewUrl;
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt=""
        fill
        sizes="64px"
        className="object-cover"
        // Custom design previews are inline data URLs (private bucket), which
        // the Next.js image optimizer cannot fetch.
        unoptimized={imageUrl.startsWith("data:")}
      />
    );
  }
  return (
    <ProductPlaceholder
      title={item.title}
      garmentType={item.garmentType}
      colorHex={item.colorHex}
      colorName={item.colorName}
      showCaption={false}
    />
  );
}

/**
 * COD checkout form: customer fields, payment method choice and a live order
 * summary. Submits the cart lines + form to `placeOrderAction`; on success the
 * browser saves the receipt, clears the cart and opens the confirmation page.
 */
export function CheckoutForm({ settings, providers }: CheckoutFormProps) {
  const router = useRouter();
  const isClient = useIsClient();
  const items = useCartItems();
  // Anonymous ids for server-side `order_placed` attribution. Read lazily on
  // the client; the form only renders once `isClient` is true, so the hidden
  // inputs never cause a hydration mismatch.
  const [analyticsIds] = useState(() => getAnalyticsIds());

  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [edited, setEdited] = useState<
    Partial<Record<CheckoutField, boolean>>
  >({});
  const [paymentMethod, setPaymentMethod] = useState<string>(
    providers[0]?.id ?? "",
  );
  const [state, formAction, isPending] = useActionState<
    PlaceOrderActionResult | null,
    FormData
  >(submitOrder, null);

  // Snapshot of the cart at the moment the order was submitted (the cart is
  // cleared right after success, so the receipt must be built from this).
  const submittedItemsRef = useRef<CartItem[] | null>(null);
  const itemsRef = useRef<CartItem[]>(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // On success: persist the receipt, empty the cart and move to confirmation.
  // The ref guards against re-running (e.g. Strict Mode double effects).
  const handledSuccessRef = useRef(false);
  useEffect(() => {
    if (!state || state.status !== "success" || handledSuccessRef.current) {
      return;
    }
    handledSuccessRef.current = true;

    const snapshot = submittedItemsRef.current ?? itemsRef.current;
    saveReceipt(
      state.order,
      buildReceiptCustomer(state.customer),
      buildReceiptItems(snapshot),
    );
    clearCart();

    const target = state.redirectTo;
    if (target.startsWith("/")) {
      router.replace(target);
    } else {
      window.location.assign(target);
    }
  }, [state, router]);

  const linesJson = useMemo(() => serializeCheckoutLines(items), [items]);

  // Funnel step: the checkout form became visible with at least one item.
  // Recorded once per checkout visit (not on every cart/field change).
  const canBeginCheckout =
    isClient &&
    settings !== null &&
    providers.length > 0 &&
    items.length > 0 &&
    state?.status !== "success";
  const beginCheckoutTrackedRef = useRef(false);
  useEffect(() => {
    if (!canBeginCheckout || beginCheckoutTrackedRef.current) return;
    beginCheckoutTrackedRef.current = true;
    const valueCents = items.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );
    const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
    trackEvent("begin_checkout", {
      valueCents: Math.min(10_000_000, Math.max(0, Math.round(valueCents))),
      quantity: Math.min(1000, Math.max(1, Math.round(quantity))),
    });
  }, [canBeginCheckout, items]);

  const sypRate = displaySypRate(settings);
  const totals = getCartTotals(items, settings);
  const whatsappUrl = getSupportWhatsAppUrl(
    settings,
    "مرحباً! أحتاج مساعدة لإتمام طلبي في ستايلك.",
  );

  function handleChange(
    field: CheckoutField,
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const value = event.target.value;
    setValues((previous) => ({ ...previous, [field]: value }));
    setEdited((previous) => ({ ...previous, [field]: true }));
  }

  function fieldError(field: CheckoutField): string | undefined {
    if (!state || state.status !== "error") return undefined;
    if (edited[field]) return undefined;
    return state.fieldErrors?.[field];
  }

  async function submitOrder(
    _previous: PlaceOrderActionResult | null,
    formData: FormData,
  ): Promise<PlaceOrderActionResult> {
    submittedItemsRef.current = itemsRef.current;
    setEdited({});
    return placeOrderAction(formData);
  }

  /* ---------------- non-form states ---------------- */

  if (!isClient || state?.status === "success") {
    const succeeded = state?.status === "success";
    return (
      <div role="status" aria-live="polite">
        <span className="sr-only">
          {succeeded
            ? "تم إنشاء طلبك، جارٍ تحويلك إلى صفحة التأكيد…"
            : "جارٍ تحميل نموذج إتمام الطلب…"}
        </span>
        <CartSkeleton />
      </div>
    );
  }

  if (settings === null) {
    return (
      <NoticeCard
        title="المتجر غير جاهز لاستقبال الطلبات بعد"
        description="لم نتمكن من تحميل إعدادات المتجر، لذلك لا يمكن إتمام الطلب من الموقع حالياً. يرجى المحاولة بعد قليل أو التواصل معنا."
        whatsappUrl={whatsappUrl}
      />
    );
  }

  if (providers.length === 0) {
    return (
      <NoticeCard
        title="لا تتوفر طريقة دفع مفعّلة حالياً"
        description="لا تتوفر حالياً أي طريقة دفع مفعّلة على الموقع. يمكنك التواصل معنا عبر واتساب لإتمام طلبك، أو العودة إلى السلة."
        whatsappUrl={whatsappUrl}
      />
    );
  }

  if (items.length === 0) {
    return <EmptyCart />;
  }

  const activeProvider =
    providers.find((provider) => provider.id === paymentMethod) ??
    providers[0];
  const formError = state?.status === "error" ? state.message : null;
  const nameError = fieldError("name");
  const phoneError = fieldError("phone");
  const cityError = fieldError("city");
  const addressError = fieldError("address");
  const notesError = fieldError("notes");
  const referenceError = fieldError("payment_reference");
  const isShamCash = activeProvider.id === "sham_cash";
  const depositPercent =
    activeProvider.depositPercent ?? DEFAULT_SHAM_CASH_DEPOSIT_PERCENT;
  const shamCashSplit = isShamCash
    ? calculateShamCashSplit(totals.totalCents, depositPercent)
    : null;

  return (
    <form
      action={formAction}
      noValidate
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
    >
      <input type="hidden" name="lines" value={linesJson} />
      {analyticsIds ? (
        <>
          <input
            type="hidden"
            name="analytics_visitor_id"
            value={analyticsIds.visitorId}
          />
          <input
            type="hidden"
            name="analytics_session_id"
            value={analyticsIds.sessionId}
          />
        </>
      ) : null}

      <div className="min-w-0 space-y-6">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-3xl border border-danger/30 bg-danger/5 px-4 py-3.5 text-sm font-semibold leading-7 text-danger"
          >
            <TriangleAlert
              className="mt-1 size-5 shrink-0"
              aria-hidden="true"
            />
            <p>{formError}</p>
          </div>
        )}

        <section
          aria-labelledby="checkout-delivery-title"
          className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-2xl bg-brand-soft text-sm font-extrabold text-brand"
            >
              ١
            </span>
            <div>
              <h2
                id="checkout-delivery-title"
                className="text-lg font-extrabold"
              >
                بيانات التوصيل
              </h2>
              <p className="text-xs leading-5 text-muted-foreground">
                سنستخدم هذه البيانات لتأكيد الطلب وتوصيله إليك.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-1">
              <label
                htmlFor={FIELD_IDS.name}
                className="mb-1.5 block text-sm font-bold"
              >
                الاسم الكامل{" "}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (مطلوب)</span>
              </label>
              <input
                id={FIELD_IDS.name}
                name="name"
                type="text"
                autoComplete="name"
                placeholder="مثال: أحمد محمد"
                value={values.name}
                onChange={(event) => handleChange("name", event)}
                required
                aria-required="true"
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? `${FIELD_IDS.name}-error` : undefined}
                className={cn(inputClass, "h-12")}
              />
              <FieldError
                id={`${FIELD_IDS.name}-error`}
                message={nameError}
              />
            </div>

            <div className="sm:col-span-1">
              <label
                htmlFor={FIELD_IDS.phone}
                className="mb-1.5 block text-sm font-bold"
              >
                رقم الهاتف{" "}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (مطلوب)</span>
              </label>
              <input
                id={FIELD_IDS.phone}
                name="phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+963 9xx xxx xxx"
                value={values.phone}
                onChange={(event) => handleChange("phone", event)}
                required
                aria-required="true"
                aria-invalid={phoneError ? true : undefined}
                aria-describedby={
                  phoneError ? `${FIELD_IDS.phone}-error` : undefined
                }
                className={cn(inputClass, "h-12 text-start tabular-nums")}
              />
              <FieldError
                id={`${FIELD_IDS.phone}-error`}
                message={phoneError}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={FIELD_IDS.city}
                className="mb-1.5 block text-sm font-bold"
              >
                المدينة{" "}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (مطلوب)</span>
              </label>
              <input
                id={FIELD_IDS.city}
                name="city"
                type="text"
                autoComplete="address-level2"
                placeholder="حلب"
                value={values.city}
                onChange={(event) => handleChange("city", event)}
                required
                aria-required="true"
                aria-invalid={cityError ? true : undefined}
                aria-describedby={
                  cityError
                    ? `${FIELD_IDS.city}-error`
                    : `${FIELD_IDS.city}-hint`
                }
                className={cn(inputClass, "h-12")}
              />
              {cityError ? (
                <FieldError
                  id={`${FIELD_IDS.city}-error`}
                  message={cityError}
                />
              ) : (
                <p
                  id={`${FIELD_IDS.city}-hint`}
                  className="mt-1.5 text-xs leading-5 text-muted-foreground"
                >
                  {ALEPPO_ONLY_DELIVERY_MESSAGE}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={FIELD_IDS.address}
                className="mb-1.5 block text-sm font-bold"
              >
                عنوان التوصيل التفصيلي{" "}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (مطلوب)</span>
              </label>
              <textarea
                id={FIELD_IDS.address}
                name="address"
                rows={3}
                autoComplete="street-address"
                placeholder="الحي، الشارع، رقم البناء، أقرب نقطة دالة…"
                value={values.address}
                onChange={(event) => handleChange("address", event)}
                required
                aria-required="true"
                aria-invalid={addressError ? true : undefined}
                aria-describedby={
                  addressError ? `${FIELD_IDS.address}-error` : undefined
                }
                className={cn(inputClass, "resize-y py-3 leading-7")}
              />
              <FieldError
                id={`${FIELD_IDS.address}-error`}
                message={addressError}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={FIELD_IDS.notes}
                className="mb-1.5 block text-sm font-bold"
              >
                ملاحظات إضافية{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (اختياري)
                </span>
              </label>
              <textarea
                id={FIELD_IDS.notes}
                name="notes"
                rows={2}
                placeholder="أي تعليمات للتوصيل أو ملاحظات حول الطلب…"
                value={values.notes}
                onChange={(event) => handleChange("notes", event)}
                aria-invalid={notesError ? true : undefined}
                aria-describedby={
                  notesError ? `${FIELD_IDS.notes}-error` : undefined
                }
                className={cn(inputClass, "resize-y py-3 leading-7")}
              />
              <FieldError
                id={`${FIELD_IDS.notes}-error`}
                message={notesError}
              />
            </div>
          </div>
        </section>

        <section
          aria-labelledby="checkout-payment-title"
          className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-2xl bg-brand-soft text-sm font-extrabold text-brand"
            >
              ٢
            </span>
            <div>
              <h2
                id="checkout-payment-title"
                className="text-lg font-extrabold"
              >
                طريقة الدفع
              </h2>
              <p className="text-xs leading-5 text-muted-foreground">
                اختر الطريقة الأنسب لك لإتمام الطلب.
              </p>
            </div>
          </div>

          <fieldset className="mt-5">
            <legend className="sr-only">اختر طريقة الدفع</legend>
            <div className="space-y-2.5">
              {providers.map((provider) => {
                const checked = provider.id === activeProvider.id;
                return (
                  <label
                    key={provider.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition-colors",
                      checked
                        ? "border-brand bg-brand-soft/60"
                        : "border-border bg-background hover:border-foreground/30",
                    )}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value={provider.id}
                      checked={checked}
                      onChange={() => setPaymentMethod(provider.id)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                        checked
                          ? "border-brand bg-brand text-brand-foreground"
                          : "border-border bg-background",
                      )}
                    >
                      {checked && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-extrabold">
                        {provider.id === "sham_cash" ? (
                          <Wallet
                            className="size-4 text-brand"
                            aria-hidden="true"
                          />
                        ) : (
                          <Banknote
                            className="size-4 text-brand"
                            aria-hidden="true"
                          />
                        )}
                        {provider.label}
                      </span>
                      <span className="mt-1 block text-xs leading-6 text-muted-foreground">
                        {provider.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {isShamCash && shamCashSplit && (
            <div className="mt-5 space-y-4 rounded-2xl border border-brand/20 bg-brand-soft/40 p-4 sm:p-5">
              <div>
                <h3 className="text-sm font-extrabold">
                  تفاصيل الدفع عبر شام كاش
                </h3>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  {activeProvider.instructions ??
                    "حوّل مبلغ العربون عبر تطبيق شام كاش إلى رقم الحساب أدناه، ثم أدخل رقم عملية التحويل إن توفّر. سنتواصل معك لتأكيد استلام العربون قبل بدء التجهيز."}
                </p>
              </div>

              <dl className="grid gap-2 rounded-xl bg-background/70 p-3.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    العربون المطلوب الآن ({depositPercent}%)
                  </dt>
                  <dd className="text-end">
                    <span dir="ltr" className="font-extrabold tabular-nums">
                      {formatUSD(shamCashSplit.depositCents)}
                    </span>
                    {sypRate != null && (
                      <span className="block text-[11px] text-muted-foreground">
                        ≈ {formatSYP(shamCashSplit.depositCents, sypRate)}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    الباقي نقداً عند الاستلام
                  </dt>
                  <dd className="text-end">
                    <span dir="ltr" className="font-bold tabular-nums">
                      {formatUSD(shamCashSplit.remainingCents)}
                    </span>
                    {sypRate != null && (
                      <span className="block text-[11px] text-muted-foreground">
                        ≈ {formatSYP(shamCashSplit.remainingCents, sypRate)}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    رقم حساب شام كاش
                  </dt>
                  <dd
                    dir="ltr"
                    className="mt-0.5 break-all font-mono text-base font-extrabold tabular-nums text-start"
                  >
                    {activeProvider.accountNumber ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    اسم المستلم
                  </dt>
                  <dd className="mt-0.5 font-bold">
                    {activeProvider.accountName ?? "—"}
                  </dd>
                </div>
              </dl>

              <div>
                <label
                  htmlFor={FIELD_IDS.payment_reference}
                  className="mb-1.5 block text-sm font-bold"
                >
                  رقم عملية التحويل{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (اختياري)
                  </span>
                </label>
                <input
                  id={FIELD_IDS.payment_reference}
                  name="payment_reference"
                  type="text"
                  dir="ltr"
                  maxLength={100}
                  placeholder="مثال: 123456789"
                  value={values.payment_reference}
                  onChange={(event) =>
                    handleChange("payment_reference", event)
                  }
                  aria-invalid={referenceError ? true : undefined}
                  aria-describedby={
                    referenceError
                      ? `${FIELD_IDS.payment_reference}-error`
                      : undefined
                  }
                  className={cn(inputClass, "h-12 text-start tabular-nums")}
                />
                <FieldError
                  id={`${FIELD_IDS.payment_reference}-error`}
                  message={referenceError}
                />
                <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                  إن لم يتوفر رقم العملية الآن يمكنك إرساله لنا لاحقاً عبر
                  واتساب بعد التحويل.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      <aside
        aria-labelledby="checkout-summary-title"
        className="min-w-0 lg:sticky lg:top-24"
      >
        <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
          <h2 id="checkout-summary-title" className="text-lg font-extrabold">
            ملخص الطلب
          </h2>

          <ul className="mt-4 space-y-3 border-b border-border pb-4">
            {items.map((item) => {
              const lineTotal = item.unitPriceCents * item.quantity;
              return (
                <li key={item.key} className="flex items-start gap-3">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                    <CheckoutItemThumb item={item} />
                    <span
                      aria-hidden="true"
                      className="absolute top-0 end-0 grid h-5 min-w-5 place-items-center rounded-es-xl bg-foreground px-1 text-[10px] font-extrabold leading-none text-background tabular-nums"
                    >
                      {item.quantity}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-bold leading-5">
                      {item.title}
                      <span className="sr-only"> — الكمية {item.quantity}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {GARMENT_TYPE_LABELS[item.garmentType]} · {item.colorName}{" "}
                      · <span dir="ltr">{item.size}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p
                      dir="ltr"
                      className="text-xs font-extrabold tabular-nums"
                    >
                      {formatUSD(lineTotal)}
                    </p>
                    {sypRate != null && (
                      <p className="text-[10px] text-muted-foreground">
                        ≈ {formatSYP(lineTotal, sypRate)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <TotalsBreakdown
            className="mt-4"
            subtotalCents={totals.subtotalCents}
            shippingFeeCents={totals.shippingFeeCents}
            totalCents={totals.totalCents}
            freeShippingApplied={totals.freeShippingApplied}
            amountToFreeShippingCents={totals.amountToFreeShippingCents}
            thresholdCents={settings.freeShippingThresholdCents}
            shippingKnown
            sypRate={sypRate}
          />

          {isShamCash && shamCashSplit && (
            <dl className="mt-4 space-y-2 rounded-2xl bg-muted/60 px-3.5 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="font-semibold text-muted-foreground">
                  العربون الآن عبر شام كاش ({depositPercent}%)
                </dt>
                <dd dir="ltr" className="font-extrabold tabular-nums">
                  {formatUSD(shamCashSplit.depositCents)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="font-semibold text-muted-foreground">
                  الباقي نقداً عند الاستلام
                </dt>
                <dd dir="ltr" className="font-extrabold tabular-nums">
                  {formatUSD(shamCashSplit.remainingCents)}
                </dd>
              </div>
            </dl>
          )}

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
                جارٍ تأكيد الطلب…
              </>
            ) : (
              <>
                <Lock className="size-4" aria-hidden="true" />
                {isShamCash && shamCashSplit
                  ? `تأكيد الطلب — ادفع ${formatUSD(shamCashSplit.depositCents)} الآن`
                  : `تأكيد الطلب — ${formatUSD(totals.totalCents)}`}
              </>
            )}
          </button>

          <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">
            بتأكيد الطلب أنت توافق على{" "}
            <Link
              href="/terms"
              className="font-semibold text-foreground underline underline-offset-2 hover:text-brand"
            >
              الشروط والأحكام
            </Link>{" "}
            و
            <Link
              href="/privacy"
              className="font-semibold text-foreground underline underline-offset-2 hover:text-brand"
            >
              سياسة الخصوصية
            </Link>
            .
          </p>

          <Link
            href="/cart"
            className="mt-4 flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            العودة إلى السلة
          </Link>
        </div>
      </aside>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function NoticeCard({
  title,
  description,
  whatsappUrl,
}: {
  title: string;
  description: string;
  whatsappUrl: string | null;
}) {
  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-xl flex-col items-center rounded-[2rem] border border-border bg-card p-7 text-center shadow-soft sm:p-10">
        <span className="grid size-16 place-items-center rounded-3xl bg-warning/10 text-warning">
          <TriangleAlert className="size-8" aria-hidden="true" />
        </span>
        <h2 className="mt-5 text-xl font-extrabold sm:text-2xl">{title}</h2>
        <p className="mt-3 leading-8 text-muted-foreground">{description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link
            href="/cart"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            العودة إلى السلة
          </Link>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: "lg" })}
            >
              تواصل معنا عبر واتساب
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
