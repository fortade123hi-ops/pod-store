"use client";

import Link from "next/link";
import {
  useActionState,
  useState,
  type ChangeEvent,
} from "react";
import {
  CircleCheck,
  Loader2,
  Send,
  TriangleAlert,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { submitContactMessageAction } from "@/lib/contact/actions";
import type {
  ContactActionResult,
  ContactField,
  ContactFieldErrors,
} from "@/lib/contact/types";
import { cn } from "@/lib/utils";

type FormValues = {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
};

const EMPTY_VALUES: FormValues = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

const FIELD_IDS: Record<ContactField, string> = {
  name: "contact-name",
  email: "contact-email",
  phone: "contact-phone",
  subject: "contact-subject",
  message: "contact-message",
};

const inputClass =
  "h-12 w-full rounded-2xl border border-border bg-background px-4 text-base text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

const textareaClass =
  "min-h-36 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base leading-7 text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

const labelClass = "mb-1.5 block text-sm font-bold text-foreground";
const hintClass = "mt-1.5 text-xs leading-5 text-muted-foreground";

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold leading-5 text-danger"
    >
      <TriangleAlert
        className="mt-0.5 size-3.5 shrink-0"
        aria-hidden="true"
      />
      {message}
    </p>
  );
}

/**
 * Public contact form. Posts to `submitContactMessageAction`, which validates
 * and stores the message in `contact_messages`; field errors are shown inline
 * and a success banner replaces the previous state after sending.
 */
export function ContactForm() {
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [edited, setEdited] = useState<
    Partial<Record<ContactField, boolean>>
  >({});
  const [state, formAction, isPending] = useActionState<
    ContactActionResult | null,
    FormData
  >(submitContactMessageAction, null);

  // Clear the form after a successful send (sync state during render when the
  // action result changes, same pattern as the admin forms).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (state?.status === "success") {
      setValues(EMPTY_VALUES);
      setEdited({});
    }
  }

  const fieldErrors: ContactFieldErrors | undefined =
    state?.status === "error" ? state.fieldErrors : undefined;
  const hasEdited = Object.keys(edited).length > 0;
  const showSuccess = !isPending && state?.status === "success" && !hasEdited;
  const showError = !isPending && state?.status === "error";

  function handleChange(
    field: ContactField,
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const value = event.target.value;
    setValues((previous) => ({ ...previous, [field]: value }));
    setEdited((previous) => ({ ...previous, [field]: true }));
  }

  function fieldError(field: ContactField): string | undefined {
    if (edited[field]) return undefined;
    return fieldErrors?.[field];
  }

  function describedBy(
    field: ContactField,
    hintId?: string,
  ): string | undefined {
    const error = fieldError(field);
    if (error) return `${FIELD_IDS[field]}-error`;
    return hintId;
  }

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending || undefined}
      onSubmit={() => setEdited({})}
      className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7"
    >
      <div className="mb-6">
        <h2 className="text-xl font-extrabold tracking-tight">
          أرسل لنا رسالة
        </h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          املأ النموذج التالي وسنعود إليك بأسرع وقت. الحقول المعلّمة بـ
          <span className="mx-1 text-danger" aria-hidden="true">
            *
          </span>
          مطلوبة.
        </p>
      </div>

      <div aria-live="polite" className="empty:hidden">
        {showSuccess ? (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-success/25 bg-emerald-50 p-4 text-sm font-semibold leading-7 text-emerald-800"
          >
            <CircleCheck
              className="mt-1 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{state.message}</span>
          </div>
        ) : null}
      </div>

      {showError ? (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-2xl border border-danger/25 bg-red-50 p-4 text-sm font-semibold leading-7 text-red-800"
        >
          <TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={FIELD_IDS.name} className={labelClass}>
            الاسم الكامل{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id={FIELD_IDS.name}
            name="name"
            type="text"
            autoComplete="name"
            placeholder="مثال: أحمد محمد"
            required
            aria-required="true"
            maxLength={80}
            value={values.name}
            onChange={(event) => handleChange("name", event)}
            aria-invalid={fieldError("name") ? true : undefined}
            aria-describedby={describedBy("name")}
            className={inputClass}
          />
          <FieldError
            id={`${FIELD_IDS.name}-error`}
            message={fieldError("name")}
          />
        </div>

        <div>
          <label htmlFor={FIELD_IDS.email} className={labelClass}>
            البريد الإلكتروني{" "}
            <span className="font-normal text-muted-foreground">
              (اختياري)
            </span>
          </label>
          <input
            id={FIELD_IDS.email}
            name="email"
            type="email"
            dir="ltr"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            maxLength={254}
            value={values.email}
            onChange={(event) => handleChange("email", event)}
            aria-invalid={fieldError("email") ? true : undefined}
            aria-describedby={describedBy("email")}
            className={cn(inputClass, "text-start")}
          />
          <FieldError
            id={`${FIELD_IDS.email}-error`}
            message={fieldError("email")}
          />
        </div>

        <div>
          <label htmlFor={FIELD_IDS.phone} className={labelClass}>
            رقم الهاتف أو واتساب{" "}
            <span className="font-normal text-muted-foreground">
              (اختياري)
            </span>
          </label>
          <input
            id={FIELD_IDS.phone}
            name="phone"
            type="tel"
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+9639xxxxxxxx"
            maxLength={24}
            value={values.phone}
            onChange={(event) => handleChange("phone", event)}
            aria-invalid={fieldError("phone") ? true : undefined}
            aria-describedby={describedBy("phone")}
            className={cn(inputClass, "text-start")}
          />
          <FieldError
            id={`${FIELD_IDS.phone}-error`}
            message={fieldError("phone")}
          />
        </div>

        <div>
          <label htmlFor={FIELD_IDS.subject} className={labelClass}>
            الموضوع{" "}
            <span className="font-normal text-muted-foreground">
              (اختياري)
            </span>
          </label>
          <input
            id={FIELD_IDS.subject}
            name="subject"
            type="text"
            placeholder="مثال: استفسار عن طلب، تصميم خاص…"
            maxLength={150}
            value={values.subject}
            onChange={(event) => handleChange("subject", event)}
            aria-invalid={fieldError("subject") ? true : undefined}
            aria-describedby={describedBy("subject")}
            className={inputClass}
          />
          <FieldError
            id={`${FIELD_IDS.subject}-error`}
            message={fieldError("subject")}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={FIELD_IDS.message} className={labelClass}>
            الرسالة{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <textarea
            id={FIELD_IDS.message}
            name="message"
            rows={6}
            required
            aria-required="true"
            maxLength={5000}
            placeholder="اكتب استفسارك أو تفاصيل طلبك هنا… إن كان سؤالك عن طلب قائم، اذكر رقم الطلب إن أمكن."
            value={values.message}
            onChange={(event) => handleChange("message", event)}
            aria-invalid={fieldError("message") ? true : undefined}
            aria-describedby={describedBy("message", `${FIELD_IDS.message}-hint`)}
            className={textareaClass}
          />
          <FieldError
            id={`${FIELD_IDS.message}-error`}
            message={fieldError("message")}
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p id={`${FIELD_IDS.message}-hint`} className={hintClass}>
              5 أحرف على الأقل، و5000 حرف كحد أقصى.
            </p>
            <p
              dir="ltr"
              aria-hidden="true"
              className={cn(hintClass, "mt-0 shrink-0 tabular-nums")}
            >
              {values.message.length}/5000
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-6 text-muted-foreground">
          بإرسالك الرسالة توافق على{" "}
          <Link
            href="/privacy"
            className="font-semibold text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand"
          >
            سياسة الخصوصية
          </Link>
          . لا نشارك بياناتك مع أي طرف ثالث.
        </p>
        <button
          type="submit"
          disabled={isPending}
          className={buttonVariants({
            size: "lg",
            className: "w-full shrink-0 sm:w-auto sm:min-w-48",
          })}
        >
          {isPending ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              جارٍ الإرسال…
            </>
          ) : (
            <>
              <Send className="size-4" aria-hidden="true" />
              إرسال الرسالة
            </>
          )}
        </button>
      </div>
    </form>
  );
}
