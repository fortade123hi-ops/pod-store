import "server-only";

import {
  escapeTelegramHtml,
  isTelegramConfigured,
  sendTelegramMessage,
} from "@/lib/telegram/client";

/**
 * Best-effort error alerting to the store owner's Telegram chat.
 *
 * Server errors reach this module through `instrumentation.ts`
 * (`onRequestError`); browser errors from the React error boundaries reach it
 * through `POST /api/errors/client`. Every alert is sanitised (no query
 * strings, headers, cookies, emails, tokens or long identifiers), throttled
 * and deduplicated in memory, and never throws so a Telegram outage can never
 * affect a request or a page.
 */

export type ErrorAlertSource = "server" | "client";

export type ErrorAlertInput = {
  source: ErrorAlertSource;
  message: string;
  digest?: string;
  method?: string;
  path?: string;
  routePath?: string;
  routeType?: string;
  routerKind?: string;
};

const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const ALERT_WINDOW_MS = 10 * 60 * 1000;
const MAX_ALERTS_PER_WINDOW = 8;
const ALERT_TIMEOUT_MS = 6_000;
const DAMASCUS_TIME_ZONE = "Asia/Damascus";

type AlertThrottleState = {
  fingerprintSentAt: Map<string, number>;
  windowStartedAt: number;
  windowCount: number;
};

type GlobalWithThrottle = typeof globalThis & {
  __stylekErrorAlertThrottle?: AlertThrottleState;
};

function getThrottleState(): AlertThrottleState {
  const host = globalThis as GlobalWithThrottle;
  if (!host.__stylekErrorAlertThrottle) {
    host.__stylekErrorAlertThrottle = {
      fingerprintSentAt: new Map(),
      windowStartedAt: Date.now(),
      windowCount: 0,
    };
  }
  return host.__stylekErrorAlertThrottle;
}

function formatDamascusNow(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DAMASCUS_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .replace(",", "");
}

const SECRET_PATTERNS: RegExp[] = [
  // JWTs (header.payload.signature)
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  // Supabase / API style keys
  /\b(?:sb|sk|pk|rk)_[A-Za-z0-9_-]{8,}\b/gi,
  // "bearer …", "token=…", "password: …" style pairs
  /\b(?:bearer|token|secret|password|passwd|pwd|apikey|api_key|authorization)\s*[:=]?\s*[A-Za-z0-9._~+/=-]{4,}/gi,
  // Any long opaque identifier (UUIDs, hashes, random ids)
  /\b[A-Za-z0-9_-]{24,}\b/g,
];

function sanitizeText(value: string, maxLength: number): string {
  let text = value.replace(/[\u0000-\u001f\u007f]+/g, " ");
  text = text.replace(/https?:\/\/[^\s"'<>]+/gi, (raw) => {
    try {
      const url = new URL(raw);
      return `${url.origin}${url.pathname}`;
    } catch {
      return "[رابط]";
    }
  });
  text = text.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    "[بريد]",
  );
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, "[محجوب]");
  }
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > maxLength) {
    text = `${text.slice(0, maxLength - 1)}…`;
  }
  return text;
}

function sanitizePath(raw: string | undefined): string {
  if (!raw) return "—";
  const withoutQuery = raw.split(/[?#]/, 1)[0]?.trim() ?? "";
  if (!withoutQuery) return "—";
  const cleaned = sanitizeText(withoutQuery, 200);
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

/** Send one throttled Telegram alert for a sanitised error. Never throws. */
export async function reportErrorAlert(
  input: ErrorAlertInput,
): Promise<boolean> {
  try {
    if (!isTelegramConfigured()) return false;

    const message = sanitizeText(input.message || "خطأ غير معروف", 500);
    const digest = input.digest ? sanitizeText(input.digest, 120) : "";
    const method = (input.method ?? "")
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 10);
    const path = sanitizePath(input.path);
    const routePath = input.routePath
      ? sanitizeText(input.routePath, 200)
      : "";
    const routeType = input.routeType
      ? sanitizeText(input.routeType, 40)
      : "";
    const routerKind = input.routerKind
      ? sanitizeText(input.routerKind, 40)
      : "";
    const sourceLabel =
      input.source === "client"
        ? "متصفح الزائر (واجهة الخطأ)"
        : "الخادم (Next.js)";
    const fingerprint = [
      input.source,
      method,
      routePath || path,
      routeType,
      digest || message,
    ].join("|");

    const now = Date.now();
    const throttle = getThrottleState();
    if (now - throttle.windowStartedAt > ALERT_WINDOW_MS) {
      throttle.windowStartedAt = now;
      throttle.windowCount = 0;
    }
    const lastSent = throttle.fingerprintSentAt.get(fingerprint);
    if (lastSent !== undefined && now - lastSent < ALERT_COOLDOWN_MS) {
      return false;
    }
    if (throttle.windowCount >= MAX_ALERTS_PER_WINDOW) {
      return false;
    }
    if (throttle.fingerprintSentAt.size > 200) {
      for (const [key, sentAt] of throttle.fingerprintSentAt) {
        if (now - sentAt > ALERT_COOLDOWN_MS) {
          throttle.fingerprintSentAt.delete(key);
        }
      }
    }
    throttle.fingerprintSentAt.set(fingerprint, now);
    throttle.windowCount += 1;

    const lines: string[] = [];
    lines.push("🚨 <b>خطأ غير متوقع في متجر ستايلك</b>");
    lines.push(`• المصدر: ${escapeTelegramHtml(sourceLabel)}`);
    if (method) {
      lines.push(`• الطلب: <code>${escapeTelegramHtml(method)}</code>`);
    }
    if (path !== "—") {
      lines.push(`• المسار: <code>${escapeTelegramHtml(path)}</code>`);
    }
    if (routePath) {
      lines.push(`• القالب: <code>${escapeTelegramHtml(routePath)}</code>`);
    }
    const contextKind = [routerKind, routeType].filter(Boolean).join(" / ");
    if (contextKind) {
      lines.push(`• النوع: ${escapeTelegramHtml(contextKind)}`);
    }
    if (digest) {
      lines.push(`• الرمز: <code>${escapeTelegramHtml(digest)}</code>`);
    }
    lines.push(`• الرسالة: ${escapeTelegramHtml(message)}`);
    lines.push("", `🕒 ${formatDamascusNow()} (دمشق)`);
    lines.push("ملاحظة: التنبيهات المتكررة تُدمج تلقائياً لتقليل الإزعاج.");

    const result = await sendTelegramMessage({
      text: lines.join("\n"),
      timeoutMs: ALERT_TIMEOUT_MS,
    });
    if (!result.ok) {
      console.error("[observability] error alert failed:", result.error);
      return false;
    }
    return true;
  } catch (error) {
    console.error(
      "[observability] error alert threw:",
      error instanceof Error ? error.name : "unknown",
    );
    return false;
  }
}

type InspectedError = {
  name: string;
  message: string;
  digest: string;
};

function inspectError(error: unknown): InspectedError {
  let name = "";
  let message = "";
  let digest = "";
  if (typeof error === "string") {
    message = error;
  } else if (error instanceof Error) {
    name = error.name;
    message = error.message;
    if ("digest" in error) {
      const value = (error as Error & { digest?: unknown }).digest;
      if (typeof value === "string" || typeof value === "number") {
        digest = String(value);
      }
    }
  } else if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.message === "string") message = record.message;
    if (typeof record.name === "string") name = record.name;
    if (typeof record.digest === "string" || typeof record.digest === "number") {
      digest = String(record.digest);
    }
  }
  return { name, message, digest };
}

const CONTROL_FLOW_DIGESTS = new Set([
  "NEXT_NOT_FOUND",
  "DYNAMIC_SERVER_USAGE",
  "BAILOUT_TO_CLIENT_SIDE_RENDERING",
  "NEXT_PRERENDER_INTERRUPTED",
  "NEXT_STATIC_GEN_BAILOUT",
  "HANGING_PROMISE_REJECTION",
]);

const CONTROL_FLOW_DIGEST_PREFIXES = [
  "NEXT_REDIRECT",
  "NEXT_HTTP_ERROR_FALLBACK",
];

const CONTROL_FLOW_MESSAGE_MARKERS = [
  "NEXT_REDIRECT",
  "NEXT_NOT_FOUND",
  "NEXT_HTTP_ERROR_FALLBACK",
  "Dynamic server usage",
  "HANGING_PROMISE_REJECTION",
  "NEXT_PRERENDER_INTERRUPTED",
  "NEXT_STATIC_GEN_BAILOUT",
];

function isControlFlowError(info: InspectedError): boolean {
  if (info.name === "AbortError") return true;
  if (info.digest) {
    if (CONTROL_FLOW_DIGESTS.has(info.digest)) return true;
    if (
      CONTROL_FLOW_DIGEST_PREFIXES.some((prefix) =>
        info.digest.startsWith(prefix),
      )
    ) {
      return true;
    }
  }
  return CONTROL_FLOW_MESSAGE_MARKERS.some((marker) =>
    info.message.includes(marker),
  );
}

type RequestErrorRequest = {
  path?: string;
  method?: string;
};

type RequestErrorContext = {
  routerKind?: string;
  routePath?: string;
  routeType?: string;
};

/**
 * Next.js `onRequestError` handler: skip framework control-flow exceptions
 * (redirects, notFound, dynamic-usage bailouts…) and forward real server
 * errors to the throttled Telegram alert.
 */
export async function handleRequestError(
  error: unknown,
  request: RequestErrorRequest | undefined,
  context: RequestErrorContext | undefined,
): Promise<void> {
  try {
    const info = inspectError(error);
    if (isControlFlowError(info)) return;
    await reportErrorAlert({
      source: "server",
      message: info.message || "خطأ غير معروف في الخادم",
      digest: info.digest || undefined,
      method: request?.method,
      path: request?.path,
      routePath: context?.routePath,
      routeType: context?.routeType,
      routerKind: context?.routerKind,
    });
  } catch (reportError) {
    console.error(
      "[observability] request error handler failed:",
      reportError instanceof Error ? reportError.name : "unknown",
    );
  }
}
