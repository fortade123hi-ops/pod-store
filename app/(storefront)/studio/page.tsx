import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info, Palette } from "lucide-react";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { StudioLoader } from "@/components/studio/StudioLoader";
import { StudioSkeleton } from "@/components/studio/StudioSkeleton";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import { displaySypRate } from "@/lib/catalog/selectors";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/constants";
import { getDesignableProducts } from "@/lib/studio/selectors";
import { getActiveStudioPatterns } from "@/lib/studio/patterns";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo";

const STUDIO_TITLE = "استوديو التصميم";
const STUDIO_DESCRIPTION =
  "اختر القطعة واللون، ارفع صورتك، أضف نصوصك، وشاهد تصميمك على معاينة حية قبل الطلب.";

export const metadata: Metadata = {
  title: STUDIO_TITLE,
  description: STUDIO_DESCRIPTION,
  alternates: { canonical: "/studio" },
  openGraph: buildOpenGraph({
    title: `${STUDIO_TITLE} | ${SITE_NAME}`,
    description: STUDIO_DESCRIPTION,
    path: "/studio",
  }),
  twitter: buildTwitterCard({
    title: `${STUDIO_TITLE} | ${SITE_NAME}`,
    description: STUDIO_DESCRIPTION,
  }),
};

/**
 * Loads the cached catalog inside Suspense: only blank products that can be
 * customised right now are handed to the client workspace.
 */
async function StudioContents() {
  const [result, patterns] = await Promise.all([
    getCatalog(),
    getActiveStudioPatterns(),
  ]);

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
        patterns={patterns}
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
          اختر القطعة واللون والمقاس، ثم ارفع صورتك أو أضف نصوصك أو اختر نقشة
          جاهزة من الموقع، واسحبها وعدّل حجمها ودوّرها على معاينة حية للوجه
          الأمامي والخلفي. نتحقق من دقة الطباعة تلقائياً وننبهك إن كانت الصورة
          أصغر من أن تظهر بحدة كافية.
        </p>
      </header>

      <aside
        aria-label="سياسة الإرجاع والاستبدال للقطع المصممة"
        className="mt-6 flex max-w-3xl items-start gap-3.5 rounded-2xl border border-warning/25 bg-warning/5 p-4 sm:gap-4 sm:p-5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning">
          <Info className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-foreground sm:text-base">
            ملاحظة حول الإرجاع والاستبدال
          </p>
          <p className="mt-1.5 text-sm leading-7 text-muted-foreground">
            القطع المصممة خصيصاً غير قابلة للإرجاع أو الاستبدال بعد الاستلام.
            أما القطع الجاهزة فيمكن إرجاعها أو استبدالها خلال يوم واحد من
            الاستلام وفق الشروط. وإذا وصلت قطعتك بعيب في الطباعة أو التصنيع
            فأبلغنا خلال 48 ساعة من الاستلام مع صور توضّح المشكلة وسنستبدلها
            مجاناً.
          </p>
          <Link
            href="/terms"
            className="mt-1 inline-flex min-h-11 items-center text-xs font-bold text-foreground underline decoration-warning/50 underline-offset-4 transition-colors hover:text-brand"
          >
            اقرأ سياسة الإرجاع والاستبدال
          </Link>
        </div>
      </aside>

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
