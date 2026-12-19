/** Shared Tailwind class strings for the admin dashboard forms/panels. */

export const adminInputClass =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-60";

export const adminTextareaClass =
  "min-h-24 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm leading-7 text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-60";

export const adminSelectClass = `${adminInputClass} appearance-none`;

export const adminLabelClass = "mb-1.5 block text-sm font-bold text-foreground";

export const adminHintClass = "mt-1.5 text-xs leading-5 text-muted-foreground";

export const adminCardClass =
  "rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6";

export const adminCheckboxClass =
  "size-4.5 shrink-0 rounded border border-input accent-brand";
