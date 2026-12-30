"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics/client";

/**
 * Fires one anonymous `page_view` per storefront pathname change. Mounted only
 * in the storefront layout, so admin pages are never tracked.
 */
export function AnalyticsProvider() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;
    trackEvent("page_view", {});
  }, [pathname]);

  return null;
}
