import { z } from "zod";
import {
  REVIEW_FIELDS,
  type ReviewFieldErrors,
} from "@/lib/reviews/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Server-side validation for the public review form.
 * Mirrors the `reviews` table constraints. Reviews are always stored as
 * `pending` with `is_verified_purchase = false` by the server action.
 */
export const reviewFormSchema = z.object({
  product_id: z
    .string()
    .trim()
    .max(64, "معرّف المنتج غير صالح.")
    .transform((value) => (value === "" ? null : value))
    .refine(
      (value) => value === null || UUID_PATTERN.test(value),
      "معرّف المنتج غير صالح.",
    ),
  author_name: z
    .string()
    .trim()
    .min(2, "يرجى إدخال الاسم (حرفان على الأقل).")
    .max(80, "الاسم أطول من المسموح (80 حرفاً كحد أقصى)."),
  rating: z
    .string()
    .trim()
    .refine(
      (value) => /^[1-5]$/.test(value),
      "يرجى اختيار تقييم من 1 إلى 5 نجوم.",
    )
    .transform((value) => Number(value)),
  title: z
    .string()
    .trim()
    .max(120, "العنوان أطول من المسموح (120 حرفاً كحد أقصى).")
    .transform((value) => (value === "" ? null : value)),
  body: z
    .string()
    .trim()
    .min(5, "يرجى كتابة رأيك (5 أحرف على الأقل).")
    .max(2000, "الرأي أطول من المسموح (2000 حرف كحد أقصى)."),
});

export type ReviewFormData = z.infer<typeof reviewFormSchema>;

/** First error message per field, ready for inline display. */
export function extractReviewFieldErrors(
  error: z.ZodError,
): ReviewFieldErrors {
  const flattened = z.flattenError(error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  const result: ReviewFieldErrors = {};
  for (const field of REVIEW_FIELDS) {
    const message = flattened[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}
