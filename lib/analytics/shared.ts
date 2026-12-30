/**
 * Shared analytics contracts used by the browser tracker, the server schema,
 * the API route and the admin analytics queries. Keep this file free of
 * server-only imports and of zod so the client bundle stays tiny.
 */

export const ANALYTICS_ENDPOINT = "/api/analytics/events";

/** Random 16-byte id rendered as 32 lowercase hex characters. */
export const ANALYTICS_ID_PATTERN = /^[0-9a-f]{32}$/;
export const ANALYTICS_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ANALYTICS_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const ANALYTICS_EVENT_NAMES = [
  "page_view",
  "product_view",
  "add_to_cart",
  "begin_checkout",
  "order_placed",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENT_NAMES)[number];

/** Events the browser is allowed to send. `order_placed` is server-only. */
export type ClientAnalyticsEventName = Exclude<
  AnalyticsEventName,
  "order_placed"
>;

export const ANALYTICS_FUNNEL_EVENTS = [
  "product_view",
  "add_to_cart",
  "begin_checkout",
  "order_placed",
] as const satisfies readonly AnalyticsEventName[];

export type AnalyticsFunnelEventName =
  (typeof ANALYTICS_FUNNEL_EVENTS)[number];

export type AnalyticsAttribution = {
  referrerHost: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
};

export const EMPTY_ATTRIBUTION: AnalyticsAttribution = {
  referrerHost: "",
  utmSource: "",
  utmMedium: "",
  utmCampaign: "",
};

export type AnalyticsDevice = "mobile" | "tablet" | "desktop";

export type AnalyticsCartKind = "ready_made" | "custom";

/** Payload accepted by `trackEvent()` for each client event. */
export type ClientAnalyticsProps = {
  page_view: Record<string, never>;
  product_view: {
    productId: string;
    productSlug: string;
  };
  add_to_cart: {
    productId: string;
    productSlug: string;
    valueCents: number;
    quantity: number;
    kind: AnalyticsCartKind;
  };
  begin_checkout: {
    valueCents: number;
    quantity: number;
  };
};

type ClientAnalyticsBase = {
  visitorId: string;
  sessionId: string;
  path: string;
  attribution: AnalyticsAttribution;
};

/** Exact JSON body the browser POSTs to `/api/analytics/events`. */
export type ClientAnalyticsEvent = ClientAnalyticsBase &
  (
    | { name: "page_view" }
    | ({ name: "product_view" } & ClientAnalyticsProps["product_view"])
    | ({ name: "add_to_cart" } & ClientAnalyticsProps["add_to_cart"])
    | ({ name: "begin_checkout" } & ClientAnalyticsProps["begin_checkout"])
  );

/**
 * Strip control characters and trim to a safe length. Used for attribution
 * values and UTM labels (never for PII — we never collect names, phones or
 * email addresses in analytics events).
 */
export function sanitizeAnalyticsText(
  value: string | null | undefined,
  maxLength: number,
): string {
  if (!value) return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** Reduce a User-Agent string to a coarse device class (never stored raw). */
export function detectDeviceClass(
  userAgent: string | null | undefined,
): AnalyticsDevice | null {
  if (!userAgent) return null;
  if (/ipad|tablet|playbook|silk|android(?!.*mobile)/i.test(userAgent)) {
    return "tablet";
  }
  if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(userAgent)) {
    return "mobile";
  }
  // Non-browser clients (curl, bots) are not meaningful "desktop" visitors.
  if (!/mozilla\/|opera|chrome|safari|firefox|edg\//i.test(userAgent)) {
    return null;
  }
  return "desktop";
}
