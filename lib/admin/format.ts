/**
 * Parsing/formatting helpers shared by admin forms and server actions.
 * Money is always stored as integer USD cents; admin inputs are decimals.
 */

/** Convert Arabic-Indic / Persian digits to Latin digits. */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Parse a USD decimal string ("15", "15.5", "15.50") into integer cents.
 * Returns null when the input is not a valid non-negative amount with at most
 * two decimal places.
 */
export function parseUsdToCents(raw: string): number | null {
  const latin = toLatinDigits(raw)
    .trim()
    .replace(/\u066b/g, ".")
    .replace(/,/g, "");
  if (!latin) return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(latin)) return null;
  const [whole, fraction = ""] = latin.split(".");
  const cents = Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  return cents;
}

/** "15.00" for 1500 cents; empty string for null/undefined. */
export function centsToUsdInput(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return "";
  return (cents / 100).toFixed(2);
}

/** Parse a non-negative integer string within [min, max]; null when invalid. */
export function parseInteger(
  raw: string,
  options: { min?: number; max?: number } = {},
): number | null {
  const latin = toLatinDigits(raw).trim();
  if (!/^\d{1,9}$/.test(latin)) return null;
  const value = Number(latin);
  const min = options.min ?? 0;
  const max = options.max ?? 1_000_000_000;
  if (!Number.isSafeInteger(value) || value < min || value > max) return null;
  return value;
}

/** Parse a positive decimal number (e.g. SYP exchange rate); null if invalid. */
export function parseDecimalNumber(
  raw: string,
  options: { min?: number; max?: number } = {},
): number | null {
  const latin = toLatinDigits(raw)
    .trim()
    .replace(/\u066b/g, ".")
    .replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(latin)) return null;
  const value = Number(latin);
  const min = options.min ?? 0;
  const max = options.max ?? 1_000_000_000;
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return value;
}
