import type { Metadata } from "next";
import { TrackForm } from "@/components/track/TrackForm";
import { Container } from "@/components/ui/Container";
import { SITE_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "تتبّع الطلب",
  description:
    "تابع حالة طلبك من ستايلك بإدخال رقم الطلب ورقم الهاتف: الحالة، تاريخ الطلب، ملخص القطع، والموعد المتوقع للتوصيل في حلب وباقي المحافظات.",
  alternates: { canonical: "/track" },
  openGraph: {
    type: "website",
    locale: "ar_SY",
    siteName: SITE_NAME,
    title: `تتبّع الطلب | ${SITE_NAME}`,
    description:
      "تابع حالة طلبك من ستايلك: الحالة، ملخص القطع، والموعد المتوقع للتوصيل.",
    url: "/track",
  },
};

export default function TrackPage() {
  return (
    <Container className="py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-sm font-bold text-brand">خدمة الطلبات</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          تتبّع طلبك
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          اطمئن على طلبك في أي وقت. أدخل رقم الطلب ورقم الهاتف الذي استخدمته
          عند الشراء لمعرفة حالة الطلب، وتفاصيل القطع، والموعد المتوقع للتوصيل
          إلى حلب أو باقي المحافظات السورية.
        </p>
      </header>

      <TrackForm />
    </Container>
  );
}
