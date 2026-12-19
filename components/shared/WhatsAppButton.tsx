import { MessageCircle } from "lucide-react";
import { getContactInfo, whatsappUrl } from "@/lib/constants";

/**
 * Floating WhatsApp button. Hidden automatically until
 * NEXT_PUBLIC_WHATSAPP_NUMBER (or store_settings.whatsapp_number later) is set.
 */
export function WhatsAppButton() {
  const { whatsapp } = getContactInfo();
  if (!whatsapp) return null;

  return (
    <a
      href={whatsappUrl(whatsapp)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="تواصل معنا عبر واتساب"
      className="fixed bottom-5 end-5 z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_12px_30px_-8px_rgb(37_211_102/0.65)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
    >
      <MessageCircle className="size-7" aria-hidden="true" />
    </a>
  );
}
