import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: {
    default: "لوحة التحكم",
    template: "%s | لوحة تحكم ستايلك",
  },
  description: "لوحة تحكم متجر ستايلك — إدارة الطلبات والمنتجات والإعدادات.",
  robots: { index: false, follow: false },
};

/**
 * `/admin` root layout: only shared metadata. Authentication is enforced by
 * the nested `(dashboard)` layout + every protected page and Server Action,
 * leaving `/admin/login` reachable for unauthenticated admins.
 */
export default function AdminRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
