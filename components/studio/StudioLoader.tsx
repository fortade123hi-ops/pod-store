"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { StudioSkeleton } from "@/components/studio/StudioSkeleton";
import type { CatalogProduct } from "@/lib/catalog/types";
import type { StudioPattern } from "@/lib/studio/types";

/**
 * The workspace (canvas controls, inspector, garment picker, persistence) is
 * the heaviest part of the studio. Splitting it out of the route's initial
 * bundle keeps it from being prefetched and parsed on every storefront page
 * that links to `/studio`, and lets `/studio` paint its heading first.
 */
const StudioWorkspace = dynamic(
  () =>
    import("@/components/studio/StudioWorkspace").then(
      (mod) => mod.StudioWorkspace,
    ),
  { ssr: false, loading: () => <StudioSkeleton /> },
);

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
