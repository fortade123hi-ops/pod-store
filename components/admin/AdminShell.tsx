"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  BarChart3,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Package,
  Palette,
  Settings,
  ShieldCheck,
  Star,
  Store,
  UserRound,
} from "lucide-react";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { buttonVariants } from "@/components/ui/button";
import { logoutAction } from "@/lib/admin/auth-actions";
import { SITE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type AdminShellUser = {
  name: string;
  email: string;
};

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** Only highlight on the exact path (overview). */
  exact?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "الطلبات", icon: ClipboardList },
  { href: "/admin/reports", label: "التقارير", icon: BarChart3 },
  { href: "/admin/analytics", label: "التحليلات", icon: Activity },
  { href: "/admin/audit", label: "سجل النشاط", icon: History },
  { href: "/admin/products", label: "المنتجات والمخزون", icon: Package },
  { href: "/admin/patterns", label: "نقشات الاستوديو", icon: Palette },
  { href: "/admin/reviews", label: "الآراء", icon: Star },
  { href: "/admin/settings", label: "إعدادات المتجر", icon: Settings },
  { href: "/admin/security", label: "الأمان", icon: ShieldCheck },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Admin dashboard chrome: top bar, sidebar/tabs navigation and logout. */
export function AdminShell({
  admin,
  children,
}: {
  admin: AdminShellUser;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";

  return (
    <div className="min-h-screen bg-muted/30">
      <a
        href="#admin-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-foreground focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-background"
      >
        تخطَّ إلى محتوى لوحة التحكم
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-2.5 rounded-xl"
            aria-label="لوحة تحكم ستايلك — نظرة عامة"
          >
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-xl bg-foreground text-lg font-extrabold leading-none text-background"
            >
              س
            </span>
            <span className="hidden text-lg font-extrabold tracking-tight sm:inline">
              لوحة التحكم
            </span>
            <span className="hidden text-xs font-semibold text-muted-foreground md:inline">
              {SITE_NAME}
            </span>
          </Link>

          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Store className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">عرض المتجر</span>
              <span className="sr-only sm:hidden">عرض المتجر</span>
            </Link>

            <div className="hidden min-w-0 items-center gap-2 rounded-full border border-border bg-muted/50 py-1 pe-3 ps-1 sm:flex">
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground"
              >
                <UserRound className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block max-w-32 truncate text-xs font-bold text-foreground">
                  {admin.name}
                </span>
                <span
                  dir="ltr"
                  className="block max-w-36 truncate text-start text-[11px] text-muted-foreground"
                >
                  {admin.email}
                </span>
              </span>
            </div>

            <form action={logoutAction}>
              <AdminSubmitButton
                variant="ghost"
                size="sm"
                pendingLabel="جارٍ الخروج…"
                aria-label="تسجيل الخروج"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">تسجيل الخروج</span>
              </AdminSubmitButton>
            </form>
          </div>
        </div>

        <nav
          aria-label="تنقل لوحة التحكم"
          className="border-t border-border lg:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-bold transition-colors",
                    active
                      ? "bg-brand text-brand-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      <div className="mx-auto flex w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav
            aria-label="تنقل لوحة التحكم"
            className="sticky top-24 space-y-1"
          >
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors",
                    active
                      ? "bg-brand text-brand-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-card hover:text-foreground",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}

            <div className="!mt-6 rounded-2xl border border-border bg-card p-4 text-xs leading-6 text-muted-foreground">
              <p className="font-bold text-foreground">صلاحيات المدير</p>
              <p className="mt-1">
                هذه اللوحة محمية بحساب المدير فقط. أي تغيير هنا يظهر في المتجر
                مباشرة بعد الحفظ.
              </p>
            </div>
          </nav>
        </aside>

        <div id="admin-content" className="min-w-0 flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}
