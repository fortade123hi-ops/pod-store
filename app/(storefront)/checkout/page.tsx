import type { Metadata } from "next";
import { Suspense } from "react";
import { CartSkeleton } from "@/components/cart/CartSkeleton";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import { getEnabledProviders } from "@/lib/checkout/providers";

export const metadata: Metadata = {
  title: "إتمام الطلب",
  description:
    "أكمل بيانات التوصيل واختر طريقة الدفع لتأكيد طلبك من ستايلك — الدفع عند الاستلام أو شام كاش بعربون مقدّم.",
  robots: { index: false, follow: true },
};

/**
 * Reads the cached catalog (settings + enabled payment providers) inside
 * Suspense and renders the client checkout form.
 */
async function CheckoutContents() {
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

  const settings = result.data.settings;
  const providers = getEnabledProviders(settings).map((provider) =>
    provider.buildOption(settings),
  );

  return (
    <div className="mt-8">
      <CheckoutForm settings={settings} providers={providers} />
    </div>
  );
}

const STEPS = ["السلة", "البيانات والدفع", "التأكيد"] as const;

export default function CheckoutPage() {
  return (
    <Container className="py-8 sm:py-12">
      <header className="max-w-2xl">
        <p className="text-sm font-bold text-brand">الخطوة الأخيرة</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          إتمام الطلب
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          أدخل بيانات التوصيل، اختر طريقة الدفع، ثم أكّد طلبك. سنتصل بك
          هاتفياً لتأكيد الطلب قبل بدء التجهيز.
        </p>

        <ol
          aria-label="خطوات إتمام الطلب"
          className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs font-bold"
        >
          {STEPS.map((step, index) => {
            const current = index === 1;
            const done = index === 0;
            return (
              <li key={step} className="flex items-center gap-2">
                <span
                  aria-current={current ? "step" : undefined}
                  className={
                    current
                      ? "inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 text-background"
                      : done
                        ? "inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-brand"
                        : "inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-muted-foreground"
                  }
                >
                  <span aria-hidden="true" className="tabular-nums">
                    {index + 1}
                  </span>
                  {step}
                </span>
                {index < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="h-px w-5 bg-border sm:w-8"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </header>

      <Suspense
        fallback={
          <div className="mt-8">
            <CartSkeleton />
          </div>
        }
      >
        <CheckoutContents />
      </Suspense>
    </Container>
  );
}
