import Link from "next/link";
import {
  BadgeCheck,
  Banknote,
  Palette,
  Printer,
  Ruler,
  ShieldCheck,
  Shirt,
  Sparkles,
} from "lucide-react";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { ProductPurchase } from "@/components/product/ProductPurchase";
import { Container } from "@/components/ui/Container";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import {
  getProductSizes,
  getRelatedProducts,
  getTotalStock,
} from "@/lib/catalog/selectors";
import type { CatalogProduct } from "@/lib/catalog/types";
import { SITE_NAME, getSiteUrl } from "@/lib/constants";
import { serializeJsonLd } from "@/lib/seo";

type ProductViewProps = {
  product: CatalogProduct;
  /** All active products, used to pick related items. */
  allProducts: CatalogProduct[];
  /** Effective SYP-per-USD rate for display, or `null` to hide SYP. */
  sypRate: number | null;
};

/** Full product detail page body (server component). */
export function ProductView({
  product,
  allProducts,
  sypRate,
}: ProductViewProps) {
  const isBlank = product.kind === "blank";
  const sizes = getProductSizes(product);
  const related = getRelatedProducts(allProducts, product, 4);

  const infoCards = [
    isBlank
      ? {
          icon: Palette,
          title: "جاهز لتصميمك",
          description:
            "اختر اللون ثم افتح الاستوديو لرفع صورتك أو إضافة نصك ومعاينة تصميمك قبل الطلب.",
        }
      : {
          icon: Banknote,
          title: "الدفع عند الاستلام",
          description:
            "ادفع نقداً عند وصول طلبك إلى بابك، دون أي دفع مسبق.",
        },
    {
      icon: BadgeCheck,
      title: "جودة طباعة عالية",
      description:
        "نطبع التصميم بدقة عالية على خامات مختارة بعناية لتدوم القطعة طويلاً.",
    },
    {
      icon: Ruler,
      title: "المقاسات والألوان",
      description:
        sizes.length > 0
          ? `متوفر بمقاسات ${sizes.join("، ")}${
              product.colors.length > 0
                ? ` وبـ ${product.colors.length} ألوان مختلفة`
                : ""
            }.`
          : "تصفّح الألوان والمقاسات المتاحة واختر ما يناسبك.",
    },
  ];

  const fabricLabel =
    product.garmentType === "hoodie"
      ? "قطن مبطّن دافئ"
      : "قطن مموّش 100%";

  const qualityBadges = [
    { icon: Shirt, label: fabricLabel },
    { icon: Printer, label: "طباعة DTF عالية التحمل" },
    { icon: Sparkles, label: "ألوان ثابتة بعد الغسيل" },
    { icon: ShieldCheck, label: "استبدال مجاني للعيوب" },
  ];

  const qualityPoints = [
    {
      icon: Shirt,
      title: "خامة مريحة تدوم طويلاً",
      description:
        product.garmentType === "hoodie"
          ? "هودي بخامة قطنية سميكة ومبطّنة من الداخل تمنحك دفئاً وراحة في أجواء حلب الباردة، مع حياكة متينة تحافظ على شكله بعد الغسيل."
          : "تيشيرت من القطن المموّش 100% ناعم على البشرة ويتنفّس بسهولة، يحافظ على شكله ولونه بعد الغسيل المتكرر.",
    },
    {
      icon: Printer,
      title: "طباعة DTF عالية الدقة",
      description:
        "نطبع تصميمك بتقنية DTF الحديثة بألوان غنية وتفاصيل حادة، مع ثبات ممتاز للطباعة يتحمّل الغسيل المتكرر دون تشقق أو بهتان.",
    },
    {
      icon: ShieldCheck,
      title: "فحص يدوي قبل التغليف",
      description:
        "نراجع كل قطعة قبل تغليفها للتأكد من سلامة الخياطة ودقة الطباعة والمقاس، وإن وصلك أي عيب في الطباعة أو التصنيع نستبدله مجاناً خلال 48 ساعة.",
    },
    {
      icon: Sparkles,
      title: "عناية سهلة تطيل عمر القطعة",
      description:
        "اغسل القطعة بماء بارد وقلبها للداخل، وتجنّب المبيض والمجفف الحار، واكوِ الطباعة من الجهة الخلفية لتحافظ على جمالها لأطول فترة.",
    },
  ];

  const specs: Array<{ label: string; value: string }> = [
    { label: "نوع المنتج", value: PRODUCT_KIND_LABELS[product.kind] },
    { label: "نوع القطعة", value: GARMENT_TYPE_LABELS[product.garmentType] },
    { label: "الخامة", value: fabricLabel },
    { label: "تقنية الطباعة", value: "طباعة DTF عالية التحمل" },
  ];
  if (product.category) {
    specs.push({ label: "التصنيف", value: product.category.name });
  }
  if (sizes.length > 0) {
    specs.push({ label: "المقاسات المتاحة", value: sizes.join("، ") });
  }
  if (product.colors.length > 0) {
    specs.push({
      label: "الألوان المتاحة",
      value: product.colors.map((color) => color.name).join("، "),
    });
  }
  specs.push({ label: "طريقة الدفع", value: "الدفع عند الاستلام" });
  specs.push({
    label: "العناية بالقطعة",
    value: "غسيل بارد، قلب القطعة، وتجنّب المجفف الحار",
  });

  // Structured data (schema.org Product) for rich search results.
  const productUrl = `${getSiteUrl()}/product/${product.slug}`;
  const variantPrices = product.variants.map((variant) => variant.priceCents);
  const offerPriceCents =
    variantPrices.length > 0
      ? Math.min(...variantPrices)
      : product.basePriceCents;
  const imageUrls = Array.from(
    new Set([
      ...product.images.map((image) => image.url),
      ...product.colors
        .map((color) => color.imageUrl)
        .filter((url): url is string => Boolean(url)),
    ]),
  );
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description ?? undefined,
    category: product.category?.name,
    brand: { "@type": "Brand", name: SITE_NAME },
    image: imageUrls.length > 0 ? imageUrls : undefined,
    url: productUrl,
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "USD",
      price: (offerPriceCents / 100).toFixed(2),
      availability:
        getTotalStock(product) > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <Container className="py-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <nav
        aria-label="مسار التنقل"
        className="text-xs text-muted-foreground sm:text-sm"
      >
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="transition-colors hover:text-foreground">
              الرئيسية
            </Link>
          </li>
          <li aria-hidden="true" className="text-border">
            /
          </li>
          <li>
            <Link
              href="/shop"
              className="transition-colors hover:text-foreground"
            >
              المتجر
            </Link>
          </li>
          {product.category && (
            <>
              <li aria-hidden="true" className="text-border">
                /
              </li>
              <li>
                <Link
                  href={`/shop?category=${product.category.slug}`}
                  className="transition-colors hover:text-foreground"
                >
                  {product.category.name}
                </Link>
              </li>
            </>
          )}
          <li aria-hidden="true" className="text-border">
            /
          </li>
          <li
            aria-current="page"
            className="line-clamp-1 max-w-40 font-semibold text-foreground sm:max-w-xs"
          >
            {product.title}
          </li>
        </ol>
      </nav>

      <div className="mt-6">
        <ProductPurchase product={product} sypRate={sypRate} />
      </div>

      <section
        aria-labelledby="product-info-title"
        className="mt-14 border-t border-border pt-10"
      >
        <h2
          id="product-info-title"
          className="text-xl font-extrabold tracking-tight sm:text-2xl"
        >
          معلومات عن القطعة
        </h2>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {infoCards.map((card) => (
            <article
              key={card.title}
              className="rounded-3xl border border-border bg-card p-5 sm:p-6"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
                <card.icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-bold">{card.title}</h3>
              <p className="mt-1.5 text-sm leading-7 text-muted-foreground">
                {card.description}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
          <h3 className="text-lg font-extrabold tracking-tight">
            لماذا تطمئن لجودة ستايلك؟
          </h3>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="أبرز مواصفات الجودة">
            {qualityBadges.map((badge) => (
              <li
                key={badge.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand/20 bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand"
              >
                <badge.icon className="size-3.5" aria-hidden="true" />
                {badge.label}
              </li>
            ))}
          </ul>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {qualityPoints.map((point) => (
              <article
                key={point.title}
                className="rounded-2xl border border-border bg-muted/40 p-4 sm:p-5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-background text-brand shadow-sm">
                    <point.icon className="size-4" aria-hidden="true" />
                  </span>
                  <h4 className="font-bold leading-6">{point.title}</h4>
                </div>
                <p className="mt-2.5 text-sm leading-7 text-muted-foreground">
                  {point.description}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
          <h3 className="text-sm font-bold text-muted-foreground">المواصفات</h3>
          <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {specs.map((spec) => (
              <div
                key={spec.label}
                className="flex items-start justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3 text-sm"
              >
                <dt className="shrink-0 text-muted-foreground">
                  {spec.label}
                </dt>
                <dd className="text-end font-semibold">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {related.length > 0 && (
        <section
          aria-labelledby="related-title"
          className="mt-14 border-t border-border pt-10"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-brand">اختر أيضاً</p>
              <h2
                id="related-title"
                className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl"
              >
                قد يعجبك أيضاً
              </h2>
            </div>
            <Link
              href="/shop"
              className="text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              عرض كل المنتجات
            </Link>
          </div>
          <ProductGrid products={related} sypRate={sypRate} className="mt-6" />
        </section>
      )}
    </Container>
  );
}
