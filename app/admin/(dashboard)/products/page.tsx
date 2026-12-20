import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowLeft,
  Boxes,
  ExternalLink,
  Eye,
  Pencil,
  Plus,
  Shirt,
  TriangleAlert,
} from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  getAdminProductSummary,
  getAdminSettings,
  listAdminProductsPage,
  LOW_STOCK_THRESHOLD,
  type AdminProductListItem,
} from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import { productImageUrl } from "@/lib/catalog/images";
import { formatSYP, formatUSD } from "@/lib/format";
import { parsePageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "المنتجات والمخزون",
  description: "إدارة المنتجات الجاهزة والقابلة للتصميم والألوان والمقاسات والمخزون.",
};

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function ProductThumbnail({
  product,
  className,
}: {
  product: AdminProductListItem;
  className?: string;
}) {
  const url = productImageUrl(product.cover_image_path);
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "grid shrink-0 place-items-center rounded-xl border border-border bg-muted/50 text-muted-foreground",
          className,
        )}
      >
        <Shirt className="size-5" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "block shrink-0 overflow-hidden rounded-xl border border-border bg-muted/40",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={product.title}
        loading="lazy"
        className="size-full object-cover"
      />
    </span>
  );
}

function StockSummary({
  product,
  showTotal = true,
}: {
  product: AdminProductListItem;
  showTotal?: boolean;
}) {
  return (
    <div className="space-y-1">
      {showTotal ? (
        <p
          className={cn(
            "text-sm font-extrabold tabular-nums",
            product.total_stock === 0
              ? "text-danger"
              : product.low_stock_count > 0
                ? "text-amber-800"
                : "text-foreground",
          )}
        >
          {product.total_stock} قطعة
        </p>
      ) : null}
      {product.low_stock_count > 0 ? (
        <p className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold leading-5 text-amber-800">
          <TriangleAlert className="size-3" aria-hidden="true" />
          {product.low_stock_count} متغير منخفض
        </p>
      ) : product.total_stock === 0 ? (
        <p className="text-[11px] font-bold text-danger">لا يوجد مخزون</p>
      ) : (
        <p className="text-[11px] font-semibold text-muted-foreground">
          المخزون جيد
        </p>
      )}
    </div>
  );
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold leading-none",
        active
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-slate-200 bg-slate-100 text-slate-700",
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {active ? "نشط" : "مخفي"}
    </span>
  );
}

async function ProductsContent({
  searchParams,
}: Pick<PageProps<"/admin/products">, "searchParams">) {
  await requireAdminPage();

  const params = await searchParams;
  const wasDeleted = readParam(params.deleted) === "1";
  const requestedPage = parsePageParam(params.page);

  const [result, stats, settings] = await Promise.all([
    listAdminProductsPage({ page: requestedPage, pageSize: 12 }),
    getAdminProductSummary(),
    getAdminSettings(),
  ]);
  const {
    products,
    page: currentPage,
    pageSize,
    total,
    totalPages,
  } = result;
  const sypRate =
    settings && settings.syp_exchange_rate > 0
      ? settings.syp_exchange_rate
      : null;

  const lowStockCount = stats.lowStockCount;

  const summary = [
    { label: "كل المنتجات", value: stats.totalProducts },
    { label: "منتجات نشطة", value: stats.activeProducts },
    {
      label: "متغيرات منخفضة المخزون",
      value: lowStockCount,
      warn: lowStockCount > 0,
    },
    { label: "إجمالي القطع في المخزون", value: stats.totalStock },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <Boxes className="size-4" aria-hidden="true" />
            إدارة الكتالوج
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            المنتجات والمخزون
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            أضف المنتجات الجاهزة والقابلة للتصميم، وحرّر الأسعار والألوان
            والمقاسات وكميات المخزون والصور.
          </p>
        </div>
        <Link
          href="/admin/products/new"
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <Plus className="size-4" aria-hidden="true" />
          إضافة منتج جديد
        </Link>
      </header>

      {wasDeleted ? (
        <AdminAlert variant="success" title="تم حذف المنتج">
          تم حذف المنتج وجميع ألوانه ومتغيراته وصوره من الكتالوج.
        </AdminAlert>
      ) : null}

      <section
        aria-label="ملخص المنتجات والمخزون"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summary.map((item) => (
          <div
            key={item.label}
            className={cn(
              adminCardClass,
              "flex items-center justify-between gap-3 !p-4",
              item.warn && "border-amber-300 bg-amber-50/60",
            )}
          >
            <span className="text-xs font-bold leading-5 text-muted-foreground">
              {item.label}
            </span>
            <span
              className={cn(
                "text-2xl font-extrabold tabular-nums",
                item.warn ? "text-amber-800" : "text-foreground",
              )}
            >
              {item.value}
            </span>
          </div>
        ))}
      </section>

      {lowStockCount > 0 ? (
        <AdminAlert variant="warning">
          يوجد {lowStockCount}{" "}
          {lowStockCount === 1 ? "متغير نشط" : "متغيرات نشطة"} كميته{" "}
          {LOW_STOCK_THRESHOLD} أو أقل. افتح صفحة المنتج لتحديث كمية المخزون.
        </AdminAlert>
      ) : null}

      {products.length === 0 ? (
        <AdminEmptyState
          icon={Shirt}
          title="لا توجد منتجات بعد"
          description="أضف أول منتج (جاهز أو قابل للتصميم)، ثم أضف ألوانه ومقاساته وكميات مخزونه ليظهر في المتجر."
          action={
            <Link
              href="/admin/products/new"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              إضافة أول منتج
            </Link>
          }
          className="bg-card"
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className={cn(adminCardClass, "hidden overflow-x-auto p-0 lg:block")}>
            <table className="w-full min-w-[1040px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-4 py-3 text-start font-bold">المنتج</th>
                  <th className="px-4 py-3 text-start font-bold">النوع والتصنيف</th>
                  <th className="px-4 py-3 text-start font-bold">السعر</th>
                  <th className="px-4 py-3 text-center font-bold">الألوان</th>
                  <th className="px-4 py-3 text-center font-bold">المتغيرات</th>
                  <th className="px-4 py-3 text-start font-bold">المخزون</th>
                  <th className="px-4 py-3 text-start font-bold">الحالة</th>
                  <th className="px-4 py-3 text-end font-bold">
                    <span className="sr-only">إجراءات</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr
                    key={product.id}
                    className="border-b border-border/70 transition-colors last:border-b-0 hover:bg-muted/30"
                  >
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail product={product} className="size-14" />
                        <div className="min-w-0">
                          <Link
                            href={`/admin/products/${product.id}`}
                            className="block max-w-56 truncate font-extrabold text-foreground hover:text-brand"
                          >
                            {product.title}
                          </Link>
                          <p
                            dir="ltr"
                            className="mt-0.5 max-w-56 truncate text-start text-xs text-muted-foreground"
                          >
                            {product.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <p className="text-xs font-bold text-foreground">
                        {PRODUCT_KIND_LABELS[product.kind]}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {GARMENT_TYPE_LABELS[product.garment_type]}
                        {product.category_name
                          ? ` · ${product.category_name}`
                          : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <p className="font-extrabold tabular-nums text-foreground">
                        {formatUSD(product.base_price)}
                      </p>
                      {product.compare_at_price != null ? (
                        <p className="mt-0.5 text-xs text-muted-foreground line-through">
                          {formatUSD(product.compare_at_price)}
                        </p>
                      ) : null}
                      {sypRate != null ? (
                        <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted-foreground">
                          {formatSYP(product.base_price, sypRate)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-center align-middle">
                      <span className="font-extrabold tabular-nums text-foreground">
                        {product.active_colors_count}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        / {product.colors_count}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center align-middle">
                      <span className="font-extrabold tabular-nums text-foreground">
                        {product.active_variants_count}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        / {product.variants_count}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <StockSummary product={product} />
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex flex-col items-start gap-1.5">
                        <ActiveBadge active={product.is_active} />
                        {product.is_featured ? (
                          <span className="rounded-full border border-brand/20 bg-brand-soft px-2 py-0.5 text-[11px] font-bold leading-5 text-brand">
                            مميّز
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex items-center justify-end gap-2">
                        {product.is_active ? (
                          <Link
                            href={`/product/${product.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonVariants({
                              variant: "ghost",
                              size: "icon",
                              className: "size-9",
                            })}
                            aria-label={`عرض ${product.title} في المتجر`}
                            title="عرض في المتجر"
                          >
                            <ExternalLink className="size-4" aria-hidden="true" />
                          </Link>
                        ) : null}
                        <Link
                          href={`/admin/products/${product.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                          aria-label={`تعديل ${product.title}`}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                          تعديل
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet cards */}
          <ul className="space-y-3 lg:hidden">
            {products.map((product) => (
              <li
                key={product.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <ProductThumbnail product={product} className="size-16" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link
                        href={`/admin/products/${product.id}`}
                        className="min-w-0 break-words text-base font-extrabold text-foreground hover:text-brand"
                      >
                        {product.title}
                      </Link>
                      <ActiveBadge active={product.is_active} />
                    </div>
                    <p
                      dir="ltr"
                      className="mt-0.5 truncate text-start text-xs text-muted-foreground"
                    >
                      {product.slug}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="font-bold text-foreground">
                        {PRODUCT_KIND_LABELS[product.kind]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{GARMENT_TYPE_LABELS[product.garment_type]}</span>
                      {product.category_name ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{product.category_name}</span>
                        </>
                      ) : null}
                      {product.is_featured ? (
                        <span className="rounded-full border border-brand/20 bg-brand-soft px-2 py-0.5 text-[11px] font-bold leading-5 text-brand">
                          مميّز
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border/70 bg-muted/30 p-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      السعر الأساسي
                    </dt>
                    <dd className="mt-0.5 font-extrabold tabular-nums text-foreground">
                      {formatUSD(product.base_price)}
                      {product.compare_at_price != null ? (
                        <span className="ms-2 text-xs font-medium text-muted-foreground line-through">
                          {formatUSD(product.compare_at_price)}
                        </span>
                      ) : null}
                    </dd>
                    {sypRate != null ? (
                      <dd className="text-[11px] text-muted-foreground">
                        {formatSYP(product.base_price, sypRate)}
                      </dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      الألوان / المتغيرات
                    </dt>
                    <dd className="mt-0.5 font-bold text-foreground">
                      <span className="tabular-nums">
                        {product.active_colors_count}/{product.colors_count}
                      </span>{" "}
                      لون ·{" "}
                      <span className="tabular-nums">
                        {product.active_variants_count}/{product.variants_count}
                      </span>{" "}
                      متغير
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-semibold text-muted-foreground">
                      المخزون
                    </dt>
                    <dd className="mt-1">
                      <StockSummary product={product} />
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex gap-2">
                  <Link
                    href={`/admin/products/${product.id}`}
                    className={buttonVariants({
                      variant: "primary",
                      size: "sm",
                      className: "flex-1",
                    })}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                    تعديل المنتج
                  </Link>
                  {product.is_active ? (
                    <Link
                      href={`/product/${product.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Eye className="size-4" aria-hidden="true" />
                      عرض
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          <AdminPagination
            page={currentPage}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            itemLabel="منتج"
            buildHref={(page) =>
              page > 1 ? `/admin/products?page=${page}` : "/admin/products"
            }
          />

          <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground">
            <Link
              href="/admin/products/new"
              className="inline-flex items-center gap-1.5 font-bold text-brand hover:underline"
            >
              إضافة منتج جديد
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل المنتجات…" />}
    >
      <ProductsContent searchParams={searchParams} />
    </Suspense>
  );
}
