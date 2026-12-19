import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Shared-secret authentication for the MCP endpoint.
 *
 * The expected key lives in the server-only `MCP_API_KEY` environment
 * variable. Clients may send it as `Authorization: Bearer <key>`,
 * `x-api-key: <key>` or `?key=<key>` (the query parameter is a fallback for
 * clients that cannot set custom headers — prefer the header forms).
 */

export type McpAuthResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "missing_key" | "invalid_key" };

/** Read the configured key; null when the endpoint is not set up. */
export function getConfiguredMcpKey(): string | null {
  const key = process.env.MCP_API_KEY?.trim();
  return key ? key : null;
}

export function extractProvidedKey(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match?.[1]?.trim()) return match[1].trim();
  }

  const headerKey = request.headers.get("x-api-key");
  if (headerKey?.trim()) return headerKey.trim();

  try {
    const queryKey = new URL(request.url).searchParams.get("key");
    if (queryKey?.trim()) return queryKey.trim();
  } catch {
    // Ignore malformed URLs — the key simply won't be found.
  }

  return null;
}

/** Constant-time comparison via SHA-256 digests (handles unequal lengths). */
function keysMatch(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

export function authenticateMcpRequest(request: Request): McpAuthResult {
  const expected = getConfiguredMcpKey();
  if (!expected) return { ok: false, reason: "not_configured" };

  const provided = extractProvidedKey(request);
  if (!provided) return { ok: false, reason: "missing_key" };

  return keysMatch(provided, expected)
    ? { ok: true }
    : { ok: false, reason: "invalid_key" };
}
