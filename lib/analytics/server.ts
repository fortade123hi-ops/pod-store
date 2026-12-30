import "server-only";

import { z } from "zod";
import type { ClientAnalyticsEventParsed } from "@/lib/analytics/schema";
import {
  ANALYTICS_ID_PATTERN,
  ANALYTICS_UUID_PATTERN,
  detectDeviceClass,
  sanitizeAnalyticsText,
} from "@/lib/analytics/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json, TablesInsert } from "@/types/database";

/**
 * Server-side writers for the cookieless analytics table (migration 0012).
 *
 * Every write is best-effort: failures are logged with the error code only
 * and never propagate to the caller, so analytics can never break browsing,
 * checkout or the admin dashboard. Only anonymous ids and coarse device class
 * are stored — never names, phones, emails, raw IPs or user agents.
 */

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Insert one validated browser event. Returns false when it could not be stored. */
export async function recordClientAnalyticsEvent(
  event: ClientAnalyticsEventParsed,
  userAgent: string | null,
): Promise<boolean> {
  try {
    const supabase = createAdminClient();
    const base: TablesInsert<"analytics_events"> = {
      event_name: event.name,
      visitor_id: event.visitorId,
      session_id: event.sessionId,
      path: event.path,
      referrer_host: emptyToNull(
        sanitizeAnalyticsText(event.attribution.referrerHost, 120).toLowerCase(),
      ),
      utm_source: emptyToNull(
        sanitizeAnalyticsText(event.attribution.utmSource, 80),
      ),
      utm_medium: emptyToNull(
        sanitizeAnalyticsText(event.attribution.utmMedium, 80),
      ),
      utm_campaign: emptyToNull(
        sanitizeAnalyticsText(event.attribution.utmCampaign, 80),
      ),
      device: detectDeviceClass(userAgent),
      properties: {},
    };

    let row: TablesInsert<"analytics_events">;
    switch (event.name) {
      case "page_view":
        row = base;
        break;
      case "product_view":
        row = {
          ...base,
          product_id: event.productId,
          product_slug: event.productSlug,
        };
        break;
      case "add_to_cart":
        row = {
          ...base,
          product_id: event.productId,
          product_slug: event.productSlug,
          value_cents: event.valueCents,
          quantity: event.quantity,
          properties: { kind: event.kind } satisfies Json,
        };
        break;
      case "begin_checkout":
        row = {
          ...base,
          value_cents: event.valueCents,
          quantity: event.quantity,
        };
        break;
      default:
        return false;
    }

    const { error } = await supabase.from("analytics_events").insert(row);
    if (error) {
      console.error(
        `[analytics] insert failed for ${event.name}: ${error.code ?? "unknown"}`,
      );
      return false;
    }
    return true;
  } catch (error) {
    console.error(
      `[analytics] insert failed for ${event.name}: ${
        error instanceof Error ? error.name : "unknown"
      }`,
    );
    return false;
  }
}

const orderPlacedSchema = z.object({
  orderId: z.string().regex(ANALYTICS_UUID_PATTERN),
  visitorId: z.string().regex(ANALYTICS_ID_PATTERN),
  sessionId: z.string().regex(ANALYTICS_ID_PATTERN),
  totalCents: z.number().int().min(0).max(10_000_000),
  quantity: z.number().int().min(1).max(1000),
});

export type OrderPlacedAnalyticsInput = z.infer<typeof orderPlacedSchema>;

/**
 * Record the server-authoritative `order_placed` funnel event after a
 * successful checkout. Idempotent per order via the unique `order_id` index
 * (ON CONFLICT DO NOTHING), so retries or double submissions cannot inflate
 * the funnel. Safe to call from a background `runAfterResponse` task.
 */
export async function recordOrderPlacedEvent(
  input: OrderPlacedAnalyticsInput,
): Promise<boolean> {
  const parsed = orderPlacedSchema.safeParse(input);
  if (!parsed.success) return false;
  const { orderId, visitorId, sessionId, totalCents, quantity } = parsed.data;

  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("analytics_events").upsert(
      {
        event_name: "order_placed",
        visitor_id: visitorId,
        session_id: sessionId,
        path: "/checkout",
        value_cents: totalCents,
        quantity,
        order_id: orderId,
        properties: {},
      },
      { onConflict: "order_id", ignoreDuplicates: true },
    );
    if (error) {
      console.error(
        `[analytics] order_placed insert failed: ${error.code ?? "unknown"}`,
      );
      return false;
    }
    return true;
  } catch (error) {
    console.error(
      `[analytics] order_placed insert failed: ${
        error instanceof Error ? error.name : "unknown"
      }`,
    );
    return false;
  }
}
