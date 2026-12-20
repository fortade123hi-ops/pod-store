import { z } from "zod";
import { normalizePhone } from "@/lib/format";
import type {
  TrackField,
  TrackFieldErrors,
} from "@/lib/track/types";

const TRACK_FIELDS: readonly TrackField[] = ["order_number", "phone"];

/**
 * Public order-tracking input validation. The order number is matched
 * case-insensitively after trimming, and the phone is normalised exactly like
 * checkout so customers can enter `09…` or `+9639…`.
 */
export const trackOrderSchema = z.object({
  order_number: z
    .string()
    .trim()
    .min(1, "يرجى إدخال رقم الطلب.")
    .max(40, "رقم الطلب أطول من المسموح.")
    .transform((value) => value.toUpperCase())
    .refine(
      (value) => /^[A-Z0-9][A-Z0-9-]{2,39}$/.test(value),
      "صيغة رقم الطلب غير صحيحة. مثال: ORD-261220-01005.",
    ),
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
});

/** First error message per field, ready for inline display. */
export function extractTrackFieldErrors(error: z.ZodError): TrackFieldErrors {
  const flattened = z.flattenError(error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  const result: TrackFieldErrors = {};
  for (const field of TRACK_FIELDS) {
    const message = flattened[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}

/**
 * Build equivalent spellings for a normalised phone number so a customer who
 * ordered with `09…` can still track using `+9639…` (and vice versa).
 */
export function buildPhoneVariants(normalized: string): string[] {
  const variants = new Set<string>();
  const add = (value: string) => {
    if (value) variants.add(value);
  };

  const digits = normalized.replace(/^\+/, "");
  if (!digits) return [];

  add(digits);
  add(`+${digits}`);

  if (digits.startsWith("963")) {
    const local = digits.slice(3);
    if (local) {
      add(`0${local}`);
      add(local);
    }
  } else if (digits.startsWith("0")) {
    const local = digits.slice(1);
    if (local) {
      add(`963${local}`);
      add(`+963${local}`);
      add(local);
    }
  } else if (digits.length === 9 && digits.startsWith("9")) {
    add(`0${digits}`);
    add(`963${digits}`);
    add(`+963${digits}`);
  }

  return [...variants];
}
