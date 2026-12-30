import { z } from "zod";
import {
  centsToUsdInput,
  parseDecimalNumber,
  parseInteger,
  parseUsdToCents,
  toLatinDigits,
} from "@/lib/admin/format";
import type { AdminFieldErrors } from "@/lib/admin/types";
import { SIZE_ORDER } from "@/lib/catalog/constants";
import type { GarmentType, ProductKind } from "@/lib/catalog/types";
import { normalizeHex } from "@/lib/color";
import { normalizePhone } from "@/lib/format";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/orders/labels";

/* ------------------------------------------------------------------ */
/* Enums + helpers                                                     */
/* ------------------------------------------------------------------ */

export const PRODUCT_KIND_VALUES = [
  "ready_made",
  "blank",
] as const satisfies readonly ProductKind[];

export const GARMENT_TYPE_VALUES = [
  "tshirt",
  "hoodie",
  "sweatshirt",
  "longsleeve",
  "tote",
  "cap",
] as const satisfies readonly GarmentType[];

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** First error message per field, ready for inline display. */
export function firstFieldErrors(error: z.ZodError): AdminFieldErrors {
  const flattened = z.flattenError(error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  const result: AdminFieldErrors = {};
  for (const [field, messages] of Object.entries(flattened)) {
    const message = messages?.[0];
    if (message) result[field] = message;
  }
  return result;
}

const usdField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `يرجى إدخال ${label}.`)
    .refine(
      (value) => parseUsdToCents(value) !== null,
      "أدخل مبلغاً صحيحاً بالدولار (مثال: 15.00، بحد أقصى منزلتين عشريتين).",
    )
    .transform((value) => parseUsdToCents(value) as number);

const optionalUsdField = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || parseUsdToCents(value) !== null,
    "أدخل مبلغاً صحيحاً بالدولار أو اتركه فارغاً (مثال: 15.00).",
  )
  .transform((value) => (value === "" ? null : parseUsdToCents(value)));

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

/* ------------------------------------------------------------------ */
/* Admin login                                                         */
/* ------------------------------------------------------------------ */

export const adminLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "يرجى إدخال البريد الإلكتروني.")
    .max(120, "البريد الإلكتروني أطول من المسموح.")
    .refine(
      (value) => EMAIL_PATTERN.test(value),
      "يرجى إدخال بريد إلكتروني صحيح.",
    ),
  password: z
    .string()
    .min(1, "يرجى إدخال كلمة المرور.")
    .max(200, "كلمة المرور أطول من المسموح."),
});

/** 6-digit TOTP code; accepts Arabic-Indic digits, spaces and dashes. */
export const mfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => toLatinDigits(value).replace(/[\s-]+/g, ""))
    .refine(
      (value) => /^\d{6}$/.test(value),
      "يرجى إدخال رمز التحقق المكوّن من 6 أرقام.",
    ),
});

export const mfaFactorIdSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    "معرّف عامل التحقق غير صالح.",
  );

/* ------------------------------------------------------------------ */
/* Products                                                            */
/* ------------------------------------------------------------------ */

export const productFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "يرجى إدخال عنوان المنتج (حرفان على الأقل).")
    .max(120, "عنوان المنتج أطول من المسموح (120 حرفاً كحد أقصى)."),
  slug: z
    .string()
    .trim()
    .min(1, "يرجى إدخال رابط المنتج (slug).")
    .max(80, "رابط المنتج أطول من المسموح (80 حرفاً كحد أقصى).")
    .refine(
      (value) => SLUG_PATTERN.test(value),
      "الرابط يجب أن يتكوّن من أحرف إنجليزية صغيرة وأرقام وشرطات فقط (مثال: classic-tshirt).",
    ),
  kind: z.enum(PRODUCT_KIND_VALUES, {
    message: "يرجى اختيار نوع المنتج.",
  }),
  garment_type: z.enum(GARMENT_TYPE_VALUES, {
    message: "يرجى اختيار نوع القطعة.",
  }),
  category_id: z
    .string()
    .trim()
    .max(64, "معرّف التصنيف غير صالح.")
    .transform((value) => (value === "" ? null : value)),
  description: z
    .string()
    .trim()
    .max(2000, "الوصف أطول من المسموح (2000 حرف كحد أقصى).")
    .transform((value) => (value === "" ? null : value)),
  base_price: usdField("السعر الأساسي"),
  compare_at_price: optionalUsdField,
  print_file_path: optionalText(
    300,
    "مسار ملف الطباعة أطول من المسموح (300 حرف كحد أقصى).",
  ),
  tags: z
    .string()
    .max(500, "الوسوم أطول من المسموح (500 حرف كحد أقصى).")
    .transform((raw) => {
      const seen = new Set<string>();
      const tags: string[] = [];
      for (const part of raw.split(/[,،\n]/)) {
        const tag = part.trim();
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        tags.push(tag);
      }
      return tags.slice(0, 12);
    })
    .refine(
      (tags) => tags.every((tag) => tag.length <= 40),
      "كل وسم يجب ألا يتجاوز 40 حرفاً.",
    ),
  is_featured: z.boolean(),
  is_active: z.boolean(),
});

export type ProductFormData = z.infer<typeof productFormSchema>;

/* ------------------------------------------------------------------ */
/* Product colours                                                     */
/* ------------------------------------------------------------------ */

export const colorFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "يرجى إدخال اسم اللون.")
    .max(40, "اسم اللون أطول من المسموح (40 حرفاً كحد أقصى)."),
  hex_code: z
    .string()
    .trim()
    .min(1, "يرجى إدخال كود اللون (hex).")
    .refine(
      (value) => normalizeHex(value) !== null,
      "أدخل كود لون صحيحاً (مثال: #059669 أو #fff).",
    )
    .transform((value) => normalizeHex(value) as string),
  image_path: optionalText(
    300,
    "مسار صورة اللون أطول من المسموح (300 حرف كحد أقصى).",
  ),
  sort_order: z
    .string()
    .trim()
    .refine((value) => {
      if (value === "") return true;
      const parsed = parseInteger(value, { min: 0, max: 9999 });
      return parsed !== null;
    }, "ترتيب العرض يجب أن يكون رقماً صحيحاً بين 0 و9999.")
    .transform((value) =>
      value === "" ? 0 : (parseInteger(value, { min: 0, max: 9999 }) as number),
    ),
  is_active: z.boolean(),
});

export type ColorFormData = z.infer<typeof colorFormSchema>;

/* ------------------------------------------------------------------ */
/* Product images                                                      */
/* ------------------------------------------------------------------ */

/**
 * Limits for the public `product-images` Storage bucket (5 MB). The upload is
 * capped at 4 MB because it travels through a Server Action, and Vercel
 * Functions reject request bodies larger than 4.5 MB before the action runs.
 */
export const PRODUCT_IMAGE_UPLOAD = {
  bucket: "product-images",
  maxBytes: 4 * 1024 * 1024, // 4 MB
  acceptedTypes: ["image/png", "image/jpeg", "image/webp", "image/avif"],
  accept: "image/png,image/jpeg,image/webp,image/avif",
} as const;

export const productImageFormSchema = z.object({
  storage_path: z
    .string()
    .trim()
    .min(1, "يرجى إدخال مسار الصورة داخل حاوية product-images.")
    .max(300, "مسار الصورة أطول من المسموح (300 حرف كحد أقصى)."),
  alt: optionalText(
    160,
    "النص البديل أطول من المسموح (160 حرفاً كحد أقصى).",
  ),
  sort_order: z
    .string()
    .trim()
    .refine((value) => {
      if (value === "") return true;
      const parsed = parseInteger(value, { min: 0, max: 9999 });
      return parsed !== null;
    }, "ترتيب العرض يجب أن يكون رقماً صحيحاً بين 0 و9999.")
    .transform((value) =>
      value === "" ? 0 : (parseInteger(value, { min: 0, max: 9999 }) as number),
    ),
});

export type ProductImageFormData = z.infer<typeof productImageFormSchema>;

/** Alt + sort order for a direct upload (storage path is generated server-side). */
export const productImageUploadSchema = productImageFormSchema.omit({
  storage_path: true,
});

export type ProductImageUploadData = z.infer<typeof productImageUploadSchema>;

/* ------------------------------------------------------------------ */
/* Studio patterns                                                     */
/* ------------------------------------------------------------------ */

/**
 * Limits for the public `studio-patterns` Storage bucket. Only PNG/JPEG are
 * accepted because Studio image layers and `design-assets` support those two
 * formats. Capped at 4 MB because uploads travel through a Server Action.
 */
export const STUDIO_PATTERN_UPLOAD = {
  bucket: "studio-patterns",
  maxBytes: 4 * 1024 * 1024, // 4 MB
  acceptedTypes: ["image/png", "image/jpeg"],
  accept: "image/png,image/jpeg,.png,.jpg,.jpeg",
} as const;

export const studioPatternFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "يرجى إدخال اسم النقش (حرفان على الأقل).")
    .max(80, "اسم النقش أطول من المسموح (80 حرفاً كحد أقصى)."),
  sort_order: z
    .string()
    .trim()
    .refine((value) => {
      if (value === "") return true;
      const parsed = parseInteger(value, { min: 0, max: 9999 });
      return parsed !== null;
    }, "ترتيب العرض يجب أن يكون رقماً صحيحاً بين 0 و9999.")
    .transform((value) =>
      value === "" ? 0 : (parseInteger(value, { min: 0, max: 9999 }) as number),
    ),
  is_active: z.boolean(),
});

export type StudioPatternFormData = z.infer<typeof studioPatternFormSchema>;

/* ------------------------------------------------------------------ */
/* Variants matrix (parsed manually per size in the action)            */
/* ------------------------------------------------------------------ */

export const VARIANT_LIMITS = {
  stockMax: 1_000_000,
  priceMaxCents: 100_000_000,
  skuMaxLength: 64,
} as const;

export { SIZE_ORDER };

/* ------------------------------------------------------------------ */
/* Store settings                                                      */
/* ------------------------------------------------------------------ */

export const settingsFormSchema = z.object({
  store_name: z
    .string()
    .trim()
    .min(1, "يرجى إدخال اسم المتجر.")
    .max(80, "اسم المتجر أطول من المسموح (80 حرفاً كحد أقصى)."),
  syp_exchange_rate: z
    .string()
    .trim()
    .min(1, "يرجى إدخال سعر الصرف.")
    .refine(
      (value) => {
        const parsed = parseDecimalNumber(value, { min: 0, max: 10_000_000 });
        return parsed !== null && parsed > 1;
      },
      "أدخل سعر صرف صحيحاً أكبر من 1 (ل.س لكل 1 دولار، مثال: 15000).",
    )
    .transform(
      (value) => parseDecimalNumber(value, { min: 0, max: 10_000_000 }) as number,
    ),
  shipping_fee: usdField("قيمة التوصيل"),
  free_shipping_threshold: optionalUsdField,
  cod_enabled: z.boolean(),
  sham_cash_enabled: z.boolean(),
  sham_cash_deposit_percent: z
    .string()
    .trim()
    .min(1, "يرجى إدخال نسبة العربون.")
    .refine(
      (value) => parseInteger(value, { min: 1, max: 100 }) !== null,
      "أدخل نسبة عربون صحيحة بين 1 و100 (مثال: 20).",
    )
    .transform(
      (value) => parseInteger(value, { min: 1, max: 100 }) as number,
    ),
  sham_cash_account_number: optionalText(
    60,
    "رقم حساب شام كاش أطول من المسموح (60 حرفاً كحد أقصى).",
  ),
  sham_cash_account_name: optionalText(
    100,
    "اسم مستلم شام كاش أطول من المسموح (100 حرف كحد أقصى).",
  ),
  sham_cash_instructions: optionalText(
    500,
    "تعليمات شام كاش أطول من المسموح (500 حرف كحد أقصى).",
  ),
  whatsapp_number: z
    .string()
    .trim()
    .transform((value) => {
      if (!value) return null;
      const normalized = normalizePhone(value).replace(/^\+/, "");
      return normalized || null;
    })
    .refine(
      (value) => value === null || /^[0-9]{7,15}$/.test(value),
      "أدخل رقم واتساب صحيحاً (أرقام مع رمز الدولة، مثال: 9639xxxxxxxx).",
    ),
  contact_email: z
    .string()
    .trim()
    .max(120, "البريد الإلكتروني أطول من المسموح.")
    .refine(
      (value) => value === "" || EMAIL_PATTERN.test(value),
      "يرجى إدخال بريد إلكتروني صحيح أو تركه فارغاً.",
    )
    .transform((value) => (value === "" ? null : value)),
  contact_phone: optionalText(
    30,
    "رقم الهاتف أطول من المسموح (30 حرفاً كحد أقصى).",
  ),
});

export type SettingsFormData = z.infer<typeof settingsFormSchema>;

/* ------------------------------------------------------------------ */
/* Order update                                                        */
/* ------------------------------------------------------------------ */

export const orderUpdateSchema = z.object({
  order_id: z.string().trim().min(1).max(64),
  status: z.enum(ORDER_STATUSES, { message: "يرجى اختيار حالة طلب صحيحة." }),
  payment_status: z.enum(PAYMENT_STATUSES, {
    message: "يرجى اختيار حالة دفع صحيحة.",
  }),
  admin_notes: z
    .string()
    .trim()
    .max(2000, "الملاحظات أطول من المسموح (2000 حرف كحد أقصى)."),
  tracking_number: z
    .string()
    .trim()
    .max(100, "رقم الشحنة أطول من المسموح (100 حرف كحد أقصى).")
    .refine(
      (value) => !/[\u0000-\u001f\u007f]/.test(value),
      "أدخل رقم شحنة صحيحاً دون رموز تحكم.",
    )
    .transform((value) => (value === "" ? null : value)),
});

/* ------------------------------------------------------------------ */
/* Form value helpers for client components                            */
/* ------------------------------------------------------------------ */

export { centsToUsdInput, toLatinDigits };
