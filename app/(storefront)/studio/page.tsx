import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Palette } from "lucide-react";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { StudioLoader } from "@/components/studio/StudioLoader";
import { StudioSkeleton } from "@/components/studio/StudioSkeleton";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import { displaySypRate } from "@/lib/catalog/selectors";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/constants";
import { getDesignableProducts } from "@/lib/studio/selectors";

export const metadata: Metadata = {
  title: "استوديو التصميم",
  description:
    "اختر القطعة واللون، ارفع صورتك، أضف نصوصك، وشاهد تصميمك على معاينة حية قبل الطلب.",
  alternates: { canonical: "/studio" },
  openGraph: {
    type: "website",
    locale: "ar_SY",
    siteName: SITE_NAME,
    title: `استوديو التصميم | ${SITE_NAME}`,
    description:
      "اختر القطعة واللون، ارفع صورتك، أضف نصوصك، وشاهد تصميمك على معاينة حية قبل الطلب.",
    url: "/studio",
  },
};

/**
 * Loads the cached catalog inside Suspense: only blank products that can be
 * customised right now are handed to the client workspace.
 */
async function StudioContents() {
  const result = await getCatalog();

  if (!result.ok) {
    return (
      <CatalogUnavailable reason={result.reason} titleAs="h2" className="mt-8" />
    );
  }

  const products = getDesignableProducts(result.data.products);
  if (products.length === 0) {
    return (
      <div className="mt-8 flex justify-center">
        <div className="flex w-full max-w-xl flex-col items-center rounded-[2rem] border border-border bg-card p-7 text-center shadow-soft sm:p-10">
          <span className="grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand">
            <Palette className="size-8" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold sm:text-2xl">
            لا توجد قطع قابلة للتصميم حالياً
          </h2>
          <p className="mt-3 leading-8 text-muted-foreground">
            لم نعثر على قطع فارغة متوفرة في المخزون. تصفّح المتجر لاختيار قطعة
            جاهزة، أو عد لاحقاً عند توفّر قطع جديدة للتصميم.
          </p>
          <Link
            href="/shop"
            className={buttonVariants({ variant: "outline", className: "mt-6" })}
          >
            تصفّح المتجر
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <StudioLoader
        products={products}
        sypRate={displaySypRate(result.data.settings)}
      />
    </div>
  );
}

export default function StudioPage() {
  return (
    <Container className="py-8 sm:py-12">
      <header className="max-w-3xl">
        <p className="text-sm font-bold text-brand">{SITE_TAGLINE}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          استوديو التصميم
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          اختر القطعة واللون والمقاس، ثم ارفع صورتك أو أضف نصوصك واسحبها وعدّل
          حجمها ودوّرها على معاينة حية للوجه الأمامي والخلفي. نتحقق من دقة
          الطباعة تلقائياً وننبهك إن كانت الصورة أصغر من أن تظهر بحدة كافية.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="mt-8">
            <StudioSkeleton />
          </div>
        }
      >
        <StudioContents />
      </Suspense>
    </Container>
  );
}
