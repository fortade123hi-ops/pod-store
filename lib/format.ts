/**
 * Formatting helpers.
 *
 * Money is stored everywhere as integer USD cents. SYP is a display-only
 * conversion using `store_settings.syp_exchange_rate` (SYP per 1 USD).
 */

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("en-US");

/** "$15.00" from 1500 cents. */
export function formatUSD(cents: number): string {
  return usdFormatter.format(cents / 100);
}

/** Approximate SYP amount (whole pounds) from USD cents + exchange rate. */
export function sypFromCents(cents: number, sypExchangeRate: number): number {
  if (!Number.isFinite(cents) || !Number.isFinite(sypExchangeRate)) return 0;
  return Math.round((cents / 100) * sypExchangeRate);
}

/** "150,000 ل.س" — approximate display price. */
export function formatSYP(cents: number, sypExchangeRate: number): string {
  return `${numberFormatter.format(sypFromCents(cents, sypExchangeRate))} ل.س`;
}

/**
 * Normalise a phone number for storage: keeps an optional leading "+" and
 * 7–15 digits. Arabic-Indic digits are converted to Latin digits, and common
 * separators (spaces, dashes, parentheses, dots) are stripped. "00" prefixes
 * become "+".
 */
export function normalizePhone(raw: string): string {
  const latin = raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

  const trimmed = latin.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  return digits;
}

const dateTimeFormatter = new Intl.DateTimeFormat("ar-SY-u-nu-latn", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Damascus",
});

const dateFormatter = new Intl.DateTimeFormat("ar-SY-u-nu-latn", {
  dateStyle: "medium",
  timeZone: "Asia/Damascus",
});

/** Arabic date in Damascus time with Latin digits. */
export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return dateFormatter.format(date);
}

/** Arabic date + time in Damascus time with Latin digits. */
export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return dateTimeFormatter.format(date);
}
