"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  MapPin,
  MessageCircle,
  PackageSearch,
  ReceiptText,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { ProductPlaceholder } from "@/components/catalog/ProductPlaceholder";
import { buttonVariants } from "@/components/ui/button";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import {
  readReceipt,
  type OrderReceipt,
  type ReceiptItem,
} from "@/lib/checkout/receipt";
import { formatDateTime, formatSYP, formatUSD } from "@/lib/format";
import { useIsClient } from "@/lib/hooks/useIsClient";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type OrderStatus,
} from "@/lib/orders/labels";
import { cn } from "@/lib/utils";

export type ShamCashAccountInfo = {
  accountNumber: string;
  accountName: string;
  instructions: string | null;
  depositPercent: number;
};

type OrderConfirmationProps = {
  /** Effective SYP-per-USD display rate, or `null` to hide SYP. */
  sypRate: number | null;
  /** Support WhatsApp link (with a prefilled order message), when available. */
  whatsappUrl: string | null;
  /** Cached Sham Cash destination details (fallback when receipt lacks them). */
  shamCashAccount?: ShamCashAccountInfo | null;
};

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

function Amount({
  cents,
  sypRate,
  strong = false,
}: {
  cents: number;
  sypRate: number | null;
  strong?: boolean;
}) {
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span
        dir="ltr"
        className={cn(
          "tabular-nums",
          strong ? "text-2xl font-extrabold" : "text-sm font-bold",
        )}
      >
        {formatUSD(cents)}
      </span>
      {sypRate != null && (
        <span
          className={cn(
            "text-muted-foreground",
            strong ? "text-xs" : "text-[11px]",
          )}
        >
          ≈ {formatSYP(cents, sypRate)}
          {strong && <span className="ms-1">(تقريبي)</span>}
        </span>
      )}
    </span>
  );
}

function ReceiptThumbnail({ item }: { item: ReceiptItem }) {
  const src = item.kind === "ready_made" ? item.imageUrl : item.previewUrl;
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        fill
        sizes="72px"
        unoptimized={item.kind === "custom"}
        className="object-cover"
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

function ConfirmationSkeleton() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-4xl">
      <span className="sr-only">جارٍ تحميل تفاصيل الطلب…</span>
      <div
        aria-hidden="true"
        className="flex flex-col items-center rounded-[2rem] border border-border bg-card px-6 py-10 shadow-soft"
      >
        <div className="size-16 animate-pulse rounded-full bg-muted" />
        <div className="mt-5 h-7 w-56 animate-pulse rounded-full bg-muted" />
        <div className="mt-4 h-4 w-80 max-w-full animate-pulse rounded-full bg-muted" />
        <div className="mt-3 h-4 w-64 max-w-full animate-pulse rounded-full bg-muted" />
        <div className="mt-6 flex gap-2">
          <div className="h-7 w-36 animate-pulse rounded-full bg-muted" />
          <div className="h-7 w-28 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
      <div aria-hidden="true" className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="h-64 animate-pulse rounded-3xl bg-muted lg:col-span-3" />
        <div className="h-64 animate-pulse rounded-3xl bg-muted lg:col-span-2" />
      </div>
    </div>
  );
}

function MissingReceipt({ whatsappUrl }: { whatsappUrl: string | null }) {
  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-xl flex-col items-center rounded-[2rem] border border-border bg-card p-7 text-center shadow-soft sm:p-10">
        <span className="grid size-16 place-items-center rounded-3xl bg-muted text-muted-foreground">
          <PackageSearch className="size-8" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-xl font-extrabold sm:text-2xl">
          لا يوجد طلب حديث لعرضه
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          صفحة التأكيد تعرض ملخص آخر طلب تم إتمامه في هذه الجلسة فقط. إذا
          أكملت طلبك للتوّ فسيكون رقم الطلب قد وصلك، وسنتصل بك هاتفياً
          لتأكيده. يمكنك متابعة التسوق أو التواصل معنا للاستفسار عن طلبك.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link href="/shop" className={buttonVariants({ size: "lg" })}>
            تصفّح المتجر
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              <MessageCircle className="size-5" aria-hidden="true" />
              تواصل معنا عبر واتساب
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function ReceiptView({
  receipt,
  sypRate,
  whatsappUrl,
  shamCashAccount,
}: {
  receipt: OrderReceipt;
  sypRate: number | null;
  whatsappUrl: string | null;
  shamCashAccount?: ShamCashAccountInfo | null;
}) {
  const { order, customer, items } = receipt;
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);
  const paymentLabel = PAYMENT_METHOD_LABELS[order.payment_method];
  const isShamCash = order.payment_method === "sham_cash";
  const depositCents =
    order.deposit_amount > 0 ? order.deposit_amount : 0;
  const remainingCents =
    order.remaining_amount > 0 || depositCents === 0
      ? order.remaining_amount
      : Math.max(0, order.total - depositCents);
  const depositPercent =
    order.deposit_percent > 0
      ? order.deposit_percent
      : (shamCashAccount?.depositPercent ?? 0);
  const accountNumber =
    order.payment_account_number ?? shamCashAccount?.accountNumber ?? null;
  const accountName =
    order.payment_account_name ?? shamCashAccount?.accountName ?? null;
  const instructions =
    order.payment_instructions ?? shamCashAccount?.instructions ?? null;

  return (
    <article className="mx-auto max-w-4xl space-y-6">
      <header className="overflow-hidden rounded-[2rem] border border-border bg-card text-center shadow-soft">
        <div className="flex flex-col items-center px-6 pt-8 pb-7 sm:px-10">
          <span className="grid size-16 place-items-center rounded-full bg-brand-soft text-brand">
            <CheckCircle2 className="size-9" aria-hidden="true" />
          </span>
          <p className="mt-5 text-sm font-bold text-brand">تم استلام طلبك</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            شكراً لك! طلبك قيد التأكيد
          </h1>
          <p className="mt-3 max-w-xl leading-8 text-muted-foreground">
            {isShamCash && depositCents > 0
              ? "أكمل تحويل العربون عبر شام كاش حسب التفاصيل أدناه، وسنتصل بك هاتفياً لتأكيد استلام التحويل قبل بدء التجهيز. يُرجى إبقاء هاتفك متاحاً."
              : "سنتصل بك هاتفياً على الرقم الذي أدخلته لتأكيد الطلب قبل بدء التجهيز. يُرجى إبقاء هاتفك متاحاً."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3.5 py-1.5">
              رقم الطلب:
              <span dir="ltr" className="font-mono text-sm tracking-tight">
                {order.order_number}
              </span>
            </span>
            <span
              className={cn(
                "rounded-full px-3.5 py-1.5",
                statusTone(order.status),
              )}
            >
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-1 divide-y divide-border border-t border-border bg-muted/40 text-sm sm:grid-cols-3 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
          <div className="flex flex-col items-center gap-1 px-4 py-3.5">
            <dt className="text-xs text-muted-foreground">تاريخ الطلب</dt>
            <dd className="font-bold">{formatDateTime(order.created_at)}</dd>
          </div>
          <div className="flex flex-col items-center gap-1 px-4 py-3.5">
            <dt className="text-xs text-muted-foreground">طريقة الدفع</dt>
            <dd className="inline-flex items-center gap-1.5 font-bold">
              {isShamCash ? (
                <Wallet className="size-4 text-brand" aria-hidden="true" />
              ) : (
                <Banknote className="size-4 text-brand" aria-hidden="true" />
              )}
              {paymentLabel}
            </dd>
          </div>
          <div className="flex flex-col items-center gap-1 px-4 py-3.5">
            <dt className="text-xs text-muted-foreground">عدد القطع</dt>
            <dd className="font-bold tabular-nums">
              {totalQuantity} {totalQuantity === 1 ? "قطعة" : "قطع"}
            </dd>
          </div>
        </dl>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <div className="min-w-0 space-y-6 lg:col-span-3">
          <section
            aria-labelledby="confirmation-items-title"
            className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
          >
            <h2
              id="confirmation-items-title"
              className="flex items-center gap-2 text-lg font-extrabold"
            >
              <ShoppingBag className="size-5 text-brand" aria-hidden="true" />
              تفاصيل الطلب
            </h2>

            {items.length === 0 ? (
              <p className="mt-4 text-sm leading-7 text-muted-foreground">
                لا تتوفر تفاصيل القطع لهذا الطلب، لكن يمكنك الاعتماد على
                الإجمالي أدناه. تواصل معنا إن احتجت أي توضيح.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {items.map((item, index) => (
                  <li
                    key={`${item.slug}-${item.size}-${item.colorName}-${index}`}
                    className="flex items-start gap-3 py-4 first:pt-0 last:pb-0 sm:gap-4"
                  >
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl border border-border bg-muted sm:size-20">
                      <ReceiptThumbnail item={item} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="text-sm font-bold leading-6">
                          {item.title}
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
                          <span
                            aria-hidden="true"
                            className="size-3 rounded-full border border-black/10"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span className="sr-only">اللون:</span>
                          {item.colorName}
                        </li>
                        <li>
                          المقاس:{" "}
                          <span dir="ltr" className="font-bold text-foreground">
                            {item.size}
                          </span>
                        </li>
                      </ul>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">{item.quantity}</span> ×{" "}
                        <span dir="ltr" className="tabular-nums">
                          {formatUSD(item.unitPriceCents)}
                        </span>
                      </p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p
                        dir="ltr"
                        className="text-sm font-extrabold tabular-nums"
                      >
                        {formatUSD(item.lineTotalCents)}
                      </p>
                      {sypRate != null && (
                        <p className="text-[11px] text-muted-foreground">
                          ≈ {formatSYP(item.lineTotalCents, sypRate)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isShamCash && depositCents > 0 && (
            <section
              aria-labelledby="confirmation-sham-cash-title"
              className="rounded-3xl border border-brand/30 bg-brand-soft/60 p-5 shadow-soft sm:p-6"
            >
              <h2
                id="confirmation-sham-cash-title"
                className="flex items-center gap-2 text-lg font-extrabold"
              >
                <Wallet className="size-5 text-brand" aria-hidden="true" />
                تعليمات تحويل العربون عبر شام كاش
              </h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {instructions ??
                  "حوّل مبلغ العربون عبر تطبيق شام كاش إلى رقم الحساب أدناه، ثم أرسل لنا رقم عملية التحويل عبر واتساب إن توفّر. سنتواصل معك لتأكيد استلام العربون قبل بدء التجهيز."}
              </p>
              <dl className="mt-4 grid gap-3 rounded-2xl bg-background/80 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    مبلغ العربون المطلوب الآن
                    {depositPercent > 0 ? ` (${depositPercent}%)` : ""}
                  </dt>
                  <dd className="mt-1">
                    <Amount cents={depositCents} sypRate={sypRate} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    الباقي نقداً عند الاستلام
                  </dt>
                  <dd className="mt-1">
                    <Amount cents={remainingCents} sypRate={sypRate} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    رقم حساب شام كاش
                  </dt>
                  <dd
                    dir="ltr"
                    className="mt-1 break-all text-start font-mono text-base font-extrabold tabular-nums"
                  >
                    {accountNumber ?? "تواصل معنا عبر واتساب"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    اسم المستلم
                  </dt>
                  <dd className="mt-1 font-bold">
                    {accountName || "—"}
                  </dd>
                </div>
                {order.payment_reference && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      رقم عملية التحويل المسجّل
                    </dt>
                    <dd
                      dir="ltr"
                      className="mt-1 break-all text-start font-mono font-bold tabular-nums"
                    >
                      {order.payment_reference}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          <section
            aria-labelledby="confirmation-next-title"
            className="rounded-3xl border border-brand/20 bg-brand-soft/60 p-5 sm:p-6"
          >
            <h2
              id="confirmation-next-title"
              className="text-lg font-extrabold"
            >
              ماذا يحدث بعد ذلك؟
            </h2>
            <ol className="mt-4 space-y-3 text-sm leading-7">
              <li className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-extrabold text-brand-foreground"
                >
                  ١
                </span>
                <span>
                  <strong className="font-extrabold">تأكيد هاتفي:</strong>{" "}
                  سنتصل بك على الرقم{" "}
                  <span dir="ltr" className="inline-block font-bold tabular-nums">
                    {customer.phone}
                  </span>{" "}
                  لتأكيد تفاصيل الطلب.
                </span>
              </li>
              <li className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-extrabold text-brand-foreground"
                >
                  ٢
                </span>
                <span>
                  <strong className="font-extrabold">التجهيز والطباعة:</strong>{" "}
                  نجهّز قطعك ونطبعها بعناية بعد تأكيد الطلب
                  {isShamCash ? " واستلام العربون" : ""}.
                </span>
              </li>
              <li className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-extrabold text-brand-foreground"
                >
                  ٣
                </span>
                <span>
                  {isShamCash ? (
                    <>
                      <strong className="font-extrabold">
                        التوصيل والدفع:
                      </strong>{" "}
                      يستلم المندوب الباقي (
                      <span dir="ltr" className="font-bold tabular-nums">
                        {formatUSD(remainingCents)}
                      </span>
                      ) نقداً عند وصول الطلب إلى عنوانك خلال أسبوع من تأكيده.
                    </>
                  ) : (
                    <>
                      <strong className="font-extrabold">
                        التوصيل والدفع:
                      </strong>{" "}
                      يستلم المندوب المبلغ نقداً عند وصول الطلب إلى عنوانك خلال
                      أسبوع من تأكيده.
                    </>
                  )}
                </span>
              </li>
            </ol>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/shop"
                className={buttonVariants({ size: "lg" })}
              >
                متابعة التسوق
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "bg-background",
                  })}
                >
                  <MessageCircle className="size-5" aria-hidden="true" />
                  استفسار عبر واتساب
                </a>
              )}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section
            aria-labelledby="confirmation-totals-title"
            className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
          >
            <h2
              id="confirmation-totals-title"
              className="flex items-center gap-2 text-lg font-extrabold"
            >
              <ReceiptText className="size-5 text-brand" aria-hidden="true" />
              ملخص الدفع
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="pt-0.5 text-muted-foreground">
                  المجموع الفرعي
                </dt>
                <dd>
                  <Amount cents={order.subtotal} sypRate={sypRate} />
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="pt-0.5 text-muted-foreground">الشحن</dt>
                <dd>
                  {order.shipping_fee === 0 ? (
                    <span className="text-sm font-bold text-brand">مجاني</span>
                  ) : (
                    <Amount cents={order.shipping_fee} sypRate={sypRate} />
                  )}
                </dd>
              </div>
              <div className="mt-1 flex items-end justify-between gap-3 border-t border-border pt-3">
                <dt className="pb-1 text-base font-extrabold">الإجمالي</dt>
                <dd>
                  <Amount cents={order.total} sypRate={sypRate} strong />
                </dd>
              </div>
              {isShamCash && depositCents > 0 && (
                <>
                  <div className="flex items-start justify-between gap-3 border-t border-border pt-2.5">
                    <dt className="pt-0.5 text-muted-foreground">
                      العربون المدفوع عبر شام كاش
                      {depositPercent > 0 ? ` (${depositPercent}%)` : ""}
                    </dt>
                    <dd>
                      <Amount cents={depositCents} sypRate={sypRate} />
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="pt-0.5 text-muted-foreground">
                      الباقي نقداً عند الاستلام
                    </dt>
                    <dd>
                      <Amount cents={remainingCents} sypRate={sypRate} />
                    </dd>
                  </div>
                </>
              )}
            </dl>
            <p className="mt-4 rounded-2xl bg-muted/60 px-3.5 py-2.5 text-xs leading-6 text-muted-foreground">
              {order.payment_method === "cod"
                ? "المبلغ يُدفع نقداً لمندوب التوصيل عند استلام الطلب."
                : order.payment_method === "sham_cash"
                  ? "يُحوّل العربون عبر شام كاش قبل التجهيز، ويُدفع الباقي نقداً لمندوب التوصيل عند الاستلام."
                  : "تم تسجيل طريقة الدفع المختارة مع طلبك."}
            </p>
          </section>

          <section
            aria-labelledby="confirmation-delivery-title"
            className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6"
          >
            <h2
              id="confirmation-delivery-title"
              className="flex items-center gap-2 text-lg font-extrabold"
            >
              <MapPin className="size-5 text-brand" aria-hidden="true" />
              بيانات التوصيل
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">الاسم</dt>
                <dd className="mt-0.5 font-bold">{customer.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">الهاتف</dt>
                <dd className="mt-0.5 font-bold">
                  <span dir="ltr" className="inline-block tabular-nums">
                    {customer.phone}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">المدينة</dt>
                <dd className="mt-0.5 font-bold">{customer.city}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  عنوان التوصيل
                </dt>
                <dd className="mt-0.5 whitespace-pre-line font-semibold leading-7">
                  {customer.address}
                </dd>
              </div>
              {customer.notes && (
                <div>
                  <dt className="text-xs text-muted-foreground">ملاحظات</dt>
                  <dd className="mt-0.5 whitespace-pre-line leading-7 text-muted-foreground">
                    {customer.notes}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </article>
  );
}

/**
 * Order confirmation: reads the short-lived receipt saved by the checkout
 * form (`sessionStorage`) after hydration, then shows the order summary,
 * delivery details and next steps.
 */
export function OrderConfirmation({
  sypRate,
  whatsappUrl,
  shamCashAccount,
}: OrderConfirmationProps) {
  const isClient = useIsClient();
  if (!isClient) return <ConfirmationSkeleton />;

  const receipt = readReceipt();
  if (!receipt) return <MissingReceipt whatsappUrl={whatsappUrl} />;

  return (
    <ReceiptView
      receipt={receipt}
      sypRate={sypRate}
      whatsappUrl={whatsappUrl}
      shamCashAccount={shamCashAccount}
    />
  );
}
