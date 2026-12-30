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
import { ReviewCard } from "@/components/reviews/ReviewCard";
import { ReviewForm } from "@/components/reviews/ReviewForm";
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
import type { Review } from "@/lib/reviews/types";
import {
  type BreadcrumbItem,
  buildBreadcrumbJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

/** `YYYY-MM-DD` for schema.org `datePublished`, or `undefined` if unparsable. */
function toIsoDate(value: string): string | undefined {
  const time = Date.parse(value);
  return Number.isNaN(time)
    ? undefined
    : new Date(time).toISOString().slice(0, 10);
}

type ProductViewProps = {
  product: CatalogProduct;
  /** All active products, used to pick related items. */
  allProducts: CatalogProduct[];
  /** Effective SYP-per-USD rate for display, or `null` to hide SYP. */
  sypRate: number | null;
  /** Whether Sham Cash is enabled and fully configured for checkout. */
  shamCashAvailable: boolean;
  /** Approved customer reviews for this product. */
  reviews: Review[];
  /** International WhatsApp digits for the order CTA, or `null` to hide it. */
  whatsappNumber: string | null;
  /** Shipping fee in USD cents from store settings, or `null` if unknown. */
  shippingFeeCents: number | null;
  /** Free-shipping threshold in USD cents, or `null` when disabled. */
  freeShippingThresholdCents: number | null;
};

/** Full product detail page body (server component). */
export function ProductView({
  product,
  allProducts,
  sypRate,
  shamCashAvailable,
  reviews,
  whatsappNumber,
  shippingFeeCents,
  freeShippingThresholdCents,
}: ProductViewProps) {
  const isBlank = product.kind === "blank";
  const sizes = getProductSizes(product);
  const related = getRelatedProducts(allProducts, product, 4);
  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) /
        reviews.length
      : 0;

  const paymentCard = shamCashAvailable
    ? {
        icon: Banknote,
        title: "طرق دفع مرنة",
        description:
          "ادفع نقداً عند الاستلام، أو عبر شام كاش بعربون مقدّم والباقي عند وصول طلبك.",
      }
    : {
        icon: Banknote,
        title: "الدفع عند الاستلام",
        description:
          "ادفع نقداً لمندوب التوصيل عند استلام طلبك، دون أي دفع مسبق.",
      };

  const infoCards = [
    isBlank
      ? {
          icon: Palette,
          title: "جاهز لتصميمك",
          description:
            "اختر اللون ثم افتح الاستوديو لرفع صورتك أو إضافة نصك ومعاينة تصميمك قبل الطلب.",
        }
      : paymentCard,
    {
      icon: BadgeCheck,
      title: "جودة طباعة عالية",
      description:
        "نطبع التصميم بدقة عالية على خامات مختارة بعناية، مع نصائح عناية تساعد على إطالة عمر القطعة.",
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

  // Only state fabric/insulation specifics that the product description itself
  // supports; everything else stays generic until supplier specs are confirmed.
  const description = product.description ?? "";
  const isWarmHoodie =
    (product.garmentType === "hoodie" ||
      product.garmentType === "sweatshirt") &&
    /مبطّن|دافئ/.test(description);
  const isCotton = /قطن/.test(description);
  const fabricLabel = isWarmHoodie
    ? "خامة مبطّنة دافئة"
    : isCotton
      ? "خامة قطنية مريحة"
      : "خامة مختارة بعناية";

  const qualityBadges = [
    { icon: Shirt, label: fabricLabel },
    { icon: Printer, label: "طباعة عالية الدقة" },
    { icon: Sparkles, label: "ألوان تدوم مع العناية المناسبة" },
    { icon: ShieldCheck, label: "استبدال مجاني للعيوب خلال 48 ساعة" },
  ];

  const qualityPoints = [
    {
      icon: Shirt,
      title: "خامة مريحة للاستخدام اليومي",
      description: isWarmHoodie
        ? "قطعة بخامة مبطّنة تمنحك دفئاً وراحة في الأجواء الباردة، ومع العناية المناسبة تحافظ على شكلها لأطول فترة."
        : isCotton
          ? "قطعة بخامة قطنية مريحة على البشرة ومناسبة للارتداء اليومي، تحافظ على شكلها مع الغسيل اللطيف."
          : "قطعة بخامة مختارة بعناية ومناسبة للاستخدام اليومي، تحافظ على شكلها مع العناية المناسبة.",
    },
    {
      icon: Printer,
      title: "طباعة عالية الدقة",
      description:
        "نطبع تصميمك بدقة عالية وبألوان غنية وتفاصيل واضحة. قد تختلف ألوان الطباعة قليلاً عن ألوان الشاشة، ومع العناية المناسبة تدوم الطباعة لفترة أطول.",
    },
    {
      icon: ShieldCheck,
      title: "فحص يدوي قبل التغليف",
      description:
        "نراجع كل قطعة قبل تغليفها للتأكد من سلامة الخياطة ودقة الطباعة والمقاس، وإن وصلك أي عيب في الطباعة أو التصنيع فأبلغنا خلال 48 ساعة من الاستلام مع صور توضّح المشكلة لنستبدلها مجاناً.",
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
    { label: "الطباعة", value: "طباعة عالية الدقة" },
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
  specs.push({
    label: "طريقة الدفع",
    value: shamCashAvailable
      ? "الدفع عند الاستلام أو شام كاش (عربون مقدّم)"
      : "الدفع عند الاستلام",
  });
  specs.push({
    label: "مدة التوصيل",
    value: "خلال أسبوع من تأكيد الطلب (داخل حلب فقط)",
  });
  specs.push({
    label: "الإرجاع والاستبدال",
    value:
      "للقطع الجاهزة: خلال يوم واحد وفق الشروط. القطع المصممة خصيصاً غير قابلة للإرجاع أو الاستبدال",
  });
  specs.push({
    label: "العناية بالقطعة",
    value: "غسيل بارد، قلب القطعة، وتجنّب المجفف الحار",
  });

  // Structured data (schema.org Product + BreadcrumbList) for rich results.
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
      seller: { "@type": "Organization", name: SITE_NAME },
    },
    // Only publish ratings/reviews that are actually approved and visible.
    ...(reviews.length > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(averageRating.toFixed(2)),
            reviewCount: reviews.length,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, 10).map((review) => ({
            "@type": "Review",
            author: { "@type": "Person", name: review.authorName },
            datePublished: toIsoDate(review.createdAt),
            name: review.title ?? undefined,
            reviewBody: review.body,
            reviewRating: {
              "@type": "Rating",
              ratingValue: review.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
  };

  const breadcrumbItems: BreadcrumbItem[] = [
    { name: "الرئيسية", path: "/" },
    { name: "المتجر", path: "/shop" },
    ...(product.category
      ? [
          {
            name: product.category.name,
            path: `/shop?category=${product.category.slug}`,
          },
        ]
      : []),
    { name: product.title, path: `/product/${product.slug}` },
  ];

  return (
    <Container className="py-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(buildBreadcrumbJsonLd(breadcrumbItems)),
        }}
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
        <ProductPurchase
          product={product}
          sypRate={sypRate}
          shamCashAvailable={shamCashAvailable}
          whatsappNumber={whatsappNumber}
          productUrl={productUrl}
          shippingFeeCents={shippingFeeCents}
          freeShippingThresholdCents={freeShippingThresholdCents}
          rating={
            reviews.length > 0
              ? { average: averageRating, count: reviews.length }
              : null
          }
        />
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

      <section
        id="product-reviews"
        aria-labelledby="product-reviews-title"
        className="mt-14 scroll-mt-24 border-t border-border pt-10"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-brand">آراء العملاء</p>
            <h2
              id="product-reviews-title"
              className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl"
            >
              تقييمات المنتج
            </h2>
            {reviews.length > 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                متوسط التقييم{" "}
                <span className="font-bold tabular-nums text-foreground">
                  {averageRating.toFixed(1)}
                </span>{" "}
                من 5 ({reviews.length}{" "}
                {reviews.length === 1 ? "تقييم" : "تقييمات"})
              </p>
            ) : (
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                لا توجد تقييمات منشورة لهذا المنتج بعد.
              </p>
            )}
          </div>
        </div>

        {reviews.length > 0 ? (
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <li key={review.id}>
                <ReviewCard review={review} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-border bg-muted/40 px-6 py-8 text-center">
            <p className="text-sm font-bold text-foreground">
              شاركنا رأيك بعد تجربة القطعة
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-7 text-muted-foreground">
              اكتب تقييمك أدناه وسيظهر هنا بعد مراجعته من فريق ستايلك.
            </p>
          </div>
        )}

        <div className="mt-8 max-w-2xl">
          <ReviewForm
            productId={product.id}
            heading="قيّم هذا المنتج"
            description="حدّثنا عن تجربتك مع الخامة والطباعة والمقاس. تُنشر التقييمات بعد مراجعتها من فريق ستايلك."
          />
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
              className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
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
