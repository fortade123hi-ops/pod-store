/** Small colour helpers used for swatches, garment previews and contrast. */

export type Rgb = { r: number; g: number; b: number };

const DARK_INK = "#0a0a0a";
const LIGHT_INK = "#ffffff";

/** Normalise "#abc" / "abc" / "#AABBCC" to "#AABBCC"; null if invalid. */
export function normalizeHex(hex: string): string | null {
  const match = /^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(hex.trim());
  if (!match) return null;
  let digits = match[1];
  if (digits.length === 3) {
    digits = digits
      .split("")
      .map((char) => char + char)
      .join("");
  }
  return `#${digits.toUpperCase()}`;
}

export function hexToRgb(hex: string): Rgb | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  const value = parseInt(normalized.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance (0 = black, 1 = white). Invalid hex falls back to 1. */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 1;
  return (
    0.2126 * toLinear(rgb.r) +
    0.7152 * toLinear(rgb.g) +
    0.0722 * toLinear(rgb.b)
  );
}

/** Pick readable foreground ink (dark or white) for content placed on `hex`. */
export function contrastColor(hex: string): string {
  return relativeLuminance(hex) > 0.45 ? DARK_INK : LIGHT_INK;
}
