"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import {
  buttonVariants,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AdminSubmitButtonProps = {
  label?: string;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** Override the form-status pending flag (e.g. from `useActionState`). */
  pending?: boolean;
  disabled?: boolean;
  confirmMessage?: string;
  children?: ReactNode;
  "aria-label"?: string;
  title?: string;
};

/**
 * Submit button that shows a spinner while its parent form is submitting and
 * optionally asks for confirmation before submitting destructive actions.
 */
export function AdminSubmitButton({
  label,
  pendingLabel = "جارٍ الحفظ…",
  variant = "primary",
  size = "md",
  className,
  pending,
  disabled,
  confirmMessage,
  children,
  ...rest
}: AdminSubmitButtonProps) {
  const status = useFormStatus();
  const isPending = pending ?? status.pending;

  return (
    <button
      type="submit"
      disabled={disabled || isPending}
      onClick={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...rest}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : null}
      {isPending ? pendingLabel : (children ?? label)}
    </button>
  );
}
