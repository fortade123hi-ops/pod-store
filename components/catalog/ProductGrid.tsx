import { ProductCard } from "@/components/catalog/ProductCard";
import type { CatalogProduct } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type ProductGridProps = {
  products: CatalogProduct[];
  sypRate: number | null;
  className?: string;
};

/** Responsive product grid: two columns from 360px up, more on larger screens. */
export function ProductGrid({ products, sypRate, className }: ProductGridProps) {
  return (
    <ul
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4",
        className,
      )}
    >
      {products.map((product) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} sypRate={sypRate} />
        </li>
      ))}
    </ul>
  );
}
