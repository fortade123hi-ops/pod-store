import { clientAnalyticsEventSchema } from "@/lib/analytics/schema";
import { recordClientAnalyticsEvent } from "@/lib/analytics/server";
import { checkAnalyticsRateLimit } from "@/lib/security/rate-limit";

/**
 * First-party analytics ingestion (`POST /api/analytics/events`).
 *
 * Accepts one small, strictly validated anonymous event from the browser
 * tracker. Never cached, never stores personal data; `order_placed` is not
 * accepted here (it is written only by the server after checkout succeeds).
 * Responses are intentionally tiny and cache-free so the tracker never blocks
 * or retries shopping flows.
 */

const MAX_BODY_CHARS = 4096;
const NO_STORE = { "Cache-Control": "no-store" };

function emptyResponse(status: number, extra?: HeadersInit): Response {
  return new Response(null, {
    status,
    headers: extra ? { ...NO_STORE, ...extra } : NO_STORE,
  });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return emptyResponse(415);
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_CHARS) {
      return emptyResponse(413);
    }

    const text = await request.text();
    if (text.length === 0 || text.length > MAX_BODY_CHARS) {
      return emptyResponse(413);
    }

    let raw: unknown;
    try {
      raw = JSON.parse(text) as unknown;
    } catch {
      return emptyResponse(400);
    }

    const parsed = clientAnalyticsEventSchema.safeParse(raw);
    if (!parsed.success) return emptyResponse(400);

    const limit = await checkAnalyticsRateLimit(request.headers);
    if (!limit.allowed) {
      return emptyResponse(429, {
        "Retry-After": String(limit.retryAfterSeconds),
      });
    }

    await recordClientAnalyticsEvent(
      parsed.data,
      request.headers.get("user-agent"),
    );
    return emptyResponse(204);
  } catch (error) {
    // Analytics must never surface errors to the storefront.
    console.error(
      `[analytics] ingest error: ${
        error instanceof Error ? error.name : "unknown"
      }`,
    );
    return emptyResponse(204);
  }
}
