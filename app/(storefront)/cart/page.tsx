import type { Metadata } from "next";
import { Suspense } from "react";
import { CartSkeleton } from "@/components/cart/CartSkeleton";
import { CartView } from "@/components/cart/CartView";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";

export const metadata: Metadata = {
  title: "سلة التسوق",
  description:
    "راجع قطعك الجاهزة وتصاميمك الخاصة، عدّل الكميات، وتأكد من الإجمالي والشحن قبل إتمام الطلب.",
  robots: { index: false, follow: true },
};

/**
 * Reads the cached catalog (for `store_settings` totals/shipping) inside
 * Suspense. The cart itself lives in localStorage and renders client-side.
 */
async function CartContents() {
  const result = await getCatalog();

  if (!result.ok) {
    return (
      <CatalogUnavailable
        reason={result.reason}
        titleAs="h2"
        className="mt-8"
      />
    );
  }

  return (
    <div className="mt-8">
      <CartView settings={result.data.settings} />
    </div>
  );
}

export default function CartPage() {
  return (
    <Container className="py-8 sm:py-12">
      <header className="max-w-2xl">
        <p className="text-sm font-bold text-brand">خطوة واحدة تفصلك عن طلبك</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          سلة التسوق
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          راجع قطعك الجاهزة وتصاميمك الخاصة، عدّل الكميات، وتأكد من الإجمالي
          والشحن قبل إتمام الطلب.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="mt-8">
            <CartSkeleton />
          </div>
        }
      >
        <CartContents />
      </Suspense>
    </Container>
  );
}
