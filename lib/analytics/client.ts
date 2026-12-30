"use client";

import {
  ANALYTICS_ENDPOINT,
  ANALYTICS_ID_PATTERN,
  EMPTY_ATTRIBUTION,
  sanitizeAnalyticsText,
  type AnalyticsAttribution,
  type ClientAnalyticsEvent,
  type ClientAnalyticsEventName,
  type ClientAnalyticsProps,
} from "@/lib/analytics/shared";

/**
 * Cookieless, privacy-friendly first-party tracker.
 *
 * - No cookies, no fingerprinting, no cross-site identifiers, no PII.
 * - A random visitor id lives in localStorage and a random session id lives in
 *   sessionStorage; Do Not Track (`navigator.doNotTrack === "1"`) disables the
 *   tracker completely.
 * - Event delivery is fire-and-forget (`keepalive` fetch) and never throws or
 *   blocks the UI, cart or checkout flow.
 */

const VISITOR_KEY = "stylek:analytics:visitor:v1";
const SESSION_KEY = "stylek:analytics:session:v1";
const ATTRIBUTION_KEY = "stylek:analytics:attribution:v1";

type AnalyticsContext = {
  visitorId: string;
  sessionId: string;
  attribution: AnalyticsAttribution;
};

/** `undefined` = not resolved yet; `null` = disabled (e.g. Do Not Track). */
let cachedContext: AnalyticsContext | null | undefined;

function isDoNotTrackEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const nav = window.navigator as Navigator & {
    doNotTrack?: string | null;
    msDoNotTrack?: string | null;
  };
  const win = window as Window & { doNotTrack?: string | null };
  return (
    nav.doNotTrack === "1" ||
    win.doNotTrack === "1" ||
    nav.msDoNotTrack === "1"
  );
}

function randomHex32(): string {
  const bytes = new Uint8Array(16);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function readStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Private mode, disabled storage or quota: keep the in-memory id instead.
  }
}

function readOrCreateId(storage: Storage, key: string): string {
  const existing = readStorage(storage, key);
  if (existing && ANALYTICS_ID_PATTERN.test(existing)) return existing;
  const created = randomHex32();
  writeStorage(storage, key, created);
  return created;
}

function sanitizeAttribution(value: unknown): AnalyticsAttribution {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...EMPTY_ATTRIBUTION };
  }
  const record = value as Record<string, unknown>;
  return {
    referrerHost:
      typeof record.referrerHost === "string"
        ? sanitizeAnalyticsText(record.referrerHost, 120).toLowerCase()
        : "",
    utmSource:
      typeof record.utmSource === "string"
        ? sanitizeAnalyticsText(record.utmSource, 80)
        : "",
    utmMedium:
      typeof record.utmMedium === "string"
        ? sanitizeAnalyticsText(record.utmMedium, 80)
        : "",
    utmCampaign:
      typeof record.utmCampaign === "string"
        ? sanitizeAnalyticsText(record.utmCampaign, 80)
        : "",
  };
}

function captureAttribution(): AnalyticsAttribution {
  const params = new URL(window.location.href).searchParams;
  let referrerHost = "";
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      if (
        referrer.hostname &&
        referrer.hostname !== window.location.hostname
      ) {
        referrerHost = sanitizeAnalyticsText(referrer.hostname, 120).toLowerCase();
      }
    }
  } catch {
    // Malformed referrer: treat as direct traffic.
  }
  return {
    referrerHost,
    utmSource: sanitizeAnalyticsText(params.get("utm_source"), 80),
    utmMedium: sanitizeAnalyticsText(params.get("utm_medium"), 80),
    utmCampaign: sanitizeAnalyticsText(params.get("utm_campaign"), 80),
  };
}

function resolveContext(): AnalyticsContext | null {
  if (typeof window === "undefined") return null;
  if (isDoNotTrackEnabled()) return null;

  try {
    const visitorId = readOrCreateId(window.localStorage, VISITOR_KEY);
    const sessionId = readOrCreateId(window.sessionStorage, SESSION_KEY);

    let attribution: AnalyticsAttribution;
    const storedAttribution = readStorage(
      window.sessionStorage,
      ATTRIBUTION_KEY,
    );
    if (storedAttribution) {
      try {
        attribution = sanitizeAttribution(JSON.parse(storedAttribution));
      } catch {
        attribution = captureAttribution();
        writeStorage(
          window.sessionStorage,
          ATTRIBUTION_KEY,
          JSON.stringify(attribution),
        );
      }
    } else {
      // First-touch attribution per browser tab session.
      attribution = captureAttribution();
      writeStorage(
        window.sessionStorage,
        ATTRIBUTION_KEY,
        JSON.stringify(attribution),
      );
    }

    return { visitorId, sessionId, attribution };
  } catch {
    return null;
  }
}

function getContext(): AnalyticsContext | null {
  if (cachedContext !== undefined) return cachedContext;
  cachedContext = resolveContext();
  return cachedContext;
}

/** Anonymous ids attached to the checkout server action for `order_placed`. */
export function getAnalyticsIds(): {
  visitorId: string;
  sessionId: string;
} | null {
  const context = getContext();
  if (!context) return null;
  return { visitorId: context.visitorId, sessionId: context.sessionId };
}

/** Normalise a path before sending: pathname only, never query or hash. */
function currentPath(): string {
  const path = window.location.pathname || "/";
  return path.startsWith("/") && !path.startsWith("//")
    ? path.slice(0, 300)
    : "/";
}

/**
 * Send one anonymous analytics event. Safely no-ops on the server, when Do Not
 * Track is enabled, or when the browser blocks storage/network access.
 */
export function trackEvent<K extends ClientAnalyticsEventName>(
  name: K,
  props: ClientAnalyticsProps[K],
): void {
  if (typeof window === "undefined") return;
  const context = getContext();
  if (!context) return;

  const base = {
    visitorId: context.visitorId,
    sessionId: context.sessionId,
    path: currentPath(),
    attribution: context.attribution,
  };

  let payload: ClientAnalyticsEvent;
  switch (name) {
    case "page_view":
      payload = { ...base, name: "page_view" };
      break;
    case "product_view": {
      const value = props as ClientAnalyticsProps["product_view"];
      payload = {
        ...base,
        name: "product_view",
        productId: value.productId,
        productSlug: value.productSlug,
      };
      break;
    }
    case "add_to_cart": {
      const value = props as ClientAnalyticsProps["add_to_cart"];
      payload = {
        ...base,
        name: "add_to_cart",
        productId: value.productId,
        productSlug: value.productSlug,
        valueCents: value.valueCents,
        quantity: value.quantity,
        kind: value.kind,
      };
      break;
    }
    case "begin_checkout": {
      const value = props as ClientAnalyticsProps["begin_checkout"];
      payload = {
        ...base,
        name: "begin_checkout",
        valueCents: value.valueCents,
        quantity: value.quantity,
      };
      break;
    }
    default:
      return;
  }

  try {
    void fetch(ANALYTICS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "omit",
      cache: "no-store",
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Network blocked: ignore silently, analytics must never affect shopping.
  }
}
