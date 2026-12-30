import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { reportErrorAlert } from "@/lib/observability/errors";
import { checkClientErrorRateLimit } from "@/lib/security/rate-limit";

const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(500),
  digest: z.string().trim().max(100).optional(),
  path: z.string().trim().max(200).optional(),
  boundary: z
    .enum(["storefront", "admin", "global", "route", "client"])
    .optional(),
});

const NO_CONTENT = new Response(null, { status: 204 });

/**
 * Best-effort browser error report endpoint. Accepts a tiny JSON body from the
 * React error boundaries, rate-limits per client IP, and forwards the error to
 * Telegram after the response is sent. Always answers `204` so it can never
 * break or leak information to the page.
 */
export async function POST(request: NextRequest): Promise<Response> {
  try {
    const limit = await checkClientErrorRateLimit(request.headers);
    if (!limit.allowed) return NO_CONTENT;

    const raw = await request.text();
    if (!raw || raw.length > 4000) return NO_CONTENT;

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return NO_CONTENT;
    }
    const parsed = clientErrorSchema.safeParse(json);
    if (!parsed.success) return NO_CONTENT;
    const data = parsed.data;

    after(() =>
      reportErrorAlert({
        source: "client",
        message: data.message,
        digest: data.digest,
        path: data.path,
        routePath: data.boundary
          ? `error-boundary:${data.boundary}`
          : "error-boundary",
        routeType: "browser",
      }),
    );
  } catch {
    // Best-effort only: swallow every failure and answer 204.
  }
  return NO_CONTENT;
}
