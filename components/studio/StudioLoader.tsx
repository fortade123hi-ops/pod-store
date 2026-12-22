"use client";

import { useSearchParams } from "next/navigation";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";
import type { CatalogProduct } from "@/lib/catalog/types";
import type { StudioPattern } from "@/lib/studio/types";

type StudioLoaderProps = {
  products: CatalogProduct[];
  sypRate: number | null;
  patterns: StudioPattern[];
};

/**
 * Reads the optional `?product=<slug>&color=<colorId>` preselection on the
 * client (keeps `/studio` statically prerenderable under Cache Components) and
 * hands it to the workspace as its initial state.
 */
export function StudioLoader({ products, sypRate, patterns }: StudioLoaderProps) {
  const searchParams = useSearchParams();
  return (
    <StudioWorkspace
      products={products}
      sypRate={sypRate}
      patterns={patterns}
      initialProductSlug={searchParams.get("product")}
      initialColorId={searchParams.get("color")}
    />
  );
}
