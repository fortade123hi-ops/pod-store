"use client";

import { useSearchParams } from "next/navigation";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";
import type { CatalogProduct } from "@/lib/catalog/types";

type StudioLoaderProps = {
  products: CatalogProduct[];
  sypRate: number | null;
};

/**
 * Reads the optional `?product=<slug>&color=<colorId>` preselection on the
 * client (keeps `/studio` statically prerenderable under Cache Components) and
 * hands it to the workspace as its initial state.
 */
export function StudioLoader({ products, sypRate }: StudioLoaderProps) {
  const searchParams = useSearchParams();
  return (
    <StudioWorkspace
      products={products}
      sypRate={sypRate}
      initialProductSlug={searchParams.get("product")}
      initialColorId={searchParams.get("color")}
    />
  );
}
