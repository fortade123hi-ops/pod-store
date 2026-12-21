"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  ShieldCheck,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { CartItemRow } from "@/components/cart/CartItemRow";
import { CartSkeleton } from "@/components/cart/CartSkeleton";
import { ClearCartButton } from "@/components/cart/ClearCartButton";
import { EmptyCart } from "@/components/cart/EmptyCart";
import { TotalsBreakdown } from "@/components/cart/TotalsBreakdown";
import { buttonVariants } from "@/components/ui/button";
import {
  clearCart,
  removeCartItem,
  updateCartItemQuantity,
  useCartItems,
} from "@/lib/cart/store";
import { getCartCount, getCartTotals } from "@/lib/cart/totals";
import { displaySypRate } from "@/lib/catalog/selectors";
import type { StoreSettings } from "@/lib/catalog/types";
import { getEnabledProviders } from "@/lib/checkout/providers";
import { getSupportWhatsAppUrl } from "@/lib/constants";
import { useIsClient } from "@/lib/hooks/useIsClient";

type CartViewProps = {
  /** Store settings from the catalog, or `null` when the row is missing. */
  settings: StoreSettings | null;
};

/**
 * Interactive cart: reads the localStorage cart after hydration, lets the
 * buyer edit quantities / remove lines, and shows the live totals with the
 * same shipping rule `place_order` applies on the server.
 */
export function CartView({ settings }: CartViewProps) {
  const isClient = useIsClient();
  const items = useCartItems();

  // Wait for hydration before reading localStorage so we never flash the
  // empty state (and never mismatch the server HTML).
  if (!isClient) return <CartSkeleton />;

  if (items.length === 0) return <EmptyCart />;

  const sypRate = displaySypRate(settings);
  const totals = getCartTotals(items, settings);
  const count = getCartCount(items);
  const enabledProviders = getEnabledProviders(settings);
  const canCheckout = enabledProviders.length > 0;
  const codEnabled = enabledProviders.some((provider) => provider.id === "cod");
  const shamCashProvider = enabledProviders.find(
    (provider) => provider.id === "sham_cash",
  );
  const shamCashOption = shamCashProvider?.buildOption(settings) ?? null;
  const whatsappUrl = getSupportWhatsAppUrl(
    settings,
    "مرحباً! أحتاج مساعدة لإتمام طلبي في ستايلك.",
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-label="القطع في السلة" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-muted-foreground">
            لديك{" "}
            <span className="font-extrabold text-foreground tabular-nums">
              {count}
            </span>{" "}
            {count === 1 ? "قطعة" : "قطع"} في السلة
          </p>
          <ClearCartButton onClear={clearCart} />
        </div>

        <ul className="space-y-3">
          {items.map((item) => (
            <CartItemRow
              key={item.key}
              item={item}
              sypRate={sypRate}
              onQuantityChange={updateCartItemQuantity}
              onRemove={removeCartItem}
            />
          ))}
        </ul>

        <div className="pt-1">
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            متابعة التسوق
          </Link>
        </div>
      </section>

      <aside
        aria-labelledby="cart-summary-title"
        className="min-w-0 lg:sticky lg:top-24"
      >
        <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
          <h2 id="cart-summary-title" className="text-lg font-extrabold">
            ملخص الطلب
          </h2>

          <TotalsBreakdown
            className="mt-5"
            subtotalCents={totals.subtotalCents}
            shippingFeeCents={totals.shippingFeeCents}
            totalCents={totals.totalCents}
            freeShippingApplied={totals.freeShippingApplied}
            amountToFreeShippingCents={totals.amountToFreeShippingCents}
            thresholdCents={settings?.freeShippingThresholdCents ?? null}
            shippingKnown={settings !== null}
            sypRate={sypRate}
          />

          <div className="mt-6 space-y-3">
            {canCheckout ? (
              <Link
                href="/checkout"
                className={buttonVariants({
                  size: "lg",
                  className: "w-full",
                })}
              >
                إتمام الطلب
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  aria-describedby="checkout-unavailable-note"
                  className={buttonVariants({
                    size: "lg",
                    className: "w-full",
                  })}
                >
                  إتمام الطلب
                </button>
                <p
                  id="checkout-unavailable-note"
                  className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-xs font-semibold leading-6"
                >
                  <TriangleAlert
                    className="mt-1 size-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>
                    {settings === null
                      ? "تعذّر تحميل إعدادات المتجر حالياً، لذلك لا يمكن إتمام الطلب الآن. يرجى المحاولة بعد قليل."
                      : "لا تتوفر حالياً أي طريقة دفع مفعّلة، لذلك لا يمكن إتمام الطلب من الموقع. "}
                    {whatsappUrl && (
                      <>
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-brand underline underline-offset-4 hover:text-brand-hover"
                        >
                          تواصل معنا عبر واتساب
                        </a>{" "}
                        لإتمام طلبك.
                      </>
                    )}
                  </span>
                </p>
              </>
            )}
          </div>

          <ul className="mt-5 space-y-2.5 border-t border-border pt-4 text-xs leading-6 text-muted-foreground">
            {codEnabled && (
              <li className="flex items-center gap-2">
                <Banknote
                  className="size-4 shrink-0 text-brand"
                  aria-hidden="true"
                />
                الدفع نقداً عند الاستلام.
              </li>
            )}
            {shamCashOption && (
              <li className="flex items-center gap-2">
                <Wallet
                  className="size-4 shrink-0 text-brand"
                  aria-hidden="true"
                />
                شام كاش: ادفع{" "}
                {shamCashOption.depositPercent ?? 20}% عربوناً مقدماً والباقي
                عند الاستلام.
              </li>
            )}
            <li className="flex items-center gap-2">
              <ShieldCheck
                className="size-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              بياناتك تُستخدم فقط لتأكيد الطلب وتوصيله.
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
