import type { Metadata } from "next";
import { User } from "lucide-react";
import { ComingSoon } from "@/components/shared/ComingSoon";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  description: "سجّل الدخول إلى حسابك في ستايلك لمتابعة طلباتك وحفظ تصاميمك.",
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return (
    <ComingSoon
      icon={User}
      title="تسجيل الدخول"
      description="قريباً: أنشئ حسابك لمتابعة طلباتك وحفظ تصاميمك. يمكنك حالياً التصميم والطلب كزائر، وسنحفظ تصميمك تلقائياً أثناء جلستك."
    />
  );
}
