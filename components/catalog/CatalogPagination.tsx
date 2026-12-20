import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/utils";

type CatalogPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  buildHref: (page: number) => string;
  className?: string;
};

export function CatalogPagination({
  page,
  totalPages,
  total,
  pageSize,
  buildHref,
  className,
}: CatalogPaginationProps) {
  if (total <= 0 || totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className={cn("space-y-3", className)}>
      <p className="text-center text-xs font-semibold text-muted-foreground sm:text-sm">
        عرض{" "}
        <span className="tabular-nums text-foreground">
          {from}–{to}
        </span>{" "}
        من <span className="tabular-nums text-foreground">{total}</span> منتج
      </p>
      <Pagination
        page={page}
        totalPages={totalPages}
        buildHref={buildHref}
        ariaLabel="ترقيم صفحات المنتجات"
      />
    </div>
  );
}
