import { checkReportAuthFailureRateLimit } from "@/lib/security/rate-limit";
import { authenticateReportRequest } from "@/lib/telegram/auth";
import { sendStoreReportToTelegram } from "@/lib/telegram/report";

/**
 * Scheduled Telegram store report endpoint.
 *
 * Called by the GitHub Actions workflow (`.github/workflows/telegram-daily-report.yml`)
 * daily at 18:00 UTC (21:00 Damascus) and can also be triggered manually.
 *
 * Auth: `Authorization: Bearer <REPORT_CRON_KEY>` (or `x-api-key`).
 * Optional JSON body: `{ "language": "ar" | "en", "site_url": "https://..." }`.
 */

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(
  status: number,
  message: string,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(
    { error: message },
    { status, headers: { ...NO_STORE, ...extraHeaders } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const auth = authenticateReportRequest(request);
  if (!auth.ok) {
    if (auth.reason === "not_configured") {
      console.error("[reports] REPORT_CRON_KEY is not set; refusing request.");
      return jsonError(503, "Report endpoint is not configured.");
    }
    const limit = await checkReportAuthFailureRateLimit(request.headers);
    if (!limit.allowed) {
      return jsonError(
        429,
        "Too many failed authentication attempts. Please try again later.",
        {
          "Retry-After": String(limit.retryAfterSeconds),
          "WWW-Authenticate": 'Bearer realm="stylek-reports"',
        },
      );
    }
    return jsonError(401, "Unauthorized: missing or invalid report key.", {
      "WWW-Authenticate": 'Bearer realm="stylek-reports"',
    });
  }

  let language: "ar" | "en" = "ar";
  let siteUrl: string | undefined;
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const body = JSON.parse(raw) as {
        language?: unknown;
        site_url?: unknown;
      };
      if (body.language === "en") language = "en";
      else if (body.language === "ar") language = "ar";
      if (
        typeof body.site_url === "string" &&
        /^https?:\/\//i.test(body.site_url.trim())
      ) {
        siteUrl = body.site_url.trim();
      }
    }
  } catch {
    return jsonError(400, "Invalid JSON body.");
  }

  try {
    const result = await sendStoreReportToTelegram({ language, siteUrl });
    if (!result.sent.ok) {
      console.error("[reports] Telegram send failed:", result.sent.error);
      return jsonError(502, `Telegram send failed: ${result.sent.error}`);
    }
    console.log(
      `[reports] Telegram report sent (message ${result.sent.message_id}, language ${language})`,
    );
    return Response.json(
      {
        ok: true,
        sent: result.sent,
        language,
        generated_at: result.report.generated_at,
        health: result.report.health,
        orders: result.report.orders,
        products: result.report.products,
        messages: result.report.messages,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    console.error(
      "[reports] report failed:",
      error instanceof Error ? error.message : error,
    );
    return jsonError(500, "Report failed.");
  }
}

export function GET(): Response {
  return jsonError(
    405,
    "Method Not Allowed: trigger the report with POST.",
    { Allow: "POST" },
  );
}
