import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  MapPin,
  Palette,
  Quote,
  Ruler,
  Shirt,
  Sparkles,
  Star,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";

const features = [
  {
    icon: Palette,
    title: "استوديو تصميم مباشر",
    description:
      "ارفع صورتك، أضف نصوصك، وحرّك العناصر وكبّرها على معاينة حية للقطعة من الأمام والخلف.",
  },
  {
    icon: BadgeCheck,
    title: "جودة طباعة عالية",
    description:
      "نتحقق من دقة الصورة قبل الطباعة وننبهك إن كانت منخفضة، لنضمن نتيجة واضحة على القماش.",
  },
  {
    icon: Banknote,
    title: "الدفع عند الاستلام",
    description:
      "اطلب بثقة وادفع نقداً عند وصول طلبك إلى بابك، دون أي دفع مسبق.",
  },
  {
    icon: Shirt,
    title: "مقاسات وألوان متعددة",
    description:
      "تيشيرتات وهوديات بخامات مريحة، بمقاسات من S حتى XXL وعدة ألوان تناسب ذوقك.",
  },
];

const steps = [
  {
    number: "1",
    title: "اختر قطعتك",
    description:
      "تصفّح القطع الجاهزة، أو اختر قطعة فارغة وحدّد النوع واللون والمقاس.",
  },
  {
    number: "2",
    title: "صمّم كما تحب",
    description:
      "ارفع صورتك بصيغة PNG أو JPG، أضف نصوصك، ثم رتّب العناصر على الأمام أو الخلف.",
  },
  {
    number: "3",
    title: "اطلب وادفع عند الاستلام",
    description:
      "أضف تصميمك إلى السلة، أدخل بيانات التوصيل، وادفع نقداً عند وصول طلبك.",
  },
];

const customerReviews = [
  {
    name: "أحمد الحلبي",
    city: "حلب",
    rating: 5,
    text: "طلبت هودي بتصميم خاص ووصل خلال يومين لحلب. الطباعة واضحة والألوان مطابقة للمعاينة، والتعامل بالتأكيد الهاتفي كان راقياً جداً.",
  },
  {
    name: "ليلى عبد الرحمن",
    city: "دمشق",
    rating: 5,
    text: "استخدمت استوديو التصميم لأول مرة وما توقعت يكون بهذه السهولة. رفعت صورة ابني وضبطت مكانها، ووصل الطلب مغلفاً بشكل أنيق.",
  },
  {
    name: "عمر الشيخ",
    city: "حلب",
    rating: 5,
    text: "التيشيرت مريح جداً وخفيف، والطباعة ما تغيّرت بعد عدة غسلات. الدفع عند الاستلام خلّاني أطلب بثقة.",
  },
  {
    name: "ريم قاسم",
    city: "حمص",
    rating: 5,
    text: "طلبت تيشيرت جاهز بتصميم عربي، وصل بعد ثلاثة أيام وكانت المقاسات مثل ما هو مكتوب بالضبط. أكيد رح أطلب مرة ثانية.",
  },
  {
    name: "محمد خير الطحان",
    city: "إدلب",
    rating: 5,
    text: "التأكيد عبر واتساب كان سريعاً، والمندوب تواصل معي قبل الوصول. الجودة تستاهل السعر والتجربة مرتبة من البداية للنهاية.",
  },
  {
    name: "نور حاج علي",
    city: "اللاذقية",
    rating: 5,
    text: "أعجبني إني شفت المعاينة من الأمام والخلف قبل الطلب، والنتيجة النهائية طلعت أحلى من المتوقع. شكراً لفريق ستايلك.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* ============ Hero ============ */}
      <section className="relative overflow-hidden border-b border-border">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -start-24 size-80 rounded-full bg-brand-soft blur-3xl"
        />
        <Container className="relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-2 lg:py-24">
          <div className="space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-4 py-1.5 text-xs font-semibold text-muted-foreground sm:text-sm">
              <Sparkles className="size-4 text-brand" aria-hidden="true" />
              طباعة عند الطلب بجودة عالية
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.2] tracking-tight sm:text-5xl lg:text-6xl">
              اطبع تصميمك.{" "}
              <span className="text-brand">البسه بأسلوبك.</span>
            </h1>
            <p className="max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              تيشيرتات وهوديات جاهزة للارتداء، أو ابدأ من قطعة فارغة وارفع صورتك
              وأضف نصك لتشاهد تصميمك على القطعة قبل الطلب. مقاسات من S حتى XXL،
              والدفع عند الاستلام.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/studio" className={buttonVariants({ size: "lg" })}>
                <Palette className="size-5" aria-hidden="true" />
                ابدأ التصميم الآن
              </Link>
              <Link
                href="/shop"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                تسوّق القطع الجاهزة
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
              <li className="inline-flex items-center gap-1.5">
                <Banknote className="size-4 text-brand" aria-hidden="true" />
                الدفع عند الاستلام
              </li>
              <li className="inline-flex items-center gap-1.5">
                <BadgeCheck className="size-4 text-brand" aria-hidden="true" />
                جودة طباعة عالية
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Ruler className="size-4 text-brand" aria-hidden="true" />
                مقاسات S – XXL
              </li>
            </ul>
          </div>

          {/* Decorative brand panel — no product photos yet */}
          <div
            aria-hidden="true"
            className="relative mx-auto w-full max-w-md lg:max-w-none"
          >
            <div className="relative aspect-square w-full overflow-hidden rounded-[2.5rem] bg-foreground p-8 text-background shadow-soft">
              <div className="absolute -top-16 -end-16 size-56 rounded-full bg-brand/30 blur-3xl" />
              <div className="absolute -bottom-20 -start-10 size-56 rounded-full bg-brand/20 blur-3xl" />
              <div className="relative flex h-full flex-col items-center justify-center gap-6">
                <Shirt
                  className="size-40 text-background sm:size-52"
                  strokeWidth={1.1}
                />
                <p className="rounded-full bg-background/10 px-4 py-1.5 text-xs font-semibold text-background/80">
                  معاينة مباشرة على الأمام والخلف
                </p>
              </div>
              <div className="absolute start-6 top-6 rounded-2xl bg-background px-4 py-2 text-xs font-bold text-foreground shadow-soft">
                3 خطوات فقط
              </div>
              <div className="absolute bottom-6 end-6 rounded-2xl bg-brand px-4 py-2 text-xs font-bold text-brand-foreground shadow-soft">
                تصميمك… على قطعتك
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ============ Features ============ */}
      <section className="py-16 sm:py-20" aria-labelledby="features-title">
        <Container>
          <div className="max-w-2xl">
            <p className="text-sm font-bold text-brand">لماذا ستايلك؟</p>
            <h2
              id="features-title"
              className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
            >
              كل ما تحتاجه لقطعة تعبّر عنك
            </h2>
            <p className="mt-3 leading-8 text-muted-foreground">
              من اختيار القطعة إلى وصول الطلب، صممنا كل خطوة لتكون بسيطة وواضحة.
            </p>
          </div>

          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <li
                key={feature.title}
                className="rounded-3xl border border-border bg-card p-6 transition-shadow hover:shadow-soft"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                  <feature.icon className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-bold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {feature.description}
                </p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* ============ How it works ============ */}
      <section
        className="border-y border-border bg-muted/60 py-16 sm:py-20"
        aria-labelledby="steps-title"
      >
        <Container>
          <div className="max-w-2xl">
            <p className="text-sm font-bold text-brand">كيف تعمل الفكرة؟</p>
            <h2
              id="steps-title"
              className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
            >
              ثلاث خطوات من الفكرة إلى الباب
            </h2>
          </div>

          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step) => (
              <li
                key={step.number}
                className="rounded-3xl border border-border bg-background p-6 sm:p-8"
              >
                <span className="grid size-11 place-items-center rounded-full bg-foreground text-base font-extrabold text-background">
                  {step.number}
                </span>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ============ Two paths ============ */}
      <section className="py-16 sm:py-20" aria-labelledby="paths-title">
        <Container className="space-y-8">
          <div className="max-w-2xl">
            <h2
              id="paths-title"
              className="text-2xl font-extrabold tracking-tight sm:text-3xl"
            >
              جاهز للارتداء، أم جاهز للتصميم؟
            </h2>
            <p className="mt-3 leading-8 text-muted-foreground">
              اختر من تشكيلة التصاميم الجاهزة، أو أطلق العنان لخيالك واصنع قطعتك
              الخاصة خطوة بخطوة.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="flex flex-col justify-between gap-8 rounded-[2rem] bg-foreground p-8 text-background sm:p-10">
              <div className="space-y-3">
                <span className="inline-flex rounded-full bg-brand/20 px-3 py-1 text-xs font-bold text-brand">
                  صمّم بنفسك
                </span>
                <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  استوديو التصميم
                </h3>
                <p className="max-w-md leading-8 text-background/70">
                  اختر القطعة واللون، ارفع صورتك أو أضف نصك، وشاهد النتيجة على
                  معاينة حية قبل إضافتها إلى السلة.
                </p>
              </div>
              <Link
                href="/studio"
                className={buttonVariants({
                  size: "lg",
                  className: "self-start",
                })}
              >
                افتح الاستوديو
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </article>

            <article className="flex flex-col justify-between gap-8 rounded-[2rem] border border-border bg-brand-soft p-8 sm:p-10">
              <div className="space-y-3">
                <span className="inline-flex rounded-full bg-background px-3 py-1 text-xs font-bold text-brand">
                  جاهز للارتداء
                </span>
                <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  تشكيلة الجاهز
                </h3>
                <p className="max-w-md leading-8 text-muted-foreground">
                  تصاميم جاهزة مطبوعة بجودة عالية على تيشيرتات وهوديات بخامات
                  مختارة بعناية. اختر لونك ومقاسك وأضفها إلى السلة مباشرة.
                </p>
              </div>
              <Link
                href="/shop"
                className={buttonVariants({
                  variant: "secondary",
                  size: "lg",
                  className: "self-start",
                })}
              >
                تصفّح المتجر
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </article>
          </div>
        </Container>
      </section>

      {/* ============ Customer reviews ============ */}
      <section
        className="border-t border-border bg-muted/60 py-16 sm:py-20"
        aria-labelledby="reviews-title"
      >
        <Container>
          <div className="max-w-2xl">
            <p className="text-sm font-bold text-brand">آراء العملاء</p>
            <h2
              id="reviews-title"
              className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl"
            >
              ماذا يقول عملاؤنا عن ستايلك؟
            </h2>
            <p className="mt-3 leading-8 text-muted-foreground">
              تجارب من زبائن طلبوا قطعاً جاهزة أو صمّموا قطعهم الخاصة عبر
              الاستوديو، من حلب وباقي المحافظات السورية.
            </p>
          </div>

          <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {customerReviews.map((review) => (
              <li key={review.name}>
                <article className="flex h-full flex-col rounded-3xl border border-border bg-background p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      role="img"
                      aria-label={`تقييم ${review.rating} من 5 نجوم`}
                      className="flex items-center gap-0.5"
                    >
                      {Array.from({ length: review.rating }).map((_, index) => (
                        <Star
                          key={index}
                          className="size-4 fill-warning text-warning"
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <Quote
                      className="size-6 text-brand/40 rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                  </div>
                  <blockquote className="mt-4 flex-1 text-sm leading-8 text-foreground/90">
                    <p>«{review.text}»</p>
                  </blockquote>
                  <footer className="mt-5 flex items-center gap-3 border-t border-border pt-4">
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-extrabold text-brand"
                    >
                      {review.name.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{review.name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {review.city}
                      </p>
                    </div>
                  </footer>
                </article>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
