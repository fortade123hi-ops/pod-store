import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type AdminAlertVariant = "success" | "error" | "info" | "warning";

const ALERT_STYLES: Record<AdminAlertVariant, string> = {
  success: "border-success/25 bg-emerald-50 text-emerald-800",
  error: "border-danger/25 bg-red-50 text-red-800",
  info: "border-sky-200 bg-sky-50 text-sky-800",
  warning: "border-warning/30 bg-amber-50 text-amber-900",
};

const ALERT_ICONS = {
  success: CircleCheck,
  error: CircleAlert,
  info: Info,
  warning: TriangleAlert,
} as const;

type AdminAlertProps = {
  variant?: AdminAlertVariant;
  title?: string;
  children?: ReactNode;
  className?: string;
};

/** Inline feedback banner used across admin forms and pages. */
export function AdminAlert({
  variant = "info",
  title,
  children,
  className,
}: AdminAlertProps) {
  const Icon = ALERT_ICONS[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-6",
        ALERT_STYLES[variant],
        className,
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 break-words">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? (
          <div className={cn(title && "mt-0.5")}>{children}</div>
        ) : null}
      </div>
    </div>
  );
}
