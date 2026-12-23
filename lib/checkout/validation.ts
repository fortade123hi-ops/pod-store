import { z } from "zod";
import { MAX_ITEM_QUANTITY } from "@/lib/cart/constants";
import {
  ALEPPO_ONLY_DELIVERY_MESSAGE,
  isAleppoCity,
} from "@/lib/constants";
import {
  CHECKOUT_FIELDS,
  type CheckoutFieldErrors,
  type CheckoutLine,
} from "@/lib/checkout/types";
import { normalizePhone } from "@/lib/format";
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from "@/lib/orders/labels";

/* ------------------------------------------------------------------ */
/* Customer form                                                       */
/* ------------------------------------------------------------------ */

export const checkoutFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "يرجى إدخال الاسم الكامل (حرفان على الأقل).")
    .max(80, "الاسم أطول من المسموح (80 حرفاً كحد أقصى)."),
  phone: z
    .string()
    .trim()
    .min(1, "يرجى إدخال رقم الهاتف.")
    .max(24, "رقم الهاتف أطول من المسموح.")
    .transform(normalizePhone)
    .refine(
      (value) => /^\+?[0-9]{7,15}$/.test(value),
      "يرجى إدخال رقم هاتف صحيح (من 7 إلى 15 رقماً، ويمكن أن يبدأ بـ +).",
    ),
  city: z
    .string()
    .trim()
    .min(2, "يرجى إدخال المدينة.")
    .max(60, "اسم المدينة أطول من المسموح (60 حرفاً كحد أقصى).")
    .refine(isAleppoCity, ALEPPO_ONLY_DELIVERY_MESSAGE),
  address: z
    .string()
    .trim()
    .min(
      5,
      "يرجى إدخال عنوان التوصيل بالتفصيل (الحي، الشارع، أقرب نقطة دالة).",
    )
    .max(300, "العنوان أطول من المسموح (300 حرف كحد أقصى)."),
  notes: z
    .string()
    .trim()
    .max(500, "الملاحظات أطول من المسموح (500 حرف كحد أقصى)."),
  payment_reference: z
    .string()
    .trim()
    .max(100, "رقم عملية التحويل أطول من المسموح (100 حرف كحد أقصى)."),
});

/** First error message per field, ready for inline display. */
export function extractFieldErrors(error: z.ZodError): CheckoutFieldErrors {
  const flattened = z.flattenError(error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  const result: CheckoutFieldErrors = {};
  for (const field of CHECKOUT_FIELDS) {
    const message = flattened[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Cart lines posted with the form                                     */
/* ------------------------------------------------------------------ */

const cartFileSchema = z.object({
  role: z.enum(["preview", "original"]),
  side: z.enum(["front", "back"]),
  bucket: z.enum(["design-previews", "design-assets"]),
  path: z.string().min(1).max(300),
  mime_type: z.string().min(1).max(100),
  width_px: z.number().int().positive().optional(),
  height_px: z.number().int().positive().optional(),
  file_size_bytes: z.number().int().nonnegative().optional(),
});

// IDs are validated as plain strings here; `place_order` casts them to `uuid`
// inside Postgres, so malformed IDs can never reach the data.
const baseLineFields = {
  variant_id: z.string().trim().min(1).max(64),
  quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
  title: z.string().max(200).optional(),
};

export const checkoutLinesSchema = z
  .array(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("ready_made"), ...baseLineFields }),
      z.object({
        kind: z.literal("custom"),
        ...baseLineFields,
        design_id: z.string().trim().min(1).max(64),
        design_snapshot: z.json(),
        files: z.array(cartFileSchema).min(1).max(25),
      }),
    ]),
  )
  .min(1)
  .max(50);

export type CheckoutLinesParseResult =
  | { ok: true; lines: CheckoutLine[] }
  | { ok: false };

/** Parse the hidden `items` field (JSON) posted by the checkout form. */
export function parseCheckoutLinesJson(
  raw: FormDataEntryValue | null,
): CheckoutLinesParseResult {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200_000) {
    return { ok: false };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  const parsed = checkoutLinesSchema.safeParse(json);
  if (!parsed.success) return { ok: false };
  return { ok: true, lines: parsed.data };
}

/* ------------------------------------------------------------------ */
/* `place_order` response                                              */
/* ------------------------------------------------------------------ */

export const orderSummarySchema = z.object({
  id: z.string().min(1),
  order_number: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  payment_method: z.enum(PAYMENT_METHODS),
  payment_status: z.enum(PAYMENT_STATUSES),
  currency: z.string().min(1),
  subtotal: z.number().int().nonnegative(),
  shipping_fee: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  deposit_amount: z.number().int().nonnegative(),
  remaining_amount: z.number().int().nonnegative(),
  deposit_percent: z.number().int().min(0).max(100),
  payment_reference: z.string().nullable(),
  payment_account_number: z.string().nullable(),
  payment_account_name: z.string().nullable(),
  payment_instructions: z.string().nullable(),
  created_at: z.string().min(1),
});
