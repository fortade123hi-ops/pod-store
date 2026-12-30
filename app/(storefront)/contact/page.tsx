import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Clock,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import type { StoreSettings } from "@/lib/catalog/types";
import { isShamCashConfigured } from "@/lib/checkout/sham-cash";
import {
  SITE_NAME,
  WHATSAPP_DEFAULT_MESSAGE,
  getContactInfo,
  getSupportWhatsAppUrl,
} from "@/lib/constants";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo";

const CONTACT_TITLE = "تواصل معنا";
const CONTACT_DESCRIPTION =
  "لديك سؤال عن منتج أو تصميم خاص أو طلب؟ تواصل مع فريق ستايلك عبر النموذج أو واتساب أو الهاتف وسنرد عليك في أقرب وقت.";

export const metadata: Metadata = {
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  alternates: { canonical: "/contact" },
  openGraph: buildOpenGraph({
    title: `${CONTACT_TITLE} | ${SITE_NAME}`,
    description: CONTACT_DESCRIPTION,
    path: "/contact",
  }),
  twitter: buildTwitterCard({
    title: `${CONTACT_TITLE} | ${SITE_NAME}`,
    description: CONTACT_DESCRIPTION,
  }),
};

type ContactChannels = {
  /** Prefilled wa.me link (settings first, env fallback). */
  whatsappUrl: string | null;
  /** WhatsApp number formatted for display, e.g. `+963959882783`. */
  whatsappNumber: string | null;
  phone: string | null;
  email: string | null;
};

/** Resolve public contact channels: `store_settings` first, env fallback. */
function resolveChannels(settings: StoreSettings | null): ContactChannels {
  const env = getContactInfo();
  const whatsappDigits =
    (settings?.whatsappNumber ?? "").replace(/\D/g, "") || env.whatsapp || null;
  const phone = settings?.contactPhone?.trim() || env.phone || null;
  const email = settings?.contactEmail?.trim() || env.email || null;

  return {
    whatsappUrl: getSupportWhatsAppUrl(settings, WHATSAPP_DEFAULT_MESSAGE),
    whatsappNumber: whatsappDigits
      ? whatsappDigits.startsWith("+")
        ? whatsappDigits
        : `+${whatsappDigits}`
      : null,
    phone,
    email,
  };
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function ContactChannelsCard({ channels }: { channels: ContactChannels }) {
  const hasAnyChannel = Boolean(
    channels.whatsappUrl || channels.phone || channels.email,
  );

  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
      <h2
        id="contact-channels-title"
        className="text-xl font-extrabold tracking-tight"
      >
        قنوات التواصل المباشر
      </h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">
        تفضّل بالتواصل عبر واتساب للحصول على رد أسرع من فريق المتجر، أو اتصل
        بنا مباشرة خلال أوقات العمل.
      </p>

      {channels.whatsappUrl ? (
        <a
          href={channels.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white shadow-soft transition-colors hover:bg-[#1ebe5b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          راسلنا على واتساب
        </a>
      ) : null}

      {hasAnyChannel ? (
        <ul className="mt-5 space-y-3 text-sm">
          {channels.whatsappUrl && channels.whatsappNumber ? (
            <li className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                <MessageCircle className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  واتساب
                </span>
                <a
                  href={channels.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="block text-start font-bold tabular-nums text-foreground transition-colors hover:text-brand"
                >
                  {channels.whatsappNumber}
                </a>
              </span>
            </li>
          ) : null}

          {channels.phone ? (
            <li className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                <Phone className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  اتصال هاتفي
                </span>
                <a
                  href={telHref(channels.phone)}
                  dir="ltr"
                  className="block text-start font-bold tabular-nums text-foreground transition-colors hover:text-brand"
                >
                  {channels.phone}
                </a>
              </span>
            </li>
          ) : null}

          {channels.email ? (
            <li className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                <Mail className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  البريد الإلكتروني
                </span>
                <a
                  href={`mailto:${channels.email}`}
                  dir="ltr"
                  className="block break-all text-start font-bold text-foreground transition-colors hover:text-brand"
                >
                  {channels.email}
                </a>
              </span>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-border bg-muted/20 p-4 text-xs leading-6 text-muted-foreground">
          لم نتمكن من تحميل بيانات التواصل المباشر حالياً. يمكنك إرسال رسالتك
          عبر النموذج وسنعود إليك في أقرب وقت.
        </p>
      )}
    </div>
  );
}

async function ContactContents() {
  const result = await getCatalog();
  const settings = result.ok ? result.data.settings : null;
  const channels = resolveChannels(settings);
  const shamCashAvailable = isShamCashConfigured(settings);

  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-12 lg:items-start">
      <aside
        aria-labelledby="contact-channels-title"
        className="space-y-4 lg:col-span-5"
      >
        <ContactChannelsCard channels={channels} />

        <div className="rounded-3xl border border-border bg-muted/40 p-5 sm:p-6">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Clock className="size-4 text-brand" aria-hidden="true" />
            أوقات الرد المتوقعة
          </h3>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            نرد عادةً خلال 24 ساعة كحد أقصى في أيام العمل. قد يتأخر الرد قليلاً
            في العطل الرسمية، ونشكرك على صبرك.
          </p>
        </div>

        <div className="rounded-3xl border border-border bg-brand-soft p-5 sm:p-6">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Send className="size-4 text-brand" aria-hidden="true" />
            قبل أن تراسلنا
          </h3>
          <ul className="mt-2 list-disc space-y-1.5 ps-4 text-xs leading-6 text-muted-foreground">
            <li>
              إن كان استفسارك عن طلب قائم، اذكر رقم الطلب أو رقم الهاتف المستخدم
              عند الطلب.
            </li>
            <li>
              للاستفسار عن تصميم خاص، وضّح نوع القطعة واللون والمقاس المطلوب.
            </li>
            <li>
              {shamCashAvailable
                ? "لا ترسل بيانات بطاقات مصرفية؛ الدفع يتم نقداً عند الاستلام أو عبر تحويل شام كاش (عربون مقدّم والباقي عند الاستلام)."
                : "لا ترسل بيانات بطاقات مصرفية؛ الدفع يتم نقداً عند الاستلام."}
            </li>
          </ul>
        </div>
      </aside>

      <div className="lg:col-span-7">
        <ContactForm />
      </div>
    </div>
  );
}

function ContactSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-10 grid gap-6 lg:grid-cols-12"
    >
      <span className="sr-only">جارٍ تحميل صفحة التواصل…</span>
      <div className="space-y-4 lg:col-span-5" aria-hidden="true">
        <div className="h-72 animate-pulse rounded-3xl border border-border bg-muted/60" />
        <div className="h-28 animate-pulse rounded-3xl border border-border bg-muted/60" />
      </div>
      <div
        aria-hidden="true"
        className="h-[34rem] animate-pulse rounded-3xl border border-border bg-muted/60 lg:col-span-7"
      />
    </div>
  );
}

export default function ContactPage() {
  return (
    <Container className="py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-sm font-bold text-brand">خدمة العملاء</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          تواصل معنا
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          لديك سؤال عن منتج، أو استفسار عن طلب قائم، أو ترغب بتصميم خاص؟ أرسل
          لنا رسالة عبر النموذج أو تواصل معنا مباشرة عبر واتساب أو الهاتف —
          يسعدنا مساعدتك.
        </p>
      </header>

      <Suspense fallback={<ContactSkeleton />}>
        <ContactContents />
      </Suspense>
    </Container>
  );
}
