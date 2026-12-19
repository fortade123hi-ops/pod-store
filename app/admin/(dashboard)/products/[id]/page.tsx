import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowRight,
  ExternalLink,
  ImageIcon,
  Layers,
  Palette,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { AddVariantForm } from "@/components/admin/AddVariantForm";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { ColorForm } from "@/components/admin/ColorForm";
import { ImageForm } from "@/components/admin/ImageForm";
import { InlineActionForm } from "@/components/admin/InlineActionForm";
import {
  ProductForm,
  type ProductFormInitial,
} from "@/components/admin/ProductForm";
import { VariantsTable } from "@/components/admin/VariantsTable";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import { centsToUsdInput } from "@/lib/admin/format";
import {
  getAdminProductDetail,
  LOW_STOCK_THRESHOLD,
} from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";
import {
  deleteColorAction,
  deleteProductAction,
  deleteProductImageAction,
} from "@/lib/admin/product-actions";
import { GARMENT_TYPE_LABELS, PRODUCT_KIND_LABELS } from "@/lib/catalog/constants";
import { productImageUrl } from "@/lib/catalog/images";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "تعديل المنتج",
  description: "تعديل بيانات المنتج والألوان والمتغيرات والمخزون والصور.",
};

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function fileBaseName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function nextSortOrder(rows: Array<{ sort_order: number }>): number {
  if (rows.length === 0) return 0;
  return Math.max(...rows.map((row) => row.sort_order)) + 1;
}

function MiniStat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string | number;
  tone?: "default" | "warn" | "danger";
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-background px-3.5 py-2.5",
        tone === "warn" && "border-amber-300 bg-amber-50/70",
        tone === "danger" && "border-danger/30 bg-red-50/60",
      )}
    >
      <dt className="text-[11px] font-bold text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-0.5 text-lg font-extrabold tabular-nums text-foreground",
          tone === "warn" && "text-amber-800",
          tone === "danger" && "text-danger",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

async function ProductEditorContent({
  params,
  searchParams,
}: Pick<PageProps<"/admin/products/[id]">, "params" | "searchParams">) {
  await requireAdminPage();

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const detail = await getAdminProductDetail(id);
  if (!detail) notFound();

  const { product, colors, variants, images, categories } = detail;
  const wasCreated = readParam(query.created) === "1";

  const initial: ProductFormInitial = {
    title: product.title,
    slug: product.slug,
    kind: product.kind,
    garment_type: product.garment_type,
    category_id: product.category_id ?? "",
    description: product.description ?? "",
    base_price: centsToUsdInput(product.base_price),
    compare_at_price: centsToUsdInput(product.compare_at_price),
    print_file_path: product.print_file_path ?? "",
    tags: product.tags.join("، "),
    is_featured: product.is_featured,
    is_active: product.is_active,
  };

  const activeVariants = variants.filter((variant) => variant.is_active);
  const totalStock = activeVariants.reduce(
    (sum, variant) => sum + Math.max(0, variant.stock_quantity),
    0,
  );
  const lowStockCount = activeVariants.filter(
    (variant) => variant.stock_quantity <= LOW_STOCK_THRESHOLD,
  ).length;
  const basePriceLabel = centsToUsdInput(product.base_price);

  const colorNextSort = nextSortOrder(colors);
  const imageNextSort = nextSortOrder(images);

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-1.5 rounded-full text-sm font-bold text-muted-foreground transition-colors hover:text-brand"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          العودة إلى المنتجات
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
              <Pencil className="size-4" aria-hidden="true" />
              تعديل المنتج
            </p>
            <h1 className="mt-2 break-words text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {product.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span
                dir="ltr"
                className="inline-block rounded-md bg-muted px-1.5 py-0.5 text-xs font-bold text-foreground"
              >
                {product.slug}
              </span>
              <span aria-hidden="true">·</span>
              <span>{PRODUCT_KIND_LABELS[product.kind]}</span>
              <span aria-hidden="true">·</span>
              <span>{GARMENT_TYPE_LABELS[product.garment_type]}</span>
              <span aria-hidden="true">·</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                  product.is_active
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-100 text-slate-700",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-current"
                />
                {product.is_active ? "نشط في المتجر" : "مخفي عن المتجر"}
              </span>
              {product.is_featured ? (
                <span className="rounded-full border border-brand/20 bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
                  مميّز
                </span>
              ) : null}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              أُنشئ في {formatDateTime(product.created_at)} · آخر تحديث{" "}
              {formatDateTime(product.updated_at)}
            </p>
          </div>

          {product.is_active ? (
            <Link
              href={`/product/${product.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              معاينة في المتجر
            </Link>
          ) : null}
        </div>
      </header>

      {wasCreated ? (
        <AdminAlert variant="success" title="تم إنشاء المنتج بنجاح">
          أكمل إعداد المنتج الآن: أضف لوناً واحداً على الأقل، ثم أضف المتغيرات
          (المقاسات وكميات المخزون)، وارفع الصور ليظهر المنتج في المتجر.
        </AdminAlert>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="الألوان" value={colors.length} />
        <MiniStat label="المتغيرات" value={variants.length} />
        <MiniStat
          label="إجمالي المخزون النشط"
          value={totalStock}
          tone={totalStock === 0 ? "danger" : "default"}
        />
        <MiniStat
          label={`متغيرات منخفضة (≤ ${LOW_STOCK_THRESHOLD})`}
          value={lowStockCount}
          tone={lowStockCount > 0 ? "warn" : "default"}
        />
      </dl>

      {/* 1. Core product fields */}
      <section
        id="basics"
        aria-labelledby="basics-title"
        className={adminCardClass}
      >
        <div className="mb-5">
          <h2
            id="basics-title"
            className="text-base font-extrabold text-foreground"
          >
            بيانات المنتج الأساسية
          </h2>
          <p className="mt-1 text-xs leading-6 text-muted-foreground">
            العنوان والرابط والتصنيف والسعر والوصف وحالة الظهور في المتجر.
          </p>
        </div>
        <ProductForm
          mode="edit"
          productId={product.id}
          initial={initial}
          categories={categories}
          storefrontHref={
            product.is_active ? `/product/${product.slug}` : null
          }
        />
      </section>

      {/* 2. Colours */}
      <section
        id="colors"
        aria-labelledby="colors-title"
        className={adminCardClass}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="colors-title"
              className="flex items-center gap-2 text-base font-extrabold text-foreground"
            >
              <Palette className="size-5 text-brand" aria-hidden="true" />
              ألوان المنتج
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              أضف ألوان المنتج (مثل: أسود، أبيض، كحلي) مع كود اللون وترتيب
              العرض. يجب إضافة لون واحد على الأقل قبل إضافة المتغيرات.
            </p>
          </div>
          <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-bold text-muted-foreground">
            {colors.length} {colors.length === 1 ? "لون" : "ألوان"}
          </span>
        </div>

        {colors.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-center text-xs leading-6 text-muted-foreground">
            لم تتم إضافة أي لون بعد. استخدم النموذج أدناه لإضافة اللون الأول.
          </p>
        ) : (
          <ul className="mt-5 space-y-4">
            {colors.map((color) => (
              <li
                key={color.id}
                className="rounded-2xl border border-border bg-background p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="size-10 shrink-0 rounded-xl border border-border shadow-inner"
                      style={{ backgroundColor: color.hex_code }}
                    />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-extrabold text-foreground">
                        {color.name}
                        <span
                          dir="ltr"
                          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-muted-foreground"
                        >
                          {color.hex_code}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        ترتيب العرض {color.sort_order} ·{" "}
                        {color.is_active ? "متاح للاختيار" : "غير متاح"}
                        {color.image_path
                          ? ` · صورة: ${fileBaseName(color.image_path)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <InlineActionForm
                    action={deleteColorAction}
                    fields={{
                      product_id: product.id,
                      color_id: color.id,
                    }}
                    label="حذف اللون"
                    pendingLabel="جارٍ الحذف…"
                    confirmMessage={`سيتم حذف اللون «${color.name}» وجميع المتغيرات المرتبطة به ومخزونها. هل أنت متأكد؟`}
                    variant="outline"
                    size="sm"
                    buttonClassName="border-danger/30 text-danger hover:bg-red-50"
                    icon={<Trash2 className="size-4" aria-hidden="true" />}
                  />
                </div>

                <div className="mt-4 border-t border-border/70 pt-4">
                  <ColorForm
                    productId={product.id}
                    color={{
                      id: color.id,
                      name: color.name,
                      hex_code: color.hex_code,
                      image_path: color.image_path,
                      sort_order: color.sort_order,
                      is_active: color.is_active,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Plus className="size-4 text-brand" aria-hidden="true" />
            إضافة لون جديد
          </h3>
          <div className="mt-4">
            <ColorForm productId={product.id} nextSortOrder={colorNextSort} />
          </div>
        </div>
      </section>

      {/* 3. Variants */}
      <section
        id="variants"
        aria-labelledby="variants-title"
        className={adminCardClass}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="variants-title"
              className="flex items-center gap-2 text-base font-extrabold text-foreground"
            >
              <Layers className="size-5 text-brand" aria-hidden="true" />
              المتغيرات والمخزون (اللون × المقاس)
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              عدّل كمية المخزون والسعر الخاص ورمز SKU وحالة التفعيل لكل متغير.
              المتغيرات النشطة فقط تظهر للعملاء في المتجر.
            </p>
          </div>
          <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-bold text-muted-foreground">
            {variants.length}{" "}
            {variants.length === 1 ? "متغير" : "متغيرات"}
          </span>
        </div>

        {colors.length === 0 ? (
          <div className="mt-4">
            <AdminAlert variant="info">
              أضف لوناً واحداً على الأقل إلى المنتج أولاً، ثم عد إلى هذا القسم
              لإضافة المقاسات وكميات المخزون.
            </AdminAlert>
          </div>
        ) : (
          <>
            {lowStockCount > 0 ? (
              <div className="mt-4">
                <AdminAlert variant="warning">
                  يوجد {lowStockCount}{" "}
                  {lowStockCount === 1 ? "متغير نشط" : "متغيرات نشطة"} كميته{" "}
                  {LOW_STOCK_THRESHOLD} أو أقل. راجع كميات المخزون أدناه.
                </AdminAlert>
              </div>
            ) : null}

            {variants.length === 0 ? (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-xs leading-6 text-muted-foreground">
                <TriangleAlert
                  className="mt-1 size-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                لا توجد متغيرات لهذا المنتج بعد. أضف أول متغير (لون + مقاس) من
                النموذج أدناه حتى يظهر المنتج في المتجر.
              </p>
            ) : (
              <div className="mt-5">
                <VariantsTable
                  productId={product.id}
                  colors={colors.map((color) => ({
                    id: color.id,
                    name: color.name,
                    hex_code: color.hex_code,
                    sort_order: color.sort_order,
                    is_active: color.is_active,
                  }))}
                  variants={variants.map((variant) => ({
                    id: variant.id,
                    color_id: variant.color_id,
                    size: variant.size,
                    sku: variant.sku,
                    price_override: variant.price_override,
                    stock_quantity: variant.stock_quantity,
                    is_active: variant.is_active,
                    created_at: variant.created_at,
                  }))}
                  basePriceLabel={basePriceLabel}
                />
              </div>
            )}

            <div className="mt-5">
              <AddVariantForm
                productId={product.id}
                colors={colors.map((color) => ({
                  id: color.id,
                  name: color.name,
                  hex_code: color.hex_code,
                  sort_order: color.sort_order,
                  is_active: color.is_active,
                }))}
                basePriceLabel={basePriceLabel}
              />
            </div>
          </>
        )}
      </section>

      {/* 4. Images */}
      <section
        id="images"
        aria-labelledby="images-title"
        className={adminCardClass}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="images-title"
              className="flex items-center gap-2 text-base font-extrabold text-foreground"
            >
              <ImageIcon className="size-5 text-brand" aria-hidden="true" />
              صور المنتج
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              ارفع صور المنتج مباشرة من جهازك (PNG أو JPG أو WEBP أو AVIF،
              بحد أقصى 4 ميغابايت). تُرفع الصور إلى حاوية product-images
              العامة، والصورة ذات الرقم الأصغر تظهر كصورة رئيسية في المتجر.
            </p>
          </div>
          <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-bold text-muted-foreground">
            {images.length} {images.length === 1 ? "صورة" : "صور"}
          </span>
        </div>

        {images.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-center text-xs leading-6 text-muted-foreground">
            لا توجد صور لهذا المنتج بعد. أضف أول صورة من النموذج أدناه.
          </p>
        ) : (
          <ul className="mt-5 space-y-4">
            {images.map((image) => {
              const url = productImageUrl(image.storage_path);
              return (
                <li
                  key={image.id}
                  className="rounded-2xl border border-border bg-background p-4"
                >
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="w-full shrink-0 overflow-hidden rounded-xl border border-border bg-muted/40 sm:w-40">
                      {url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={url}
                          alt={image.alt ?? product.title}
                          loading="lazy"
                          className="h-32 w-full object-cover"
                        />
                      ) : (
                        <span className="grid h-32 place-items-center text-muted-foreground">
                          <ImageIcon
                            className="size-7"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p
                            dir="ltr"
                            title={image.storage_path}
                            className="truncate text-start text-xs font-extrabold text-foreground"
                          >
                            {fileBaseName(image.storage_path)}
                          </p>
                          <p
                            dir="ltr"
                            title={image.storage_path}
                            className="mt-0.5 truncate text-start text-[11px] text-muted-foreground"
                          >
                            {image.storage_path}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            ترتيب العرض {image.sort_order}
                            {image.alt ? ` · ${image.alt}` : ""}
                          </p>
                        </div>

                        <InlineActionForm
                          action={deleteProductImageAction}
                          fields={{
                            product_id: product.id,
                            image_id: image.id,
                          }}
                          label="حذف الصورة"
                          pendingLabel="جارٍ الحذف…"
                          confirmMessage="هل تريد حذف هذه الصورة من المنتج؟"
                          variant="outline"
                          size="sm"
                          buttonClassName="border-danger/30 text-danger hover:bg-red-50"
                          icon={
                            <Trash2 className="size-4" aria-hidden="true" />
                          }
                        />
                      </div>

                      <div className="mt-4 border-t border-border/70 pt-4">
                        <ImageForm
                          productId={product.id}
                          image={{
                            id: image.id,
                            storage_path: image.storage_path,
                            alt: image.alt,
                            sort_order: image.sort_order,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Plus className="size-4 text-brand" aria-hidden="true" />
            إضافة صورة جديدة
          </h3>
          <div className="mt-4">
            <ImageForm productId={product.id} nextSortOrder={imageNextSort} />
          </div>
        </div>
      </section>

      {/* 5. Danger zone */}
      <section
        aria-labelledby="danger-title"
        className="rounded-2xl border border-danger/30 bg-red-50/40 p-5 sm:p-6"
      >
        <h2
          id="danger-title"
          className="flex items-center gap-2 text-base font-extrabold text-danger"
        >
          <Trash2 className="size-5" aria-hidden="true" />
          منطقة الخطر
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-6 text-muted-foreground">
          حذف المنتج يزيل نهائياً جميع ألوانه ومتغيراته ومخزونه وصوره من
          الكتالوج. لا يمكن التراجع عن هذا الإجراء.
        </p>
        <div className="mt-4">
          <InlineActionForm
            action={deleteProductAction}
            fields={{ product_id: product.id }}
            label="حذف المنتج نهائياً"
            pendingLabel="جارٍ حذف المنتج…"
            confirmMessage={`سيتم حذف المنتج «${product.title}» وجميع ألوانه ومتغيراته وصوره نهائياً. هل أنت متأكد؟`}
            variant="outline"
            size="md"
            buttonClassName="border-danger/40 bg-background text-danger hover:bg-red-50"
            icon={<Trash2 className="size-4" aria-hidden="true" />}
          />
        </div>
      </section>
    </div>
  );
}

export default function AdminProductEditorPage({
  params,
  searchParams,
}: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل المنتج…" />}>
      <ProductEditorContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
