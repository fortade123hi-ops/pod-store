import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderConfirmation } from "@/components/checkout/OrderConfirmation";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import { displaySypRate } from "@/lib/catalog/selectors";
import { getSupportWhatsAppUrl } from "@/lib/constants";
import {
  DEFAULT_SHAM_CASH_DEPOSIT_PERCENT,
  isValidDepositPercent,
} from "@/lib/checkout/sham-cash";

export const metadata: Metadata = {
  title: "تم تأكيد الطلب",
  description: "تفاصيل طلبك من ستايلك وخطوات التأكيد والتوصيل.",
  robots: { index: false, follow: false },
};

/**
 * Reads the cached catalog for the SYP display rate + WhatsApp number, then
 * renders the client confirmation (which reads the receipt saved locally).
 * Even if the catalog cannot be loaded the confirmation still works.
 */
async function ConfirmationContents() {
  const result = await getCatalog();
  const settings = result.ok ? result.data.settings : null;
  const sypRate = displaySypRate(settings);
  const whatsappUrl = getSupportWhatsAppUrl(
    settings,
    "مرحباً! لدي استفسار حول طلبي في ستايلك.",
  );

  const shamCashAccount = settings?.shamCashAccountNumber
    ? {
        accountNumber: settings.shamCashAccountNumber,
        accountName: settings.shamCashAccountName ?? "",
        instructions: settings.shamCashInstructions,
        depositPercent: isValidDepositPercent(settings.shamCashDepositPercent)
          ? settings.shamCashDepositPercent
          : DEFAULT_SHAM_CASH_DEPOSIT_PERCENT,
      }
    : null;

  return (
    <OrderConfirmation
      sypRate={sypRate}
      whatsappUrl={whatsappUrl}
      shamCashAccount={shamCashAccount}
    />
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Container className="py-8 sm:py-12">
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="mx-auto max-w-4xl">
            <span className="sr-only">جارٍ تحميل تفاصيل الطلب…</span>
            <div
              aria-hidden="true"
              className="h-72 animate-pulse rounded-[2rem] bg-muted"
            />
          </div>
        }
      >
        <ConfirmationContents />
      </Suspense>
    </Container>
  );
}
