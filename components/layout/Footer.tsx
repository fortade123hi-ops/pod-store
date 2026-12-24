import Link from "next/link";
import { cacheLife } from "next/cache";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Container } from "@/components/ui/Container";
import {
  FOOTER_HELP_LINKS,
  NAV_LINKS,
  SITE_DESCRIPTION,
  SITE_NAME,
  getContactInfo,
  whatsappUrl,
} from "@/lib/constants";

/**
 * Cache Components forbids reading the clock during prerender, so the year
 * is cached and refreshed daily instead of calling `new Date()` in render.
 */
async function getCurrentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function Footer() {
  const contact = getContactInfo();
  const year = await getCurrentYear();

  return (
    <footer className="mt-auto border-t border-border bg-background">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-xl"
            aria-label={`${SITE_NAME} — الصفحة الرئيسية`}
          >
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-xl bg-foreground text-lg font-extrabold leading-none text-background"
            >
              س
            </span>
            <span className="text-xl font-extrabold tracking-tight">
              {SITE_NAME}
            </span>
          </Link>
          <p className="max-w-xs text-sm leading-7 text-muted-foreground">
            {SITE_DESCRIPTION}
          </p>
        </div>

        <nav aria-label="روابط الموقع" className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">تسوّق</h2>
          <ul className="space-y-2 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="روابط المساعدة" className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">المساعدة</h2>
          <ul className="space-y-2 text-sm">
            {FOOTER_HELP_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">تواصل معنا</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {contact.whatsapp && (
              <li>
                <a
                  href={whatsappUrl(contact.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  واتساب
                </a>
              </li>
            )}
            {contact.phone && (
              <li>
                <a
                  href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                  dir="ltr"
                  className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {contact.phone}
                </a>
              </li>
            )}
            {contact.email && (
              <li>
                <a
                  href={`mailto:${contact.email}`}
                  dir="ltr"
                  className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
                >
                  <Mail className="size-4" aria-hidden="true" />
                  {contact.email}
                </a>
              </li>
            )}
            <li>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
              >
                صفحة التواصل
              </Link>
            </li>
          </ul>
        </div>
      </Container>

      <div className="border-t border-border">
        <Container className="flex flex-col items-center justify-between gap-2 py-5 text-xs text-muted-foreground sm:flex-row">
          <p>
            © {year} {SITE_NAME}. جميع الحقوق محفوظة.
          </p>
          <p>الأسعار بالدولار الأمريكي، مع عرض تقريبي بالليرة السورية.</p>
        </Container>
      </div>
    </footer>
  );
}
