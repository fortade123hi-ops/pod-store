import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowRight,
  ClipboardList,
  Download,
  FileText,
  ImageIcon,
  MapPin,
  MessageCircle,
  Palette,
  Phone,
  Printer,
  StickyNote,
  UserRound,
} from "lucide-react";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { OrderDesignSnapshot } from "@/components/admin/OrderDesignSnapshot";
import { OrderUpdateForm } from "@/components/admin/OrderUpdateForm";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  getAdminOrderDetail,
  getAdminSettings,
  type AdminOrderFile,
  type AdminOrderItem,
} from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";
import { verifyDepositAction } from "@/lib/admin/order-actions";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import { formatDateTime, formatSYP, formatUSD } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/orders/labels";
import { SIDE_LABELS } from "@/lib/studio/constants";
import { formatFileSize } from "@/lib/studio/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "تفاصيل الطلب",
  description: "تفاصيل طلب العميل، التصاميم المخصصة وملفات الطباعة.",
};

const ITEM_KIND_LABELS: Record<AdminOrderItem["kind"], string> = {
  ready_made: "جاهز للارتداء",
  custom: "تصميم مخصص",
};

const FILE_ROLE_ORDER: AdminOrderFile["file_role"][] = [
  "preview",
  "original",
  "print_artwork",
];

const FILE_ROLE_LABELS: Record<AdminOrderFile["file_role"], string> = {
  preview: "معاينة التصميم",
  original: "الملف الأصلي المرفوع",
  print_artwork: "ملف الطباعة النهائي",
};

const FILE_ROLE_HINTS: Record<AdminOrderFile["file_role"], string> = {
  preview: "صورة معاينة منخفضة الدقة للتصميم على القطعة.",
  original: "الملف الأصلي كما رفعه العميل دون تعديل — استخدمه لإعادة الطباعة بدقة عالية.",
  print_artwork: "ملف الطباعة الجاهز المرسل إلى المطبعة.",
};

function baseName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function isImageMime(mime: string | null | undefined): boolean {
  return Boolean(mime && mime.toLowerCase().startsWith("image/"));
}

function looksLikeImagePath(path: string | null | undefined): boolean {
  return Boolean(path && /\.(png|jpe?g|webp|gif)$/i.test(path));
}

function whatsappHref(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

function OrderFileCard({
  file,
  productTitle,
}: {
  file: AdminOrderFile;
  productTitle: string;
}) {
  const filename = baseName(file.storage_path);
  const roleLabel = FILE_ROLE_LABELS[file.file_role];
  const showImage = isImageMime(file.mime_type) && file.signed_url;

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-background shadow-sm">
      {showImage ? (
        <a
          href={file.signed_url as string}
          target="_blank"
          rel="noopener noreferrer"
          className="block bg-muted/40"
          aria-label={`فتح ${roleLabel} بحجم كامل في نافذة جديدة`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={file.signed_url as string}
            alt={`${roleLabel} — ${productTitle}`}
            loading="lazy"
            className="h-44 w-full object-contain"
          />
        </a>
      ) : (
        <div className="grid h-24 place-items-center bg-muted/40 text-muted-foreground">
          <ImageIcon className="size-8" aria-hidden="true" />
        </div>
      )}

      <div className="space-y-2.5 p-3">
        <div className="min-w-0">
          <p
            dir="ltr"
            title={filename}
            className="truncate text-start text-xs font-bold text-foreground"
          >
            {filename}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            {file.side ? (
              <span className="rounded-full bg-muted px-2 py-0.5 font-bold text-foreground">
                الوجه {SIDE_LABELS[file.side]}
              </span>
            ) : null}
            {file.width_px && file.height_px ? (
              <span dir="ltr">
                {file.width_px}×{file.height_px}px
              </span>
            ) : null}
            {file.file_size_bytes != null ? (
              <span>{formatFileSize(file.file_size_bytes)}</span>
            ) : null}
          </p>
          {file.mime_type ? (
            <p dir="ltr" className="mt-0.5 text-start text-[11px] text-muted-foreground">
              {file.mime_type}
            </p>
          ) : null}
        </div>

        {file.download_url ? (
          <a
            href={file.download_url}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "w-full",
            })}
          >
            <Download className="size-4" aria-hidden="true" />
            تحميل الملف
          </a>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-2.5 py-2 text-center text-[11px] leading-5 text-muted-foreground">
            رابط التحميل غير متاح حالياً. حدّث الصفحة للمحاولة مجدداً.
          </p>
        )}
      </div>
    </li>
  );
}

function OrderItemCard({
  item,
  index,
}: {
  item: AdminOrderItem;
  index: number;
}) {
  const isCustom = item.kind === "custom";
  const hasPrintPreview =
    Boolean(item.print_file_signed_url) && looksLikeImagePath(item.print_file_path);
  const filesByRole = FILE_ROLE_ORDER.map((role) => ({
    role,
    files: item.files.filter((file) => file.file_role === role),
  })).filter((group) => group.files.length > 0);
  const printFilename = item.print_file_path
    ? baseName(item.print_file_path)
    : null;

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-sm font-extrabold text-foreground"
          >
            {index + 1}
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold leading-7 text-foreground">
              {item.product_title}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-1 font-bold leading-none",
                  isCustom
                    ? "border-violet-200 bg-violet-50 text-violet-800"
                    : "border-sky-200 bg-sky-50 text-sky-800",
                )}
              >
                {ITEM_KIND_LABELS[item.kind]}
              </span>
              <span>{GARMENT_TYPE_LABELS[item.garment_type]}</span>
            </p>
          </div>
        </div>

        <div className="text-end">
          <p className="text-sm font-extrabold text-foreground">
            {formatUSD(item.line_total)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {item.quantity} × {formatUSD(item.unit_price)}
          </p>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="font-semibold text-muted-foreground">اللون</dt>
          <dd className="mt-1 flex items-center gap-2 font-bold text-foreground">
            <span
              aria-hidden="true"
              className="size-4 shrink-0 rounded-full border border-border shadow-inner"
              style={{ backgroundColor: item.color_hex }}
            />
            {item.color_name}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-muted-foreground">المقاس</dt>
          <dd className="mt-1 font-bold text-foreground">{item.size}</dd>
        </div>
        <div>
          <dt className="font-semibold text-muted-foreground">الكمية</dt>
          <dd className="mt-1 font-bold tabular-nums text-foreground">
            {item.quantity}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-muted-foreground">سعر الوحدة</dt>
          <dd className="mt-1 font-bold tabular-nums text-foreground">
            {formatUSD(item.unit_price)}
          </dd>
        </div>
      </dl>

      {isCustom ? (
        <section
          aria-label="ملخص التصميم المحفوظ"
          className="mt-4 rounded-xl border border-border/70 bg-background p-3.5"
        >
          <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Palette className="size-4 text-brand" aria-hidden="true" />
            ملخص التصميم المحفوظ
          </h4>
          <div className="mt-3">
            <OrderDesignSnapshot snapshot={item.design_snapshot} />
          </div>
        </section>
      ) : null}

      {filesByRole.length > 0 ? (
        <section aria-label="ملفات التصميم" className="mt-4 space-y-4">
          <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <ImageIcon className="size-4 text-brand" aria-hidden="true" />
            ملفات التصميم المرفقة
            <span className="text-xs font-semibold text-muted-foreground">
              ({item.files.length})
            </span>
          </h4>
          {filesByRole.map((group) => (
            <div key={group.role}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h5 className="text-xs font-extrabold text-foreground">
                  {FILE_ROLE_LABELS[group.role]}{" "}
                  <span className="font-semibold text-muted-foreground">
                    ({group.files.length})
                  </span>
                </h5>
                <p className="text-[11px] leading-5 text-muted-foreground">
                  {FILE_ROLE_HINTS[group.role]}
                </p>
              </div>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.files.map((file) => (
                  <OrderFileCard
                    key={file.id}
                    file={file}
                    productTitle={item.product_title}
                  />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      {item.print_file_path ? (
        <section
          aria-label="ملف الطباعة"
          className="mt-4 rounded-xl border border-border/70 bg-background p-3.5"
        >
          <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Printer className="size-4 text-brand" aria-hidden="true" />
            ملف الطباعة
          </h4>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            {hasPrintPreview ? (
              <a
                href={item.print_file_signed_url as string}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full shrink-0 overflow-hidden rounded-xl border border-border bg-muted/40 sm:w-32"
                aria-label="فتح ملف الطباعة بحجم كامل في نافذة جديدة"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.print_file_signed_url as string}
                  alt={`ملف الطباعة — ${item.product_title}`}
                  loading="lazy"
                  className="h-28 w-full object-contain"
                />
              </a>
            ) : (
              <span className="grid h-20 w-full shrink-0 place-items-center rounded-xl border border-border bg-muted/40 text-muted-foreground sm:w-32">
                <FileText className="size-7" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p
                dir="ltr"
                title={printFilename ?? undefined}
                className="truncate text-start text-xs font-bold text-foreground"
              >
                {printFilename}
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                الملف المخصص للطباعة على هذه القطعة. نزّله قبل بدء التجهيز.
              </p>
            </div>
            {item.print_file_download_url ? (
              <a
                href={item.print_file_download_url}
                className={buttonVariants({
                  variant: "primary",
                  size: "sm",
                  className: "shrink-0",
                })}
              >
                <Download className="size-4" aria-hidden="true" />
                تحميل ملف الطباعة
              </a>
            ) : (
              <p className="text-xs font-semibold text-muted-foreground">
                رابط التحميل غير متاح حالياً.
              </p>
            )}
          </div>
        </section>
      ) : null}
    </article>
  );
}

async function OrderDetailContent({
  params,
}: Pick<PageProps<"/admin/orders/[id]">, "params">) {
  await requireAdminPage();

  const { id } = await params;
  const [order, settings] = await Promise.all([
    getAdminOrderDetail(id),
    getAdminSettings(),
  ]);
  if (!order) notFound();

  const sypRate =
    settings && settings.syp_exchange_rate > 0
      ? settings.syp_exchange_rate
      : null;
  const waHref = whatsappHref(order.customer_phone);
  const itemCount = order.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 rounded-full text-sm font-bold text-muted-foreground transition-colors hover:text-brand"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          العودة إلى الطلبات
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
              <ClipboardList className="size-4" aria-hidden="true" />
              تفاصيل الطلب
            </p>
            <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              <span dir="ltr" className="inline-block">
                {order.order_number}
              </span>
              <OrderStatusBadge status={order.status} />
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              أُنشئ في {formatDateTime(order.created_at)} · آخر تحديث{" "}
              {formatDateTime(order.updated_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PaymentStatusBadge status={order.payment_status} />
            <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-muted-foreground">
              {PAYMENT_METHOD_LABELS[order.payment_method]}
            </span>
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(295px,360px)_minmax(0,1fr)]">
        {/* Sidebar: customer + totals + update form (first in RTL) */}
        <div className="space-y-6">
          <section aria-labelledby="customer-title" className={adminCardClass}>
            <h2
              id="customer-title"
              className="flex items-center gap-2 text-base font-extrabold text-foreground"
            >
              <UserRound className="size-5 text-muted-foreground" aria-hidden="true" />
              بيانات العميل والتوصيل
            </h2>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  الاسم
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  {order.customer_name}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  رقم الهاتف
                </dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <a
                    href={`tel:${order.customer_phone}`}
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 rounded-lg py-0.5 text-start font-bold text-foreground hover:text-brand"
                  >
                    <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {order.customer_phone}
                  </a>
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                    >
                      <MessageCircle className="size-3.5" aria-hidden="true" />
                      واتساب
                    </a>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  المدينة والعنوان
                </dt>
                <dd className="mt-1 flex items-start gap-2 leading-7 text-foreground">
                  <MapPin
                    className="mt-1 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block font-bold">{order.city}</span>
                    <span className="block text-muted-foreground">
                      {order.address_line}
                    </span>
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  رقم الشحنة / التتبع
                </dt>
                <dd className="mt-1">
                  {order.tracking_number ? (
                    <span
                      dir="ltr"
                      className="inline-block select-all break-all text-start font-mono text-sm font-bold text-foreground"
                    >
                      {order.tracking_number}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      لم يُضف رقم شحنة بعد.
                    </span>
                  )}
                </dd>
              </div>
              {order.notes ? (
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <StickyNote className="size-3.5" aria-hidden="true" />
                    ملاحظات العميل
                  </dt>
                  <dd className="mt-1.5 whitespace-pre-line rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm leading-7 text-foreground">
                    {order.notes}
                  </dd>
                </div>
              ) : (
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">
                    ملاحظات العميل
                  </dt>
                  <dd className="mt-0.5 text-xs text-muted-foreground">
                    لم يضف العميل أي ملاحظات.
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section aria-labelledby="totals-title" className={adminCardClass}>
            <h2
              id="totals-title"
              className="text-base font-extrabold text-foreground"
            >
              ملخص الفاتورة
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">المجموع الفرعي</dt>
                <dd className="font-bold tabular-nums text-foreground">
                  {formatUSD(order.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">قيمة التوصيل</dt>
                <dd className="font-bold tabular-nums text-foreground">
                  {order.shipping_fee === 0
                    ? "مجاني"
                    : formatUSD(order.shipping_fee)}
                </dd>
              </div>
              {order.discount_total > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">الخصم</dt>
                  <dd className="font-bold tabular-nums text-success">
                    − {formatUSD(order.discount_total)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                <dt className="text-base font-extrabold text-foreground">
                  الإجمالي
                </dt>
                <dd className="text-base font-extrabold tabular-nums text-foreground">
                  {formatUSD(order.total)}
                </dd>
              </div>
              {order.payment_method === "sham_cash" ? (
                <>
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <dt className="text-muted-foreground">
                      العربون المقدّم (شام كاش)
                    </dt>
                    <dd className="font-bold tabular-nums text-foreground">
                      {formatUSD(order.deposit_amount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">
                      الباقي عند الاستلام
                    </dt>
                    <dd className="font-bold tabular-nums text-foreground">
                      {formatUSD(order.remaining_amount)}
                    </dd>
                  </div>
                </>
              ) : null}
              {sypRate != null ? (
                <div className="flex items-center justify-between gap-3 text-xs">
                  <dt className="text-muted-foreground">المقابل التقريبي</dt>
                  <dd className="font-bold tabular-nums text-muted-foreground">
                    {formatSYP(order.total, sypRate)}
                  </dd>
                </div>
              ) : null}
            </dl>
            {order.payment_method === "sham_cash" ? (
              <div className="mt-4 space-y-3 rounded-2xl border border-brand/25 bg-brand-soft/40 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-muted-foreground">
                    رقم عملية التحويل
                  </p>
                  <p
                    dir="ltr"
                    className="mt-1 break-all text-start font-mono text-sm font-extrabold text-foreground"
                  >
                    {order.payment_reference || "لم يُدخل رقم العملية"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand/15 pt-3">
                  <p
                    className={cn(
                      "font-bold",
                      order.deposit_verified_at
                        ? "text-success"
                        : "text-warning",
                    )}
                  >
                    {order.deposit_verified_at
                      ? `تم تأكيد استلام العربون في ${formatDateTime(order.deposit_verified_at)}`
                      : "العربون بانتظار التحقق"}
                  </p>
                  <form action={verifyDepositAction}>
                    <input type="hidden" name="order_id" value={order.id} />
                    <input
                      type="hidden"
                      name="verified"
                      value={order.deposit_verified_at ? "0" : "1"}
                    />
                    <button
                      type="submit"
                      className={buttonVariants({
                        variant: order.deposit_verified_at
                          ? "outline"
                          : "primary",
                        size: "sm",
                      })}
                    >
                      {order.deposit_verified_at
                        ? "إلغاء تأكيد الاستلام"
                        : "تأكيد استلام العربون"}
                    </button>
                  </form>
                </div>
              </div>
            ) : null}
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
              {itemCount} {itemCount === 1 ? "قطعة" : "قطع"} في{" "}
              {order.items.length} {order.items.length === 1 ? "عنصر" : "عناصر"}
            </p>
          </section>

          <section
            aria-labelledby="order-update-title"
            className={cn(adminCardClass, "xl:sticky xl:top-24")}
          >
            <h2
              id="order-update-title"
              className="text-base font-extrabold text-foreground"
            >
              تحديث حالة الطلب
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              غيّر حالة الطلب والدفع ورقم الشحنة وأضف ملاحظات داخلية لفريق
              المتجر.
            </p>
            <div className="mt-4">
              <OrderUpdateForm
                orderId={order.id}
                initialStatus={order.status}
                initialPaymentStatus={order.payment_status}
                initialAdminNotes={order.admin_notes ?? ""}
                initialTrackingNumber={order.tracking_number ?? ""}
              />
            </div>
          </section>
        </div>

        {/* Main column: items and files */}
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="items-title" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="items-title"
                className="text-lg font-extrabold text-foreground"
              >
                عناصر الطلب
              </h2>
              <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-muted-foreground">
                {order.items.length} {order.items.length === 1 ? "عنصر" : "عناصر"}
              </span>
            </div>

            {order.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
                لا توجد عناصر مسجّلة لهذا الطلب.
              </div>
            ) : (
              <div className="space-y-4">
                {order.items.map((item, index) => (
                  <OrderItemCard key={item.id} item={item} index={index} />
                ))}
              </div>
            )}
          </section>

          <p className="rounded-2xl border border-border bg-card/70 px-4 py-3 text-xs leading-6 text-muted-foreground">
            روابط المعاينة والتحميل موقّعة ومؤقتة لمدة ساعة واحدة وتُجدَّد تلقائياً
            عند تحديث الصفحة. استخدم زر «تحميل الملف» للحصول على النسخة الأصلية
            بالدقة الكاملة.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AdminOrderDetailPage({
  params,
}: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل تفاصيل الطلب…" />}
    >
      <OrderDetailContent params={params} />
    </Suspense>
  );
}
