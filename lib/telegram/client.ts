import "server-only";

/**
 * Minimal Telegram Bot API client used by the MCP Telegram tools.
 *
 * Configured through the server-only `TELEGRAM_BOT_TOKEN` and
 * `TELEGRAM_CHAT_ID` environment variables. The token is never logged or
 * returned in errors.
 */

export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
const TELEGRAM_API_TIMEOUT_MS = 15_000;

export type TelegramConfig = { token: string; chatId: string };

/** Read the bot token + default chat id; null when Telegram is not set up. */
export function getTelegramConfig(): TelegramConfig | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return null;
  return { token, chatId };
}

export function isTelegramConfigured(): boolean {
  return getTelegramConfig() !== null;
}

/** Escape dynamic text for Telegram's HTML parse mode. */
export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function truncateTelegramMessage(text: string): string {
  if (text.length <= TELEGRAM_MAX_MESSAGE_LENGTH) return text;
  return `${text.slice(0, TELEGRAM_MAX_MESSAGE_LENGTH - 1)}…`;
}

export type TelegramSendResult =
  | { ok: true; chat_id: string; message_id: number }
  | { ok: false; error: string };

type TelegramApiResponse = {
  ok?: boolean;
  result?: {
    message_id?: number;
    chat?: { id?: number | string };
  };
  description?: string;
};

export type TelegramBotInfo =
  | { ok: true; id: number; username: string; first_name: string }
  | { ok: false; error: string };

/** Fetch the bot's own profile (getMe) to verify the configured token. */
export async function getTelegramBotInfo(): Promise<TelegramBotInfo> {
  const config = getTelegramConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server environment.",
    };
  }
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${config.token}/getMe`,
      {
        method: "GET",
        signal: AbortSignal.timeout(TELEGRAM_API_TIMEOUT_MS),
        cache: "no-store",
      },
    );
    const data = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          result?: { id?: number; username?: string; first_name?: string };
          description?: string;
        }
      | null;
    if (!response.ok || !data?.ok || typeof data.result?.id !== "number") {
      return {
        ok: false,
        error: `Telegram API error: ${data?.description ?? `HTTP ${response.status}`}`,
      };
    }
    return {
      ok: true,
      id: data.result.id,
      username: data.result.username ?? "",
      first_name: data.result.first_name ?? "",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `Telegram request failed: ${message}` };
  }
}

/**
 * Send a message to Telegram. Returns a typed result instead of throwing so
 * callers (MCP tools, future notification hooks) can surface a clean error.
 */
export async function sendTelegramMessage(input: {
  text: string;
  chatId?: string;
  parseMode?: "HTML" | "none";
  /** Request timeout in ms (default 15s; instant alerts use a shorter one). */
  timeoutMs?: number;
}): Promise<TelegramSendResult> {
  const config = getTelegramConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server environment.",
    };
  }

  const chatId = input.chatId?.trim() || config.chatId;
  const text = truncateTelegramMessage(input.text.trim());
  if (!text) {
    return { ok: false, error: "Message text is empty." };
  }

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    link_preview_options: { is_disabled: true },
  };
  if (input.parseMode !== "none") payload.parse_mode = "HTML";

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${config.token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(input.timeoutMs ?? TELEGRAM_API_TIMEOUT_MS),
        cache: "no-store",
      },
    );

    const data = (await response.json().catch(() => null)) as
      | TelegramApiResponse
      | null;

    if (
      !response.ok ||
      !data?.ok ||
      typeof data.result?.message_id !== "number"
    ) {
      const description = data?.description ?? `HTTP ${response.status}`;
      console.error("[telegram] sendMessage failed:", description);
      return { ok: false, error: `Telegram API error: ${description}` };
    }

    return {
      ok: true,
      chat_id: String(data.result.chat?.id ?? chatId),
      message_id: data.result.message_id,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[telegram] sendMessage request failed:", message);
    return { ok: false, error: `Telegram request failed: ${message}` };
  }
}
