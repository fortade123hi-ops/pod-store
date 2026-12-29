"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/admin/audit";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import {
  parseInteger,
  parseUsdToCents,
  toLatinDigits,
} from "@/lib/admin/format";
import type { AdminActionState } from "@/lib/admin/types";
import {
  PRODUCT_IMAGE_UPLOAD,
  VARIANT_LIMITS,
  colorFormSchema,
  firstFieldErrors,
  productFormSchema,
  productImageFormSchema,
  productImageUploadSchema,
} from "@/lib/admin/validation";
import type { ApparelSize } from "@/lib/catalog/types";
import { CATALOG_CACHE_TAG } from "@/lib/catalog/queries";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatUsdCents,
  formatUsdCentsOrNone,
  notifyStoreChange,
} from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readCheckbox(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

function parseId(raw: string): string | null {
  const value = raw.trim();
  if (value.length === 0 || value.length > 64) return null;
  return value;
}

const INVALID_ID_MESSAGE = "معرّف غير صالح. يرجى تحديث الصفحة والمحاولة مرة أخرى.";
const GENERIC_ERROR = "تعذر حفظ التغييرات. يرجى المحاولة مرة أخرى.";

const SIZE_VALUES = [
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "XXXL",
] as const satisfies readonly ApparelSize[];

type DbErrorLike = { code?: string | null; message?: string | null };

function logDbError(context: string, error: DbErrorLike): void {
  console.error(
    `[admin/products] ${context}: ${error.code ?? "?"} ${error.message ?? ""}`,
  );
}

type ProductImageMime = (typeof PRODUCT_IMAGE_UPLOAD.acceptedTypes)[number];

const PRODUCT_IMAGE_EXTENSIONS: Record<ProductImageMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
};

function asciiAt(buffer: Uint8Array, offset: number, text: string): boolean {
  if (buffer.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (buffer[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

/** Identify the real image type from its magic bytes (never trust the MIME alone). */
function detectProductImageMime(buffer: Uint8Array): ProductImageMime | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (asciiAt(buffer, 0, "RIFF") && asciiAt(buffer, 8, "WEBP")) {
    return "image/webp";
  }
  // AVIF is an ISO-BMFF file: `....ftyp` followed by major brand (8), minor
  // version (12) and compatible brands (16+). Any `avif`/`avis` brand counts.
  if (asciiAt(buffer, 4, "ftyp")) {
    const boxSize =
      ((buffer[0] << 24) |
        (buffer[1] << 16) |
        (buffer[2] << 8) |
        buffer[3]) >>>
      0;
    const limit = Math.min(buffer.length, Math.max(16, Math.min(boxSize, 64)));
    for (let offset = 8; offset + 4 <= limit; offset += 4) {
      if (offset === 12) continue;
      if (
        asciiAt(buffer, offset, "avif") ||
        asciiAt(buffer, offset, "avis")
      ) {
        return "image/avif";
      }
    }
  }
  return null;
}

const IMAGE_REQUIRED_MESSAGE = "يرجى اختيار ملف صورة للرفع.";
const IMAGE_TYPE_MESSAGE =
  "صيغة الصورة غير مدعومة. الصيغ المسموحة: PNG أو JPG أو WEBP أو AVIF.";
const IMAGE_SIZE_MESSAGE =
  "حجم الصورة أكبر من المسموح (4 ميغابايت كحد أقصى).";
const IMAGE_INVALID_MESSAGE =
  "الملف المختار ليس صورة صالحة بالصيغة المحددة. يرجى اختيار صورة PNG أو JPG أو WEBP أو AVIF سليمة.";
const IMAGE_UPLOAD_FAILED_MESSAGE =
  "تعذّر رفع الصورة إلى التخزين. يرجى المحاولة مرة أخرى.";

/** Expire the cached catalog and refresh every affected page immediately. */
function revalidateCatalog(productId?: string): void {
  // `updateTag` expires the tag immediately (no stale-while-revalidate), so
  // storefront changes show up on the very next page view.
  updateTag(CATALOG_CACHE_TAG);
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  if (productId) revalidatePath(`/admin/products/${productId}`);
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/(storefront)/product/[slug]", "page");
}

type AdminSupabase = ReturnType<typeof createAdminClient>;

/** Load a product's title for Telegram change notifications. */
async function loadProductTitle(
  supabase: AdminSupabase,
  productId: string,
): Promise<string> {
  const { data } = await supabase
    .from("products")
    .select("title")
    .eq("id", productId)
    .maybeSingle();
  return data?.title ?? "منتج";
}

/* ------------------------------------------------------------------ */
/* Products                                                            */
/* ------------------------------------------------------------------ */

/**
 * Create a new product, then redirect to its edit page so colours, variants
 * and images can be added.
 */
export async function createProductAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const parsed = productFormSchema.safeParse({
    title: readString(formData, "title"),
    slug: readString(formData, "slug"),
    kind: readString(formData, "kind"),
    garment_type: readString(formData, "garment_type"),
    category_id: readString(formData, "category_id"),
    description: readString(formData, "description"),
    base_price: readString(formData, "base_price"),
    compare_at_price: readString(formData, "compare_at_price"),
    print_file_path: readString(formData, "print_file_path"),
    tags: readString(formData, "tags"),
    is_featured: readCheckbox(formData, "is_featured"),
    is_active: readCheckbox(formData, "is_active"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  let createdId: string | null = null;
  try {
    const supabase = createAdminClient();
    const payload: TablesInsert<"products"> = { ...parsed.data };
    const { data, error } = await supabase
      .from("products")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      logDbError("create product", error);
      if (error.code === "23505") {
        return {
          status: "error",
          message: "يوجد منتج آخر بالرابط (slug) نفسه.",
          fieldErrors: {
            slug: "هذا الرابط (slug) مستخدم بالفعل. يرجى اختيار رابط آخر.",
          },
        };
      }
      if (error.code === "23503") {
        return {
          status: "error",
          message: "التصنيف المحدد غير موجود.",
          fieldErrors: { category_id: "يرجى اختيار تصنيف صحيح." },
        };
      }
      if (error.code === "23514") {
        return {
          status: "error",
          message: "بعض القيم المدخلة غير صالحة. يرجى مراجعة الحقول.",
          fieldErrors: {
            slug: "الرابط يجب أن يتكوّن من أحرف إنجليزية صغيرة وأرقام وشرطات فقط.",
          },
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }
    createdId = data?.id ?? null;
    if (!createdId) {
      return { status: "error", message: GENERIC_ERROR };
    }
  } catch (error) {
    console.error("[admin/products] create product threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "product.create",
    entityType: "product",
    entityId: createdId,
    summary: `إضافة منتج «${parsed.data.title}» (${parsed.data.slug})`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "➕",
      title: "تمت إضافة منتج جديد",
      source: "admin",
      details: [
        { label: "المنتج", value: parsed.data.title },
        { label: "الرابط", value: parsed.data.slug },
        { label: "السعر", value: formatUsdCents(parsed.data.base_price) },
        { label: "الحالة", value: parsed.data.is_active ? "نشط" : "غير نشط" },
      ],
    }),
  );

  revalidateCatalog(createdId);
  redirect(`/admin/products/${createdId}?created=1`);
}

/** Update an existing product's core fields. */
export async function updateProductAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const parsed = productFormSchema.safeParse({
    title: readString(formData, "title"),
    slug: readString(formData, "slug"),
    kind: readString(formData, "kind"),
    garment_type: readString(formData, "garment_type"),
    category_id: readString(formData, "category_id"),
    description: readString(formData, "description"),
    base_price: readString(formData, "base_price"),
    compare_at_price: readString(formData, "compare_at_price"),
    print_file_path: readString(formData, "print_file_path"),
    tags: readString(formData, "tags"),
    is_featured: readCheckbox(formData, "is_featured"),
    is_active: readCheckbox(formData, "is_active"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  let previousProduct: Pick<
    Tables<"products">,
    | "title"
    | "slug"
    | "kind"
    | "garment_type"
    | "category_id"
    | "description"
    | "base_price"
    | "compare_at_price"
    | "print_file_path"
    | "tags"
    | "is_active"
    | "is_featured"
  > | null = null;

  try {
    const supabase = createAdminClient();
    const { data: existingProduct } = await supabase
      .from("products")
      .select(
        "title, slug, kind, garment_type, category_id, description, base_price, compare_at_price, print_file_path, tags, is_active, is_featured",
      )
      .eq("id", productId)
      .maybeSingle();
    previousProduct = existingProduct ?? null;

    const payload: TablesUpdate<"products"> = { ...parsed.data };
    const { data, error } = await supabase
      .from("products")
      .update(payload)
      .eq("id", productId)
      .select("id");

    if (error) {
      logDbError("update product", error);
      if (error.code === "23505") {
        return {
          status: "error",
          message: "يوجد منتج آخر بالرابط (slug) نفسه.",
          fieldErrors: {
            slug: "هذا الرابط (slug) مستخدم بالفعل. يرجى اختيار رابط آخر.",
          },
        };
      }
      if (error.code === "23503") {
        return {
          status: "error",
          message: "التصنيف المحدد غير موجود.",
          fieldErrors: { category_id: "يرجى اختيار تصنيف صحيح." },
        };
      }
      if (error.code === "23514") {
        return {
          status: "error",
          message: "بعض القيم المدخلة غير صالحة. يرجى مراجعة الحقول.",
          fieldErrors: {
            slug: "الرابط يجب أن يتكوّن من أحرف إنجليزية صغيرة وأرقام وشرطات فقط.",
          },
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data || data.length === 0) {
      return {
        status: "error",
        message: "لم يتم العثور على المنتج المطلوب. ربما تم حذفه.",
      };
    }
  } catch (error) {
    console.error("[admin/products] update product threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  const nextProduct = parsed.data;
  const productChanges: string[] = [];
  const sameTags = (a: string[] | null, b: string[]): boolean => {
    const left = a ?? [];
    return (
      left.length === b.length && left.every((tag, index) => tag === b[index])
    );
  };
  if (previousProduct) {
    if (previousProduct.title !== nextProduct.title) {
      productChanges.push(
        `• الاسم: ${previousProduct.title} → ${nextProduct.title}`,
      );
    }
    if (previousProduct.slug !== nextProduct.slug) {
      productChanges.push(
        `• الرابط: ${previousProduct.slug} → ${nextProduct.slug}`,
      );
    }
    if (previousProduct.kind !== nextProduct.kind) {
      productChanges.push(
        `• النوع: ${PRODUCT_KIND_LABELS[previousProduct.kind]} → ${PRODUCT_KIND_LABELS[nextProduct.kind]}`,
      );
    }
    if (previousProduct.garment_type !== nextProduct.garment_type) {
      productChanges.push(
        `• القطعة: ${GARMENT_TYPE_LABELS[previousProduct.garment_type]} → ${GARMENT_TYPE_LABELS[nextProduct.garment_type]}`,
      );
    }
    if ((previousProduct.category_id ?? null) !== nextProduct.category_id) {
      productChanges.push("• التصنيف: تم التحديث");
    }
    if ((previousProduct.description ?? null) !== nextProduct.description) {
      productChanges.push("• الوصف: تم التحديث");
    }
    if (previousProduct.base_price !== nextProduct.base_price) {
      productChanges.push(
        `• السعر: ${formatUsdCents(previousProduct.base_price)} → ${formatUsdCents(nextProduct.base_price)}`,
      );
    }
    if (
      (previousProduct.compare_at_price ?? null) !==
      nextProduct.compare_at_price
    ) {
      productChanges.push(
        `• السعر قبل الخصم: ${formatUsdCentsOrNone(previousProduct.compare_at_price)} → ${formatUsdCentsOrNone(nextProduct.compare_at_price)}`,
      );
    }
    if (
      (previousProduct.print_file_path ?? null) !==
      nextProduct.print_file_path
    ) {
      productChanges.push("• ملف الطباعة: تم التحديث");
    }
    if (!sameTags(previousProduct.tags, nextProduct.tags)) {
      productChanges.push(
        `• الوسوم: ${(previousProduct.tags ?? []).join("، ") || "—"} → ${nextProduct.tags.join("، ") || "—"}`,
      );
    }
    if (previousProduct.is_active !== nextProduct.is_active) {
      productChanges.push(
        `• الحالة: ${previousProduct.is_active ? "نشط" : "غير نشط"} → ${nextProduct.is_active ? "نشط" : "غير نشط"}`,
      );
    }
    if (previousProduct.is_featured !== nextProduct.is_featured) {
      productChanges.push(
        `• مميز: ${previousProduct.is_featured ? "نعم" : "لا"} → ${nextProduct.is_featured ? "نعم" : "لا"}`,
      );
    }
  }
  recordAdminAudit(admin, {
    action: "product.update",
    entityType: "product",
    entityId: productId,
    summary: `تعديل المنتج «${nextProduct.title}»${
      productChanges.length > 0
        ? `: ${productChanges.join(" ")}`
        : " (بدون تغييرات)"
    }`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "✏️",
      title: "تم تعديل منتج",
      source: "admin",
      details: [
        { label: "المنتج", value: nextProduct.title },
        { label: "السعر", value: formatUsdCents(nextProduct.base_price) },
        {
          label: "الحالة",
          value: nextProduct.is_active ? "نشط" : "غير نشط",
        },
      ],
      lines:
        productChanges.length > 0
          ? productChanges
          : ["تم حفظ بيانات المنتج (بدون تغييرات)."],
    }),
  );

  revalidateCatalog(productId);
  return { status: "success", message: "تم حفظ بيانات المنتج بنجاح." };
}

/** Delete a product (colours, variants and images cascade in the database). */
export async function deleteProductAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let imagePathsToRemove: string[] = [];
  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    productTitle = await loadProductTitle(supabase, productId);
    const { data: imageRows } = await supabase
      .from("product_images")
      .select("storage_path")
      .eq("product_id", productId);
    imagePathsToRemove = (imageRows ?? [])
      .map((row) => row.storage_path)
      .filter((path) => path.startsWith(`products/${productId}/`));

    const { data, error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .select("id");

    if (error) {
      logDbError("delete product", error);
      return {
        status: "error",
        message: "تعذر حذف المنتج. يرجى المحاولة مرة أخرى.",
      };
    }
    if (!data || data.length === 0) {
      return {
        status: "error",
        message: "لم يتم العثور على المنتج المطلوب. ربما تم حذفه بالفعل.",
      };
    }

    // Best-effort cleanup of the product's uploaded image objects now that the
    // rows have cascaded. Never block the delete if storage cleanup fails.
    if (imagePathsToRemove.length > 0) {
      const { data: stillReferenced } = await supabase
        .from("product_images")
        .select("storage_path")
        .in("storage_path", imagePathsToRemove);
      const inUse = new Set((stillReferenced ?? []).map((row) => row.storage_path));
      const orphanPaths = imagePathsToRemove.filter((path) => !inUse.has(path));
      if (orphanPaths.length > 0) {
        const { error: removeError } = await supabase.storage
          .from(PRODUCT_IMAGE_UPLOAD.bucket)
          .remove(orphanPaths);
        if (removeError) {
          console.error(
            "[admin/products] cleanup of deleted product images failed:",
            removeError.message,
          );
        }
      }
    }
  } catch (error) {
    console.error("[admin/products] delete product threw:", error);
    return {
      status: "error",
      message: "تعذر حذف المنتج. يرجى المحاولة مرة أخرى.",
    };
  }

  recordAdminAudit(admin, {
    action: "product.delete",
    entityType: "product",
    entityId: productId,
    summary: `حذف منتج «${productTitle}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🗑",
      title: "تم حذف منتج",
      source: "admin",
      details: [{ label: "المنتج", value: productTitle }],
    }),
  );

  revalidateCatalog();
  revalidatePath("/admin/products");
  redirect("/admin/products?deleted=1");
}

/* ------------------------------------------------------------------ */
/* Product colours                                                     */
/* ------------------------------------------------------------------ */

/** Add a new colour to a product or update an existing one. */
export async function saveColorAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const rawColorId = readString(formData, "color_id").trim();
  const isUpdate = rawColorId !== "";
  const colorId = isUpdate ? parseId(rawColorId) : null;
  if (isUpdate && !colorId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const parsed = colorFormSchema.safeParse({
    name: readString(formData, "name"),
    hex_code: readString(formData, "hex_code"),
    image_path: readString(formData, "image_path"),
    sort_order: readString(formData, "sort_order"),
    is_active: readCheckbox(formData, "is_active"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    const payload = {
      product_id: productId,
      name: parsed.data.name,
      hex_code: parsed.data.hex_code,
      image_path: parsed.data.image_path,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
    };

    const { data, error } = isUpdate
      ? await supabase
          .from("product_colors")
          .update(payload)
          .eq("id", colorId as string)
          .eq("product_id", productId)
          .select("id")
      : await supabase
          .from("product_colors")
          .insert(payload)
          .select("id")
          .single();

    if (error) {
      logDbError("save color", error);
      if (error.code === "23505") {
        return {
          status: "error",
          message: "يوجد لون بهذا الاسم لهذا المنتج بالفعل.",
          fieldErrors: { name: "اسم اللون مستخدم لهذا المنتج. اختر اسماً آخر." },
        };
      }
      if (error.code === "23503") {
        return {
          status: "error",
          message: "لم يتم العثور على المنتج المطلوب. ربما تم حذفه.",
        };
      }
      if (error.code === "23514" || error.code === "22P02") {
        return {
          status: "error",
          message: "كود اللون غير صالح.",
          fieldErrors: { hex_code: "أدخل كود لون صحيحاً (مثال: #059669)." },
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }

    if (isUpdate) {
      const rows = data as Array<{ id: string }> | null;
      if (!rows || rows.length === 0) {
        return {
          status: "error",
          message: "لم يتم العثور على اللون المطلوب. ربما تم حذفه.",
        };
      }
    } else if (!data) {
      return { status: "error", message: GENERIC_ERROR };
    }
    productTitle = await loadProductTitle(supabase, productId);
  } catch (error) {
    console.error("[admin/products] save color threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "product_color.save",
    entityType: "product_color",
    entityId: colorId,
    summary: `${isUpdate ? "تعديل" : "إضافة"} لون «${parsed.data.name}» (${parsed.data.hex_code}) للمنتج «${productTitle}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🎨",
      title: isUpdate ? "تم تعديل لون منتج" : "تمت إضافة لون لمنتج",
      source: "admin",
      details: [
        { label: "المنتج", value: productTitle },
        {
          label: "اللون",
          value: `${parsed.data.name} (${parsed.data.hex_code})`,
        },
        { label: "الحالة", value: parsed.data.is_active ? "نشط" : "غير نشط" },
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    status: "success",
    message: isUpdate ? "تم حفظ اللون بنجاح." : "تمت إضافة اللون بنجاح.",
  };
}

/** Delete a colour; its variants are removed by the cascade. */
export async function deleteColorAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  const colorId = parseId(readString(formData, "color_id"));
  if (!productId || !colorId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let productTitle = "منتج";
  let colorName = "لون";

  try {
    const supabase = createAdminClient();
    const [productRes, colorRes] = await Promise.all([
      supabase.from("products").select("title").eq("id", productId).maybeSingle(),
      supabase
        .from("product_colors")
        .select("name")
        .eq("id", colorId)
        .eq("product_id", productId)
        .maybeSingle(),
    ]);
    productTitle = productRes.data?.title ?? "منتج";
    colorName = colorRes.data?.name ?? "لون";

    const { data, error } = await supabase
      .from("product_colors")
      .delete()
      .eq("id", colorId)
      .eq("product_id", productId)
      .select("id");

    if (error) {
      logDbError("delete color", error);
      return {
        status: "error",
        message: "تعذر حذف اللون. يرجى المحاولة مرة أخرى.",
      };
    }
    if (!data || data.length === 0) {
      return {
        status: "error",
        message: "لم يتم العثور على اللون المطلوب. ربما تم حذفه بالفعل.",
      };
    }
  } catch (error) {
    console.error("[admin/products] delete color threw:", error);
    return {
      status: "error",
      message: "تعذر حذف اللون. يرجى المحاولة مرة أخرى.",
    };
  }

  recordAdminAudit(admin, {
    action: "product_color.delete",
    entityType: "product_color",
    entityId: colorId,
    summary: `حذف لون «${colorName}» من المنتج «${productTitle}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🗑",
      title: "تم حذف لون من منتج",
      source: "admin",
      details: [
        { label: "المنتج", value: productTitle },
        { label: "اللون", value: colorName },
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    status: "success",
    message: "تم حذف اللون ومتغيراته بنجاح.",
  };
}

/* ------------------------------------------------------------------ */
/* Product variants                                                    */
/* ------------------------------------------------------------------ */

/**
 * Save the whole variants table of a product: updates stock, price override,
 * SKU and active flag for every existing variant, and deletes rows marked
 * with `remove_{id}`.
 */
export async function saveVariantsAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const fieldErrors: Record<string, string> = {};
  const toDelete: string[] = [];
  const toUpdate: Array<{
    id: string;
    patch: TablesUpdate<"product_variants">;
  }> = [];
  const variantChanges: string[] = [];
  const removedVariants: string[] = [];
  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    const [variantsRes, productRes, colorsRes] = await Promise.all([
      supabase
        .from("product_variants")
        .select(
          "id, color_id, size, stock_quantity, price_override, sku, is_active",
        )
        .eq("product_id", productId),
      supabase.from("products").select("title").eq("id", productId).maybeSingle(),
      supabase
        .from("product_colors")
        .select("id, name")
        .eq("product_id", productId),
    ]);

    if (variantsRes.error) {
      logDbError("load variants", variantsRes.error);
      return { status: "error", message: GENERIC_ERROR };
    }
    productTitle = productRes.data?.title ?? "منتج";
    const colorNames = new Map(
      (colorsRes.data ?? []).map((color) => [color.id, color.name]),
    );
    const variantLabel = (colorId: string, size: string) =>
      `${colorNames.get(colorId) ?? "لون"} / ${size}`;

    for (const variant of variantsRes.data ?? []) {
      const label = variantLabel(variant.color_id, variant.size);
      if (readCheckbox(formData, `remove_${variant.id}`)) {
        toDelete.push(variant.id);
        removedVariants.push(`• ${label} — تم حذف المتغير`);
        continue;
      }

      const stock = parseInteger(readString(formData, `stock_${variant.id}`), {
        min: 0,
        max: VARIANT_LIMITS.stockMax,
      });
      if (stock === null) {
        fieldErrors[`stock_${variant.id}`] =
          "أدخل كمية مخزون صحيحة (رقم صحيح 0 أو أكثر).";
      }

      const priceRaw = toLatinDigits(
        readString(formData, `price_${variant.id}`),
      ).trim();
      const priceOverride =
        priceRaw === "" ? null : parseUsdToCents(priceRaw);
      if (priceRaw !== "" && priceOverride === null) {
        fieldErrors[`price_${variant.id}`] =
          "أدخل سعراً صحيحاً بالدولار أو اتركه فارغاً (مثال: 18.00).";
      }

      const rawSku = readString(formData, `sku_${variant.id}`).trim();
      const sku = rawSku === "" ? null : rawSku;
      if (sku && sku.length > VARIANT_LIMITS.skuMaxLength) {
        fieldErrors[`sku_${variant.id}`] =
          `رمز SKU يجب ألا يتجاوز ${VARIANT_LIMITS.skuMaxLength} حرفاً.`;
      }

      if (
        stock !== null &&
        !fieldErrors[`price_${variant.id}`] &&
        !fieldErrors[`sku_${variant.id}`]
      ) {
        const isActive = readCheckbox(formData, `active_${variant.id}`);
        toUpdate.push({
          id: variant.id,
          patch: {
            stock_quantity: stock,
            price_override: priceOverride,
            sku,
            is_active: isActive,
          },
        });

        const bits: string[] = [];
        if (variant.stock_quantity !== stock) {
          bits.push(`المخزون: ${variant.stock_quantity} → ${stock}`);
        }
        if ((variant.price_override ?? null) !== priceOverride) {
          bits.push(
            `السعر الخاص: ${formatUsdCentsOrNone(variant.price_override)} → ${formatUsdCentsOrNone(priceOverride)}`,
          );
        }
        if ((variant.sku ?? null) !== sku) {
          bits.push(`SKU: ${variant.sku ?? "—"} → ${sku ?? "—"}`);
        }
        if (variant.is_active !== isActive) {
          bits.push(
            `الحالة: ${variant.is_active ? "نشط" : "متوقف"} → ${isActive ? "نشط" : "متوقف"}`,
          );
        }
        if (bits.length > 0) {
          variantChanges.push(`• ${label} — ${bits.join("، ")}`);
        }
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        status: "error",
        message: "يرجى تصحيح القيم المحددة في جدول المتغيرات.",
        fieldErrors,
      };
    }

    for (const id of toDelete) {
      const { error } = await supabase
        .from("product_variants")
        .delete()
        .eq("id", id)
        .eq("product_id", productId);
      if (error) {
        logDbError("delete variant", error);
        return {
          status: "error",
          message: "تعذر حذف أحد المتغيرات. يرجى المحاولة مرة أخرى.",
        };
      }
    }

    for (const update of toUpdate) {
      const { error } = await supabase
        .from("product_variants")
        .update(update.patch)
        .eq("id", update.id)
        .eq("product_id", productId);
      if (error) {
        logDbError("update variant", error);
        if (error.code === "23505") {
          return {
            status: "error",
            message:
              "رمز SKU مستخدم بالفعل. يجب أن يكون كل رمز SKU فريداً بين جميع المتغيرات.",
          };
        }
        return {
          status: "error",
          message: "تعذر حفظ أحد المتغيرات. يرجى المحاولة مرة أخرى.",
        };
      }
    }
  } catch (error) {
    console.error("[admin/products] save variants threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "variants.save",
    entityType: "product",
    entityId: productId,
    summary: `تحديث المتغيرات والمخزون للمنتج «${productTitle}»${
      variantChanges.length > 0 || removedVariants.length > 0
        ? `: ${[...variantChanges, ...removedVariants].join(" ")}`
        : " (بدون تغييرات)"
    }`,
  });

  if (variantChanges.length > 0 || removedVariants.length > 0) {
    const variantAlert = {
      icon: "📦",
      title: "تم تحديث المتغيرات والمخزون",
      source: "admin" as const,
      details: [{ label: "المنتج", value: productTitle }],
      lines: [...variantChanges, ...removedVariants],
    };
    runAfterResponse(() => notifyStoreChange(variantAlert));
  }

  revalidateCatalog(productId);
  return {
    status: "success",
    message: "تم حفظ المتغيرات والمخزون بنجاح.",
  };
}

const addVariantSchema = z.object({
  product_id: z.string().trim().min(1).max(64),
  color_id: z
    .string()
    .trim()
    .min(1, "يرجى اختيار اللون.")
    .max(64, "يرجى اختيار اللون."),
  size: z.enum(SIZE_VALUES, { message: "يرجى اختيار المقاس." }),
  stock_quantity: z
    .string()
    .trim()
    .min(1, "يرجى إدخال كمية المخزون.")
    .refine(
      (value) =>
        parseInteger(value, { min: 0, max: VARIANT_LIMITS.stockMax }) !== null,
      "أدخل كمية مخزون صحيحة (رقم صحيح 0 أو أكثر).",
    )
    .transform(
      (value) =>
        parseInteger(value, {
          min: 0,
          max: VARIANT_LIMITS.stockMax,
        }) as number,
    ),
  price_override: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || parseUsdToCents(value) !== null,
      "أدخل سعراً صحيحاً بالدولار أو اتركه فارغاً (مثال: 18.00).",
    )
    .transform((value) =>
      value === "" ? null : (parseUsdToCents(value) as number),
    ),
  sku: z
    .string()
    .trim()
    .max(
      VARIANT_LIMITS.skuMaxLength,
      `رمز SKU يجب ألا يتجاوز ${VARIANT_LIMITS.skuMaxLength} حرفاً.`,
    )
    .transform((value) => (value === "" ? null : value)),
  is_active: z.boolean(),
});

/** Add a single variant (colour + size) to a product. */
export async function addVariantAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const parsed = addVariantSchema.safeParse({
    product_id: readString(formData, "product_id"),
    color_id: readString(formData, "color_id"),
    size: readString(formData, "size"),
    stock_quantity: readString(formData, "stock_quantity"),
    price_override: readString(formData, "price_override"),
    sku: readString(formData, "sku"),
    is_active: readCheckbox(formData, "is_active"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const { product_id, color_id, size, ...values } = parsed.data;
  let productTitle = "منتج";
  let colorName = "لون";
  let variantId: string | null = null;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("product_variants")
      .insert({
        product_id,
        color_id,
        size,
        ...values,
      })
      .select("id")
      .single();

    if (error) {
      logDbError("add variant", error);
      if (error.code === "23505") {
        const message = error.message ?? "";
        if (message.toLowerCase().includes("sku")) {
          return {
            status: "error",
            message: "رمز SKU مستخدم بالفعل. اختر رمزاً آخر.",
            fieldErrors: { sku: "رمز SKU مستخدم بالفعل." },
          };
        }
        return {
          status: "error",
          message: "يوجد متغير بهذا اللون والمقاس بالفعل.",
        };
      }
      if (error.code === "23503") {
        return {
          status: "error",
          message: "اللون المحدد لا ينتمي إلى هذا المنتج. يرجى تحديث الصفحة.",
        };
      }
      if (error.code === "23514") {
        return {
          status: "error",
          message: "بعض القيم المدخلة غير صالحة. يرجى مراجعة الحقول.",
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data) {
      return { status: "error", message: GENERIC_ERROR };
    }
    variantId = data.id;
    const [productRes, colorRes] = await Promise.all([
      supabase.from("products").select("title").eq("id", product_id).maybeSingle(),
      supabase.from("product_colors").select("name").eq("id", color_id).maybeSingle(),
    ]);
    productTitle = productRes.data?.title ?? "منتج";
    colorName = colorRes.data?.name ?? "لون";
  } catch (error) {
    console.error("[admin/products] add variant threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "variant.add",
    entityType: "product_variant",
    entityId: variantId,
    summary: `إضافة متغير (${colorName} — ${size}) بكمية ${values.stock_quantity} للمنتج «${productTitle}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "➕",
      title: "تمت إضافة متغير لمنتج",
      source: "admin",
      details: [
        { label: "المنتج", value: productTitle },
        { label: "اللون", value: colorName },
        { label: "المقاس", value: size },
        { label: "المخزون", value: String(values.stock_quantity) },
        ...(values.price_override !== null
          ? [
              {
                label: "السعر الخاص",
                value: formatUsdCents(values.price_override),
              },
            ]
          : []),
      ],
    }),
  );

  revalidateCatalog(product_id);
  return { status: "success", message: "تمت إضافة المتغير بنجاح." };
}

/* ------------------------------------------------------------------ */
/* Product images                                                      */
/* ------------------------------------------------------------------ */

/** Add or update a product image row (object stored in `product-images`). */
export async function saveProductImageAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const rawImageId = readString(formData, "image_id").trim();
  const isUpdate = rawImageId !== "";
  const imageId = isUpdate ? parseId(rawImageId) : null;
  if (isUpdate && !imageId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const parsed = productImageFormSchema.safeParse({
    storage_path: readString(formData, "storage_path"),
    alt: readString(formData, "alt"),
    sort_order: readString(formData, "sort_order"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    const payload = {
      product_id: productId,
      storage_path: parsed.data.storage_path,
      alt: parsed.data.alt,
      sort_order: parsed.data.sort_order,
    };

    const { data, error } = isUpdate
      ? await supabase
          .from("product_images")
          .update(payload)
          .eq("id", imageId as string)
          .eq("product_id", productId)
          .select("id")
      : await supabase
          .from("product_images")
          .insert(payload)
          .select("id")
          .single();

    if (error) {
      logDbError("save product image", error);
      if (error.code === "23503") {
        return {
          status: "error",
          message: "لم يتم العثور على المنتج المطلوب. ربما تم حذفه.",
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }

    if (isUpdate) {
      const rows = data as Array<{ id: string }> | null;
      if (!rows || rows.length === 0) {
        return {
          status: "error",
          message: "لم يتم العثور على الصورة المطلوبة. ربما تم حذفها.",
        };
      }
    } else if (!data) {
      return { status: "error", message: GENERIC_ERROR };
    }
    productTitle = await loadProductTitle(supabase, productId);
  } catch (error) {
    console.error("[admin/products] save product image threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "product_image.save",
    entityType: "product_image",
    entityId: imageId,
    summary: `${isUpdate ? "تعديل" : "إضافة"} صورة للمنتج «${productTitle}»${parsed.data.alt ? ` — ${parsed.data.alt}` : ""}`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🖼",
      title: isUpdate ? "تم تعديل صورة منتج" : "تمت إضافة صورة لمنتج",
      source: "admin",
      details: [
        { label: "المنتج", value: productTitle },
        ...(parsed.data.alt ? [{ label: "الوصف", value: parsed.data.alt }] : []),
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    status: "success",
    message: isUpdate ? "تم حفظ الصورة بنجاح." : "تمت إضافة الصورة بنجاح.",
  };
}

/**
 * Upload an image file from the admin product page straight into the public
 * `product-images` bucket, then register its `product_images` row.
 *
 * The storage object path is generated server-side (`products/{productId}/{uuid}.{ext}`)
 * so the client can never choose a path. The file's magic bytes must match its
 * declared MIME type (PNG / JPEG / WebP / AVIF, max 4 MB). If the DB insert
 * fails, the freshly uploaded object is removed again.
 */
export async function uploadProductImageAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  if (!productId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const parsed = productImageUploadSchema.safeParse({
    alt: readString(formData, "alt"),
    sort_order: readString(formData, "sort_order"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const fileEntry = formData.get("image");
  if (!(fileEntry instanceof File) || fileEntry.size === 0) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_REQUIRED_MESSAGE },
    };
  }
  if (fileEntry.size > PRODUCT_IMAGE_UPLOAD.maxBytes) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_SIZE_MESSAGE },
    };
  }

  const declaredMime = fileEntry.type.toLowerCase();
  if (
    !(PRODUCT_IMAGE_UPLOAD.acceptedTypes as readonly string[]).includes(
      declaredMime,
    )
  ) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_TYPE_MESSAGE },
    };
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await fileEntry.arrayBuffer());
  } catch (error) {
    console.error(
      "[admin/products] read uploaded product image failed:",
      error instanceof Error ? error.message : error,
    );
    return { status: "error", message: IMAGE_UPLOAD_FAILED_MESSAGE };
  }
  if (bytes.byteLength === 0) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_REQUIRED_MESSAGE },
    };
  }
  if (bytes.byteLength > PRODUCT_IMAGE_UPLOAD.maxBytes) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_SIZE_MESSAGE },
    };
  }

  const detectedMime = detectProductImageMime(bytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: IMAGE_INVALID_MESSAGE },
    };
  }

  const objectPath = `products/${productId}/${crypto.randomUUID()}.${PRODUCT_IMAGE_EXTENSIONS[detectedMime]}`;
  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    const { error: uploadError } = await supabase.storage
      .from(PRODUCT_IMAGE_UPLOAD.bucket)
      .upload(objectPath, bytes, {
        contentType: detectedMime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      console.error(
        "[admin/products] upload product image failed:",
        uploadError.message,
      );
      return { status: "error", message: IMAGE_UPLOAD_FAILED_MESSAGE };
    }

    const { error: insertError } = await supabase
      .from("product_images")
      .insert({
        product_id: productId,
        storage_path: objectPath,
        alt: parsed.data.alt,
        sort_order: parsed.data.sort_order,
      });

    if (insertError) {
      logDbError("insert uploaded product image", insertError);
      const { error: cleanupError } = await supabase.storage
        .from(PRODUCT_IMAGE_UPLOAD.bucket)
        .remove([objectPath]);
      if (cleanupError) {
        console.error(
          "[admin/products] cleanup of orphan product image failed:",
          cleanupError.message,
        );
      }
      if (insertError.code === "23503") {
        return {
          status: "error",
          message: "لم يتم العثور على المنتج المطلوب. ربما تم حذفه.",
        };
      }
      return { status: "error", message: GENERIC_ERROR };
    }
    productTitle = await loadProductTitle(supabase, productId);
  } catch (error) {
    console.error("[admin/products] upload product image threw:", error);
    return { status: "error", message: IMAGE_UPLOAD_FAILED_MESSAGE };
  }

  recordAdminAudit(admin, {
    action: "product_image.upload",
    entityType: "product_image",
    summary: `رفع صورة جديدة للمنتج «${productTitle}»${parsed.data.alt ? ` — ${parsed.data.alt}` : ""}`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🖼",
      title: "تم رفع صورة جديدة لمنتج",
      source: "admin",
      details: [
        { label: "المنتج", value: productTitle },
        ...(parsed.data.alt ? [{ label: "الوصف", value: parsed.data.alt }] : []),
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    status: "success",
    message: "تم رفع الصورة وإضافتها بنجاح.",
  };
}

/** Delete a product image row. */
export async function deleteProductImageAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const productId = parseId(readString(formData, "product_id"));
  const imageId = parseId(readString(formData, "image_id"));
  if (!productId || !imageId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let deletedStoragePath: string | null = null;
  let productTitle = "منتج";

  try {
    const supabase = createAdminClient();
    productTitle = await loadProductTitle(supabase, productId);
    const { data, error } = await supabase
      .from("product_images")
      .delete()
      .eq("id", imageId)
      .eq("product_id", productId)
      .select("id, storage_path");

    if (error) {
      logDbError("delete product image", error);
      return {
        status: "error",
        message: "تعذر حذف الصورة. يرجى المحاولة مرة أخرى.",
      };
    }
    if (!data || data.length === 0) {
      return {
        status: "error",
        message: "لم يتم العثور على الصورة المطلوبة. ربما تم حذفها بالفعل.",
      };
    }

    // Remove the backing file only when it lives in this product's generated
    // folder and no other row still references it. Storage cleanup is
    // best-effort so a successful row delete is never reported as failed.
    const storagePath = data[0].storage_path;
    if (storagePath.startsWith(`products/${productId}/`)) {
      const { data: otherRows } = await supabase
        .from("product_images")
        .select("id")
        .eq("storage_path", storagePath)
        .limit(1);
      if (!otherRows || otherRows.length === 0) {
        deletedStoragePath = storagePath;
      }
    }

    if (deletedStoragePath) {
      const { error: removeError } = await supabase.storage
        .from(PRODUCT_IMAGE_UPLOAD.bucket)
        .remove([deletedStoragePath]);
      if (removeError) {
        console.error(
          "[admin/products] cleanup of deleted product image failed:",
          removeError.message,
        );
      }
    }
  } catch (error) {
    console.error("[admin/products] delete product image threw:", error);
    return {
      status: "error",
      message: "تعذر حذف الصورة. يرجى المحاولة مرة أخرى.",
    };
  }

  recordAdminAudit(admin, {
    action: "product_image.delete",
    entityType: "product_image",
    entityId: imageId,
    summary: `حذف صورة من المنتج «${productTitle}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🗑",
      title: "تم حذف صورة من منتج",
      source: "admin",
      details: [{ label: "المنتج", value: productTitle }],
    }),
  );

  revalidateCatalog(productId);
  return { status: "success", message: "تم حذف الصورة بنجاح." };
}
