import { z } from "zod";
import {
  CONTACT_FIELDS,
  type ContactFieldErrors,
} from "@/lib/contact/types";
import { normalizePhone } from "@/lib/format";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Server-side validation for the public contact form.
 * Mirrors the `contact_messages` table constraints plus sane length caps for
 * optional fields. Empty optional inputs are stored as `null`.
 */
export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "يرجى إدخال الاسم (حرفان على الأقل).")
    .max(80, "الاسم أطول من المسموح (80 حرفاً كحد أقصى)."),
  email: z
    .string()
    .trim()
    .max(254, "البريد الإلكتروني أطول من المسموح (254 حرفاً كحد أقصى).")
    .refine(
      (value) => value === "" || EMAIL_PATTERN.test(value),
      "يرجى إدخال بريد إلكتروني صحيح (مثال: name@example.com).",
    )
    .transform((value) => (value === "" ? null : value.toLowerCase())),
  phone: z
    .string()
    .trim()
    .max(24, "رقم الهاتف أطول من المسموح (24 خانة كحد أقصى).")
    .transform((value) => (value === "" ? null : normalizePhone(value)))
    .refine(
      (value) => value === null || /^\+?[0-9]{7,15}$/.test(value),
      "يرجى إدخال رقم هاتف صحيح (من 7 إلى 15 رقماً، ويمكن أن يبدأ بـ +).",
    ),
  subject: z
    .string()
    .trim()
    .max(150, "الموضوع أطول من المسموح (150 حرفاً كحد أقصى).")
    .transform((value) => (value === "" ? null : value)),
  message: z
    .string()
    .trim()
    .min(5, "يرجى كتابة رسالتك (5 أحرف على الأقل).")
    .max(5000, "الرسالة أطول من المسموح (5000 حرف كحد أقصى)."),
});

export type ContactFormData = z.infer<typeof contactFormSchema>;

/** First error message per field, ready for inline display. */
export function extractContactFieldErrors(
  error: z.ZodError,
): ContactFieldErrors {
  const flattened = z.flattenError(error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  const result: ContactFieldErrors = {};
  for (const field of CONTACT_FIELDS) {
    const message = flattened[field]?.[0];
    if (message) result[field] = message;
  }
  return result;
}
