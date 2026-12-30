import "server-only";

import { z } from "zod";
import {
  ANALYTICS_ID_PATTERN,
  ANALYTICS_SLUG_PATTERN,
  ANALYTICS_UUID_PATTERN,
} from "@/lib/analytics/shared";

const text80 = z
  .string()
  .max(80)
  .regex(/^[\p{L}\p{N}._~ -]*$/u);

const attributionSchema = z
  .object({
    referrerHost: z
      .string()
      .max(120)
      .regex(/^[a-z0-9.:[\]_-]*$/i),
    utmSource: text80,
    utmMedium: text80,
    utmCampaign: text80,
  })
  .strict();

const baseFields = {
  visitorId: z.string().regex(ANALYTICS_ID_PATTERN),
  sessionId: z.string().regex(ANALYTICS_ID_PATTERN),
  path: z
    .string()
    .min(1)
    .max(300)
    .regex(/^\/(?!\/)[^\s?#]*$/),
  attribution: attributionSchema,
};

const productFields = {
  productId: z.string().regex(ANALYTICS_UUID_PATTERN),
  productSlug: z
    .string()
    .max(120)
    .regex(ANALYTICS_SLUG_PATTERN),
};

const valueFields = {
  valueCents: z.number().int().min(0).max(10_000_000),
  quantity: z.number().int().min(1).max(1000),
};

/**
 * Events accepted from browsers. `order_placed` is intentionally absent so a
 * forged request cannot inflate the order-conversion funnel; that event is
 * written only by the server after `place_order` succeeds.
 */
export const clientAnalyticsEventSchema = z.discriminatedUnion("name", [
  z
    .object({
      name: z.literal("page_view"),
      ...baseFields,
    })
    .strict(),
  z
    .object({
      name: z.literal("product_view"),
      ...baseFields,
      ...productFields,
    })
    .strict(),
  z
    .object({
      name: z.literal("add_to_cart"),
      ...baseFields,
      ...productFields,
      ...valueFields,
      kind: z.enum(["ready_made", "custom"]),
    })
    .strict(),
  z
    .object({
      name: z.literal("begin_checkout"),
      ...baseFields,
      ...valueFields,
    })
    .strict(),
]);

export type ClientAnalyticsEventParsed = z.infer<
  typeof clientAnalyticsEventSchema
>;
