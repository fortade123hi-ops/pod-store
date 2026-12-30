import type { Metadata } from "next";
import { TrackForm } from "@/components/track/TrackForm";
import { Container } from "@/components/ui/Container";
import { SITE_NAME } from "@/lib/constants";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo";

const TRACK_TITLE = "تتبّع الطلب";
const TRACK_DESCRIPTION =
  "تابع حالة طلبك من ستايلك بإدخال رقم الطلب ورقم الهاتف: الحالة، تاريخ الطلب، ملخص القطع، والموعد المتوقع للتوصيل.";

export const metadata: Metadata = {
  title: TRACK_TITLE,
  description: TRACK_DESCRIPTION,
  alternates: { canonical: "/track" },
  openGraph: buildOpenGraph({
    title: `${TRACK_TITLE} | ${SITE_NAME}`,
    description: TRACK_DESCRIPTION,
    path: "/track",
  }),
  twitter: buildTwitterCard({
    title: `${TRACK_TITLE} | ${SITE_NAME}`,
    description: TRACK_DESCRIPTION,
  }),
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
          إلى عنوانك.
        </p>
      </header>

      <TrackForm />
    </Container>
  );
}
