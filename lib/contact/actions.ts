"use server";

import type { ContactActionResult } from "@/lib/contact/types";
import {
  contactFormSchema,
  extractContactFieldErrors,
} from "@/lib/contact/validation";
import {
  RATE_LIMIT_MESSAGES,
  checkContactRateLimit,
} from "@/lib/security/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";
import { notifyNewContactMessage } from "@/lib/telegram/notifications";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Validate and store a public contact message.
 *
 * Uses the anonymous (cookie-less) Supabase client: the `contact_messages`
 * RLS insert policy allows `anon` inserts with `status = 'new'` and never
 * lets the public read messages back. Errors are returned as data so the
 * client form can keep the user's input and show inline feedback.
 */
export async function submitContactMessageAction(
  _prevState: ContactActionResult | null,
  formData: FormData,
): Promise<ContactActionResult> {
  const parsed = contactFormSchema.safeParse({
    name: readString(formData, "name"),
    email: readString(formData, "email"),
    phone: readString(formData, "phone"),
    subject: readString(formData, "subject"),
    message: readString(formData, "message"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة أدناه.",
      fieldErrors: extractContactFieldErrors(parsed.error),
    };
  }

  const limit = await checkContactRateLimit({ email: parsed.data.email });
  if (!limit.allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGES.contact };
  }

  const supabase = createPublicClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "تعذّر إرسال رسالتك الآن لأن نموذج التواصل غير مهيأ بعد. يرجى التواصل معنا عبر واتساب.",
    };
  }

  try {
    const { error } = await supabase.from("contact_messages").insert({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: "new",
    });

    if (error) {
      console.error(
        "[contact] failed to store message:",
        error.code ?? "unknown",
        error.message,
      );
      return {
        status: "error",
        message:
          "تعذّر إرسال رسالتك حالياً. يرجى المحاولة مرة أخرى أو التواصل معنا عبر واتساب.",
      };
    }
  } catch (error) {
    console.error(
      "[contact] unexpected error while storing message:",
      error instanceof Error ? error.message : error,
    );
    return {
      status: "error",
      message:
        "تعذّر إرسال رسالتك حالياً. يرجى المحاولة مرة أخرى أو التواصل معنا عبر واتساب.",
    };
  }

  // Best-effort instant Telegram alert after the response is sent; never
  // throws or blocks the success response.
  const contactMessage = {
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    subject: parsed.data.subject,
    message: parsed.data.message,
  };
  runAfterResponse(() => notifyNewContactMessage(contactMessage));

  return {
    status: "success",
    message:
      "تم إرسال رسالتك بنجاح! سنتواصل معك في أقرب وقت ممكن عبر بيانات التواصل التي أدخلتها.",
  };
}
