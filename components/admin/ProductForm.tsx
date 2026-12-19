"use client";

import { useActionState, useState } from "react";
import { ChevronDown, PackagePlus, Save } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { buttonVariants } from "@/components/ui/button";
import {
  createProductAction,
  updateProductAction,
} from "@/lib/admin/product-actions";
import {
  adminCheckboxClass,
  adminHintClass,
  adminInputClass,
  adminLabelClass,
  adminSelectClass,
  adminTextareaClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import {
  GARMENT_TYPE_VALUES,
  PRODUCT_KIND_VALUES,
} from "@/lib/admin/validation";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import type { GarmentType, ProductKind } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

export type ProductFormInitial = {
  title: string;
  slug: string;
  kind: ProductKind;
  garment_type: GarmentType;
  category_id: string;
  description: string;
  base_price: string;
  compare_at_price: string;
  print_file_path: string;
  tags: string;
  is_featured: boolean;
  is_active: boolean;
};

export type ProductCategoryOption = {
  id: string;
  name: string;
  slug: string;
};

type ProductFormProps = {
  mode: "create" | "edit";
  productId?: string;
  initial: ProductFormInitial;
  categories: ProductCategoryOption[];
  /** Live storefront href shown as a shortcut when editing. */
  storefrontHref?: string | null;
};

const KIND_HINTS: Record<ProductKind, string> = {
  ready_made: "قطعة جاهزة للشراء مباشرة من المتجر.",
  blank: "قطعة فارغة يفتحها العميل في استوديو التصميم ويطبع تصميمه عليها.",
};

/** Core product fields form shared by the "new product" and "edit" pages. */
export function ProductForm({
  mode,
  productId,
  initial,
  categories,
  storefrontHref,
}: ProductFormProps) {
  const action = mode === "create" ? createProductAction : updateProductAction;
  const [state, formAction, pending] = useActionState(
    action,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [values, setValues] = useState<ProductFormInitial>(initial);
  const [dirty, setDirty] = useState(false);

  function update<K extends keyof ProductFormInitial>(
    key: K,
    value: ProductFormInitial[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setDirty(true);
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty;

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setDirty(false)}
      className="space-y-5"
    >
      {mode === "edit" && productId ? (
        <input type="hidden" name="product_id" value={productId} />
      ) : null}

      {showSuccess ? (
        <AdminAlert variant="success">{state.message}</AdminAlert>
      ) : null}
      {state.status === "error" ? (
        <AdminAlert variant="error">{state.message}</AdminAlert>
      ) : null}
      {mode === "create" ? (
        <AdminAlert variant="info">
          بعد إنشاء المنتج ستنتقل تلقائياً إلى صفحته لإضافة الألوان والمتغيرات
          (المقاسات والمخزون) والصور.
        </AdminAlert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="product-title" className={adminLabelClass}>
            عنوان المنتج
          </label>
          <input
            id="product-title"
            name="title"
            type="text"
            required
            maxLength={120}
            placeholder="مثال: تيشيرت قطني كلاسيك"
            value={values.title}
            onChange={(event) => update("title", event.target.value)}
            aria-invalid={fieldErrors?.title ? true : undefined}
            aria-describedby={fieldErrors?.title ? "product-title-error" : undefined}
            className={adminInputClass}
          />
          <AdminFieldError
            id="product-title-error"
            message={fieldErrors?.title}
          />
        </div>

        <div>
          <label htmlFor="product-slug" className={adminLabelClass}>
            رابط المنتج (slug)
          </label>
          <input
            id="product-slug"
            name="slug"
            type="text"
            dir="ltr"
            required
            maxLength={80}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="classic-tshirt"
            value={values.slug}
            onChange={(event) => update("slug", event.target.value)}
            aria-invalid={fieldErrors?.slug ? true : undefined}
            aria-describedby={
              fieldErrors?.slug ? "product-slug-error" : "product-slug-hint"
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError id="product-slug-error" message={fieldErrors?.slug} />
          <p id="product-slug-hint" className={adminHintClass}>
            أحرف إنجليزية صغيرة وأرقام وشرطات فقط، ويجب أن يكون فريداً لكل
            المنتجات (مثال: classic-tshirt).
          </p>
        </div>

        <div>
          <label htmlFor="product-category" className={adminLabelClass}>
            التصنيف
          </label>
          <div className="relative">
            <select
              id="product-category"
              name="category_id"
              value={values.category_id}
              onChange={(event) => update("category_id", event.target.value)}
              aria-invalid={fieldErrors?.category_id ? true : undefined}
              aria-describedby={
                fieldErrors?.category_id
                  ? "product-category-error"
                  : undefined
              }
              className={adminSelectClass}
            >
              <option value="">بدون تصنيف</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          <AdminFieldError
            id="product-category-error"
            message={fieldErrors?.category_id}
          />
        </div>

        <div>
          <label htmlFor="product-kind" className={adminLabelClass}>
            نوع المنتج
          </label>
          <div className="relative">
            <select
              id="product-kind"
              name="kind"
              value={values.kind}
              onChange={(event) =>
                update("kind", event.target.value as ProductKind)
              }
              aria-describedby="product-kind-hint"
              className={adminSelectClass}
            >
              {PRODUCT_KIND_VALUES.map((value) => (
                <option key={value} value={value}>
                  {PRODUCT_KIND_LABELS[value]}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          <p id="product-kind-hint" className={adminHintClass}>
            {KIND_HINTS[values.kind]}
          </p>
        </div>

        <div>
          <label htmlFor="product-garment" className={adminLabelClass}>
            نوع القطعة
          </label>
          <div className="relative">
            <select
              id="product-garment"
              name="garment_type"
              value={values.garment_type}
              onChange={(event) =>
                update("garment_type", event.target.value as GarmentType)
              }
              className={adminSelectClass}
            >
              {GARMENT_TYPE_VALUES.map((value) => (
                <option key={value} value={value}>
                  {GARMENT_TYPE_LABELS[value]}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </div>

        <div>
          <label htmlFor="product-base-price" className={adminLabelClass}>
            السعر الأساسي (بالدولار)
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground"
            >
              $
            </span>
            <input
              id="product-base-price"
              name="base_price"
              type="text"
              dir="ltr"
              inputMode="decimal"
              required
              placeholder="15.00"
              value={values.base_price}
              onChange={(event) => update("base_price", event.target.value)}
              aria-invalid={fieldErrors?.base_price ? true : undefined}
              aria-describedby={
                fieldErrors?.base_price ? "product-base-price-error" : undefined
              }
              className={cn(adminInputClass, "ps-8 text-start")}
            />
          </div>
          <AdminFieldError
            id="product-base-price-error"
            message={fieldErrors?.base_price}
          />
        </div>

        <div>
          <label htmlFor="product-compare-price" className={adminLabelClass}>
            السعر قبل الخصم (اختياري)
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground"
            >
              $
            </span>
            <input
              id="product-compare-price"
              name="compare_at_price"
              type="text"
              dir="ltr"
              inputMode="decimal"
              placeholder="20.00"
              value={values.compare_at_price}
              onChange={(event) =>
                update("compare_at_price", event.target.value)
              }
              aria-invalid={fieldErrors?.compare_at_price ? true : undefined}
              aria-describedby={
                fieldErrors?.compare_at_price
                  ? "product-compare-price-error"
                  : "product-compare-price-hint"
              }
              className={cn(adminInputClass, "ps-8 text-start")}
            />
          </div>
          <AdminFieldError
            id="product-compare-price-error"
            message={fieldErrors?.compare_at_price}
          />
          <p id="product-compare-price-hint" className={adminHintClass}>
            اتركه فارغاً إن لم يكن هناك خصم. يظهر مشطوباً بجانب السعر.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="product-description" className={adminLabelClass}>
            الوصف
          </label>
          <textarea
            id="product-description"
            name="description"
            rows={4}
            maxLength={2000}
            placeholder="وصف مختصر للقطعة وخامة القماش ومميزاتها…"
            value={values.description}
            onChange={(event) => update("description", event.target.value)}
            aria-invalid={fieldErrors?.description ? true : undefined}
            aria-describedby={
              fieldErrors?.description ? "product-description-error" : undefined
            }
            className={adminTextareaClass}
          />
          <AdminFieldError
            id="product-description-error"
            message={fieldErrors?.description}
          />
        </div>

        <div>
          <label htmlFor="product-tags" className={adminLabelClass}>
            الوسوم (اختياري)
          </label>
          <input
            id="product-tags"
            name="tags"
            type="text"
            maxLength={500}
            placeholder="قطن، صيفي، كلاسيك"
            value={values.tags}
            onChange={(event) => update("tags", event.target.value)}
            aria-invalid={fieldErrors?.tags ? true : undefined}
            aria-describedby={
              fieldErrors?.tags ? "product-tags-error" : "product-tags-hint"
            }
            className={adminInputClass}
          />
          <AdminFieldError id="product-tags-error" message={fieldErrors?.tags} />
          <p id="product-tags-hint" className={adminHintClass}>
            افصل بين الوسوم بفواصل (أو أسطر جديدة). حتى 12 وسماً، 40 حرفاً لكل
            وسم.
          </p>
        </div>

        <div>
          <label htmlFor="product-print-file" className={adminLabelClass}>
            مسار ملف الطباعة (اختياري)
          </label>
          <input
            id="product-print-file"
            name="print_file_path"
            type="text"
            dir="ltr"
            maxLength={300}
            placeholder="designs/classic-print.png"
            value={values.print_file_path}
            onChange={(event) => update("print_file_path", event.target.value)}
            aria-invalid={fieldErrors?.print_file_path ? true : undefined}
            aria-describedby={
              fieldErrors?.print_file_path
                ? "product-print-file-error"
                : "product-print-file-hint"
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id="product-print-file-error"
            message={fieldErrors?.print_file_path}
          />
          <p id="product-print-file-hint" className={adminHintClass}>
            مسار ملف داخل حاوية print-files الخاصة (إن وُجد تصميم جاهز للطباعة).
          </p>
        </div>
      </div>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">حالة المنتج</legend>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 transition-colors hover:bg-muted/40">
          <input
            type="checkbox"
            name="is_active"
            checked={values.is_active}
            onChange={(event) => update("is_active", event.target.checked)}
            className={cn(adminCheckboxClass, "mt-0.5")}
          />
          <span>
            <span className="block text-sm font-bold text-foreground">
              منتج نشط
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              عند التفعيل يظهر المنتج في المتجر للعملاء. ألغِ التحديد لإخفائه مؤقتاً.
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-3.5 transition-colors hover:bg-muted/40">
          <input
            type="checkbox"
            name="is_featured"
            checked={values.is_featured}
            onChange={(event) => update("is_featured", event.target.checked)}
            className={cn(adminCheckboxClass, "mt-0.5")}
          />
          <span>
            <span className="block text-sm font-bold text-foreground">
              منتج مميّز
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              يظهر في قسم المنتجات المميّزة بالصفحة الرئيسية.
            </span>
          </span>
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <AdminSubmitButton
          pending={pending}
          pendingLabel={
            mode === "create" ? "جارٍ إنشاء المنتج…" : "جارٍ حفظ المنتج…"
          }
        >
          {mode === "create" ? (
            <PackagePlus className="size-4" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {mode === "create" ? "إنشاء المنتج ومتابعة الإعداد" : "حفظ بيانات المنتج"}
        </AdminSubmitButton>

        {storefrontHref ? (
          <a
            href={storefrontHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            معاينة في المتجر
          </a>
        ) : null}
      </div>
    </form>
  );
}
