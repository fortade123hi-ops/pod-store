import "server-only";

import {
  escapeTelegramHtml,
  isTelegramConfigured,
  sendTelegramMessage,
} from "./client";

/**
 * Instant Telegram notifications for every change made to the store
 * (products, colours, variants, images, orders, settings, admin sign-ins…).
 *
 * Every call is best-effort: it never throws and uses a short timeout, so a
 * Telegram outage can never break an admin action, MCP tool or checkout.
 */

const ACTIVITY_TIMEOUT_MS = 6_000;
const DAMASCUS_TIME_ZONE = "Asia/Damascus";

export type StoreActivitySource = "admin" | "mcp" | "system";

const SOURCE_LABELS: Record<StoreActivitySource, string> = {
  admin: "👤 المدير",
  mcp: "🤖 المساعد (MCP)",
  system: "⚙️ النظام",
};

export type StoreActivityDetail = { label: string; value: string };

export type StoreActivityInput = {
  /** Emoji shown before the title. */
  icon: string;
  /** Short Arabic title, e.g. "تمت إضافة منتج جديد". */
  title: string;
  /** Who made the change (defaults to the admin dashboard). */
  source?: StoreActivitySource;
  /** Label/value pairs shown as bullet lines. */
  details?: StoreActivityDetail[];
  /** Extra plain-text lines (escaped before sending). */
  lines?: string[];
};

/** Format integer cents as a USD string, e.g. 2200 → "$22.00". */
export function formatUsdCents(cents: number): string {
  return `$${(Math.round(cents) / 100).toFixed(2)}`;
}

/** Like formatUsdCents, but null/undefined renders as "بدون". */
export function formatUsdCentsOrNone(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "بدون" : formatUsdCents(cents);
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

export async function notifyStoreChange(
  input: StoreActivityInput,
): Promise<void> {
  if (!isTelegramConfigured()) return;
  try {
    const lines: string[] = [];
    lines.push("🔔 <b>تغيير جديد في المتجر</b>");
    lines.push(`${input.icon} <b>${escapeTelegramHtml(input.title)}</b>`);
    lines.push(`👤 بواسطة: ${SOURCE_LABELS[input.source ?? "admin"]}`);
    for (const detail of input.details ?? []) {
      if (!detail.value) continue;
      lines.push(
        `• ${escapeTelegramHtml(detail.label)}: ${escapeTelegramHtml(detail.value)}`,
      );
    }
    const extras = (input.lines ?? []).filter((line) => line.length > 0);
    if (extras.length > 0) {
      lines.push("");
      for (const extra of extras) lines.push(escapeTelegramHtml(extra));
    }
    lines.push("", `🕒 ${formatDamascusNow()} (دمشق)`);

    const sent = await sendTelegramMessage({
      text: lines.join("\n"),
      timeoutMs: ACTIVITY_TIMEOUT_MS,
    });
    if (sent.ok) {
      console.log(
        `[telegram] change alert sent: ${input.title} (message ${sent.message_id})`,
      );
    } else {
      console.error(
        `[telegram] change alert failed (${input.title}): ${sent.error}`,
      );
    }
  } catch (error) {
    console.error(
      `[telegram] change alert failed (${input.title}):`,
      error instanceof Error ? error.message : String(error),
    );
  }
}
