"use client";

import { useActionState, type ReactNode } from "react";
import { CircleAlert, Loader2 } from "lucide-react";
import {
  buttonVariants,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import {
  IDLE_ADMIN_ACTION_STATE,
  type AdminFormAction,
} from "@/lib/admin/types";
import { cn } from "@/lib/utils";

type InlineActionFormProps = {
  /** A Server Action taking hidden `fields` as its FormData. */
  action: AdminFormAction;
  fields: Record<string, string>;
  label: string;
  pendingLabel?: string;
  confirmMessage?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  buttonClassName?: string;
  icon?: ReactNode;
};

/**
 * One-button form bound to an admin Server Action (delete colour/image/product,
 * etc.). Shows the returned Arabic error message inline if the action fails.
 */
export function InlineActionForm({
  action,
  fields,
  label,
  pendingLabel = "جارٍ التنفيذ…",
  confirmMessage,
  variant = "outline",
  size = "sm",
  className,
  buttonClassName,
  icon,
}: InlineActionFormProps) {
  const [state, formAction, pending] = useActionState(
    action,
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
      className={cn("inline-flex flex-col items-start gap-1.5", className)}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        disabled={pending}
        className={cn(buttonVariants({ variant, size }), buttonClassName)}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          icon
        )}
        {pending ? pendingLabel : label}
      </button>
      {state.status === "error" && state.message ? (
        <span
          role="alert"
          className="inline-flex items-start gap-1 text-xs font-semibold leading-5 text-danger"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
