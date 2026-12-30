/** Static site identity and navigation. */

export const SITE_NAME = "ستايلك";
export const SITE_TAGLINE = "اطبع تصميمك. البسه بأسلوبك.";
export const SITE_DESCRIPTION =
  "ستايلك: متجر طباعة عند الطلب — تيشيرتات وهوديات جاهزة، أو صمّم قطعتك الخاصة من الصفر. الدفع عند الاستلام.";

/** Delivery is currently offered inside Aleppo city only. */
export const ALEPPO_ONLY_DELIVERY_MESSAGE =
  "التوصيل متاح حالياً داخل مدينة حلب فقط.";

export function isAleppoCity(city: string): boolean {
  const normalized = city.trim().toLowerCase();
  return (
    normalized.includes("حلب") ||
    normalized.includes("aleppo") ||
    normalized.includes("halab")
  );
}

/** Canonical site origin (no trailing slash) for metadata, JSON-LD and sitemap. */
export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

export type NavLink = {
  href: string;
  label: string;
};

export const NAV_LINKS: NavLink[] = [
  { href: "/", label: "الرئيسية" },
  { href: "/shop", label: "المتجر" },
  { href: "/studio", label: "استوديو التصميم" },
  { href: "/track", label: "تتبّع الطلب" },
];

export const FOOTER_HELP_LINKS: NavLink[] = [
  { href: "/contact", label: "تواصل معنا" },
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/terms", label: "الشروط والأحكام" },
];

export const WHATSAPP_DEFAULT_MESSAGE = "مرحباً! لدي استفسار حول منتجات ستايلك.";

export type ContactInfo = {
  /** International digits only (e.g. 9639xxxxxxxx) for wa.me links. */
  whatsapp: string | null;
  email: string | null;
  phone: string | null;
};

/**
 * Public contact details from env vars. Later these are read from
 * `store_settings` once the admin dashboard exists; env values remain a
 * fallback so the site works before the database is configured.
 */
export function getContactInfo(): ContactInfo {
  const whatsapp = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() || null;
  return { whatsapp: whatsapp || null, email, phone };
}

/** Build a click-to-chat WhatsApp URL with a prefilled message. */
export function whatsappUrl(number: string, message: string = WHATSAPP_DEFAULT_MESSAGE) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/**
 * Support WhatsApp number (international digits only): prefers the number
 * stored in `store_settings` and falls back to `NEXT_PUBLIC_WHATSAPP_NUMBER`.
 * Returns `null` when neither is configured.
 */
export function getSupportWhatsAppNumber(
  settings: { whatsappNumber: string | null } | null | undefined,
): string | null {
  const number =
    settings?.whatsappNumber?.replace(/\D/g, "") || getContactInfo().whatsapp;
  return number || null;
}

/**
 * Support WhatsApp link: prefers the number stored in `store_settings` and
 * falls back to the `NEXT_PUBLIC_WHATSAPP_NUMBER` env var. Returns `null` when
 * neither is configured.
 */
export function getSupportWhatsAppUrl(
  settings: { whatsappNumber: string | null } | null | undefined,
  message: string = WHATSAPP_DEFAULT_MESSAGE,
): string | null {
  const number = getSupportWhatsAppNumber(settings);
  return number ? whatsappUrl(number, message) : null;
}
