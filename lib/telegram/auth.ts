import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Shared-secret auth for the scheduled report endpoint
 * (`/api/reports/telegram`). The key lives in the server-only
 * `REPORT_CRON_KEY` env var and is sent as `Authorization: Bearer <key>`
 * or `x-api-key: <key>` (e.g. from the GitHub Actions workflow).
 */

export type ReportAuthResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "missing_key" | "invalid_key" };

function keysMatch(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

export function authenticateReportRequest(
  request: Request,
): ReportAuthResult {
  const expected = process.env.REPORT_CRON_KEY?.trim();
  if (!expected) return { ok: false, reason: "not_configured" };

  let provided: string | null = null;
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match?.[1]?.trim()) provided = match[1].trim();
  }
  if (!provided) {
    const headerKey = request.headers.get("x-api-key");
    if (headerKey?.trim()) provided = headerKey.trim();
  }

  if (!provided) return { ok: false, reason: "missing_key" };
  return keysMatch(provided, expected)
    ? { ok: true }
    : { ok: false, reason: "invalid_key" };
}
