"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, ShoppingBag, User, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";
import { useCartCount } from "@/lib/cart/store";
import { NAV_LINKS, SITE_NAME } from "@/lib/constants";
import { useIsClient } from "@/lib/hooks/useIsClient";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isClient = useIsClient();
  const cartCount = useCartCount();
  // Render the badge only after hydration so the server HTML (empty cart)
  // always matches the first client render.
  const badgeCount = isClient ? cartCount : 0;
  const cartLabel =
    badgeCount > 0
      ? `سلة التسوق — ${badgeCount} ${badgeCount === 1 ? "قطعة" : "قطع"}`
      : "سلة التسوق";

  // Close the mobile menu with Escape.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const closeMenu = () => setOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <Container className="flex h-16 items-center justify-between gap-3">
        <Link
          href="/"
          onClick={closeMenu}
          className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl"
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

        <nav
          aria-label="التنقل الرئيسي"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/login"
            aria-label="حسابي"
            className="grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-muted"
          >
            <User className="size-5" aria-hidden="true" />
          </Link>
          <Link
            href="/cart"
            aria-label={cartLabel}
            className="relative grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-muted"
          >
            <ShoppingBag className="size-5" aria-hidden="true" />
            {badgeCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -end-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-extrabold leading-none text-brand-foreground tabular-nums"
              >
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            className="grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-muted md:hidden"
          >
            {open ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </Container>

      <div
        id="mobile-nav"
        hidden={!open}
        className="border-t border-border bg-background md:hidden"
      >
        <Container className="flex flex-col gap-3 py-3">
          <nav aria-label="التنقل للجوال" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-xl px-3 py-3 text-sm font-semibold transition-colors",
                    active
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Link
              href="/login"
              onClick={closeMenu}
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              <User className="size-4" aria-hidden="true" />
              حسابي
            </Link>
            <Link
              href="/cart"
              onClick={closeMenu}
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              السلة
              {badgeCount > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-extrabold leading-none text-brand-foreground tabular-nums">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
            </Link>
          </div>
        </Container>
      </div>
    </header>
  );
}
