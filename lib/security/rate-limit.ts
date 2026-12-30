import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { normalizePhone } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

/**
 * DB-backed fixed-window rate limiting (migration 0010).
 *
 * Identifiers (IP, phone, email, order number) are HMAC-SHA256 hashed with a
 * server-only pepper before they leave the process, so the `rate_limits`
 * table never stores raw personal data. Every check is best-effort: if the
 * limiter is unavailable or misconfigured we fail open and let the request
 * proceed, logging only the bucket name (never the identifier or pepper).
 */

export type RateLimitOutcome = {
  allowed: boolean;
  retryAfterSeconds: number;
};

type Scope = "ip" | "phone" | "email" | "order" | "user";

type Rule = {
  bucket: string;
  limit: number;
  windowSeconds: number;
};

export const RATE_LIMIT_RULES = {
  checkoutIp: { bucket: "checkout_ip", limit: 10, windowSeconds: 10 * 60 },
  checkoutPhone: { bucket: "checkout_phone", limit: 5, windowSeconds: 30 * 60 },
  contactIp: { bucket: "contact_ip", limit: 5, windowSeconds: 10 * 60 },
  contactEmail: { bucket: "contact_email", limit: 3, windowSeconds: 30 * 60 },
  reviewIp: { bucket: "review_ip", limit: 5, windowSeconds: 10 * 60 },
  trackIp: { bucket: "track_ip", limit: 10, windowSeconds: 10 * 60 },
  trackOrder: { bucket: "track_order", limit: 10, windowSeconds: 15 * 60 },
  adminLoginIp: { bucket: "admin_login_ip", limit: 10, windowSeconds: 15 * 60 },
  adminLoginEmail: {
    bucket: "admin_login_email",
    limit: 8,
    windowSeconds: 15 * 60,
  },
  adminMfaIp: { bucket: "admin_mfa_ip", limit: 12, windowSeconds: 15 * 60 },
  adminMfaUser: {
    bucket: "admin_mfa_user",
    limit: 10,
    windowSeconds: 15 * 60,
  },
  clientErrorIp: {
    bucket: "client_error_ip",
    limit: 8,
    windowSeconds: 10 * 60,
  },
  mcpAuthFailureIp: {
    bucket: "mcp_auth_fail_ip",
    limit: 20,
    windowSeconds: 10 * 60,
  },
  reportAuthFailureIp: {
    bucket: "report_auth_fail_ip",
    limit: 20,
    windowSeconds: 10 * 60,
  },
  analyticsIp: {
    bucket: "analytics_ip",
    limit: 240,
    windowSeconds: 60,
  },
} as const satisfies Record<string, Rule>;

/** User-facing Arabic messages for rate-limited server actions. */
export const RATE_LIMIT_MESSAGES = {
  checkout:
    "لقد أجريت عدداً كبيراً من محاولات إتمام الطلب خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
  contact:
    "لقد أرسلت عدداً كبيراً من الرسائل خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
  review:
    "لقد أرسلت عدداً كبيراً من التقييمات خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
  track:
    "لقد أجريت عدداً كبيراً من محاولات تتبع الطلب خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
  adminLogin:
    "لقد أجريت عدداً كبيراً من محاولات تسجيل الدخول خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
  adminMfa:
    "لقد أجريت عدداً كبيراً من محاولات التحقق بخطوتين خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
} as const;

const ALLOWED: RateLimitOutcome = { allowed: true, retryAfterSeconds: 0 };

function getPepper(): string | null {
  const salt = process.env.RATE_LIMIT_SALT?.trim();
  if (salt) return salt;
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return fallback ? fallback : null;
}

function hashIdentifier(scope: Scope, value: string): string | null {
  const pepper = getPepper();
  if (!pepper) return null;
  const digest = createHmac("sha256", pepper)
    .update(`${scope}\u0000${value}`, "utf8")
    .digest("hex");
  return `${scope}:${digest}`;
}

/**
 * Best-effort client IP from proxy headers.
 *
 * Production traffic reaches Render through Cloudflare, which sets the
 * single-value `CF-Connecting-IP` header to the client address. Render's own
 * proxy appends Cloudflare edge addresses to `X-Forwarded-For`, so the
 * right-most XFF entry is shared by many visitors; use XFF (right-most
 * entry) and `X-Real-IP` only as fallbacks when the Cloudflare header is
 * absent.
 */
export function getClientIpFromHeaders(headerList: Headers): string {
  const cfConnectingIp = headerList.get("cf-connecting-ip")?.trim();
  if (cfConnectingIp) return cfConnectingIp.slice(0, 64);

  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last.slice(0, 64);
  }

  const realIp = headerList.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  return "unknown";
}

async function consume(
  rule: Rule,
  scope: Scope,
  value: string,
): Promise<RateLimitOutcome> {
  const identifier = hashIdentifier(scope, value);
  if (!identifier) return ALLOWED;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_bucket: rule.bucket,
      p_identifier: identifier,
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });

    if (error) {
      console.error(
        `[rate-limit] rpc failed for bucket ${rule.bucket}: ${error.code ?? "unknown"}`,
      );
      return ALLOWED;
    }

    const payload = (data ?? null) as Json;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return ALLOWED;
    }
    if (payload.allowed !== false) return ALLOWED;

    const rawRetry = payload.retry_after_seconds;
    const retryAfterSeconds =
      typeof rawRetry === "number" && Number.isFinite(rawRetry)
        ? Math.max(1, Math.ceil(rawRetry))
        : 1;

    return { allowed: false, retryAfterSeconds };
  } catch (error) {
    console.error(
      `[rate-limit] unavailable for bucket ${rule.bucket}: ${
        error instanceof Error ? error.name : "unknown"
      }`,
    );
    return ALLOWED;
  }
}

async function enforce(
  checks: ReadonlyArray<{ rule: Rule; scope: Scope; value: string }>,
): Promise<RateLimitOutcome> {
  for (const check of checks) {
    const outcome = await consume(check.rule, check.scope, check.value);
    if (!outcome.allowed) return outcome;
  }
  return ALLOWED;
}

async function serverActionIp(): Promise<string> {
  try {
    return getClientIpFromHeaders(await headers());
  } catch {
    return "unknown";
  }
}

/* ------------------------------------------------------------------ */
/* Action-specific checks                                              */
/* ------------------------------------------------------------------ */

export async function checkCheckoutRateLimit(input: {
  phone: string;
}): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  const phone = normalizePhone(input.phone) || input.phone.trim();
  return enforce([
    { rule: RATE_LIMIT_RULES.checkoutIp, scope: "ip", value: ip },
    { rule: RATE_LIMIT_RULES.checkoutPhone, scope: "phone", value: phone },
  ]);
}

export async function checkContactRateLimit(input: {
  email: string | null;
}): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  const checks: Array<{ rule: Rule; scope: Scope; value: string }> = [
    { rule: RATE_LIMIT_RULES.contactIp, scope: "ip", value: ip },
  ];
  if (input.email) {
    checks.push({
      rule: RATE_LIMIT_RULES.contactEmail,
      scope: "email",
      value: input.email.trim().toLowerCase(),
    });
  }
  return enforce(checks);
}

export async function checkReviewRateLimit(): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  return enforce([{ rule: RATE_LIMIT_RULES.reviewIp, scope: "ip", value: ip }]);
}

export async function checkTrackRateLimit(input: {
  orderNumber: string;
}): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  return enforce([
    { rule: RATE_LIMIT_RULES.trackIp, scope: "ip", value: ip },
    {
      rule: RATE_LIMIT_RULES.trackOrder,
      scope: "order",
      value: input.orderNumber.trim().toUpperCase(),
    },
  ]);
}

export async function checkAdminLoginRateLimit(input: {
  email: string;
}): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  return enforce([
    { rule: RATE_LIMIT_RULES.adminLoginIp, scope: "ip", value: ip },
    {
      rule: RATE_LIMIT_RULES.adminLoginEmail,
      scope: "email",
      value: input.email.trim().toLowerCase(),
    },
  ]);
}

/** Limit admin TOTP attempts by client IP and by the signed-in account id. */
export async function checkAdminMfaRateLimit(input: {
  userId: string;
}): Promise<RateLimitOutcome> {
  const ip = await serverActionIp();
  return enforce([
    { rule: RATE_LIMIT_RULES.adminMfaIp, scope: "ip", value: ip },
    {
      rule: RATE_LIMIT_RULES.adminMfaUser,
      scope: "user",
      value: input.userId.trim().toLowerCase(),
    },
  ]);
}

/** Best-effort limit on anonymous browser error reports per client IP. */
export async function checkClientErrorRateLimit(
  headerList: Headers,
): Promise<RateLimitOutcome> {
  return enforce([
    {
      rule: RATE_LIMIT_RULES.clientErrorIp,
      scope: "ip",
      value: getClientIpFromHeaders(headerList),
    },
  ]);
}

export async function checkMcpAuthFailureRateLimit(
  headerList: Headers,
): Promise<RateLimitOutcome> {
  return enforce([
    {
      rule: RATE_LIMIT_RULES.mcpAuthFailureIp,
      scope: "ip",
      value: getClientIpFromHeaders(headerList),
    },
  ]);
}

export async function checkReportAuthFailureRateLimit(
  headerList: Headers,
): Promise<RateLimitOutcome> {
  return enforce([
    {
      rule: RATE_LIMIT_RULES.reportAuthFailureIp,
      scope: "ip",
      value: getClientIpFromHeaders(headerList),
    },
  ]);
}

/**
 * Best-effort limit on anonymous analytics ingestion per client IP. Fails open
 * like every other check so analytics can never take the storefront down.
 */
export async function checkAnalyticsRateLimit(
  headerList: Headers,
): Promise<RateLimitOutcome> {
  return enforce([
    {
      rule: RATE_LIMIT_RULES.analyticsIp,
      scope: "ip",
      value: getClientIpFromHeaders(headerList),
    },
  ]);
}
