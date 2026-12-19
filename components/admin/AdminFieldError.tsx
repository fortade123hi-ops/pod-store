import { cn } from "@/lib/utils";

type AdminFieldErrorProps = {
  id: string;
  message?: string;
  className?: string;
};

/** Inline validation error shown under an admin form field. */
export function AdminFieldError({ id, message, className }: AdminFieldErrorProps) {
  if (!message) return null;
  return (
    <p
      id={id}
      className={cn("mt-1.5 text-xs font-semibold leading-5 text-danger", className)}
    >
      {message}
    </p>
  );
}
