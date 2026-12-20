import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/utils";

type AdminPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  /** Singular noun shown in the summary, e.g. "طلب". */
  itemLabel: string;
  buildHref: (page: number) => string;
  className?: string;
};

export function AdminPagination({
  page,
  totalPages,
  total,
  pageSize,
  itemLabel,
  buildHref,
  className,
}: AdminPaginationProps) {
  if (total <= 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-between gap-3 sm:flex-row",
        className,
      )}
    >
      <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
        عرض{" "}
        <span className="tabular-nums text-foreground">
          {from}–{to}
        </span>{" "}
        من <span className="tabular-nums text-foreground">{total}</span>{" "}
        {itemLabel}
      </p>
      <Pagination
        page={page}
        totalPages={totalPages}
        buildHref={buildHref}
        ariaLabel="ترقيم صفحات القائمة"
      />
    </div>
  );
}
