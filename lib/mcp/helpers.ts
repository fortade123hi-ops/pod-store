import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { PRODUCT_IMAGE_UPLOAD } from "@/lib/admin/validation";
import { CATALOG_CACHE_TAG } from "@/lib/catalog/queries";

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

/** Largest USD amount accepted by the admin forms ($9,999,999.99). */
export const MAX_USD_AMOUNT = 9_999_999.99;

/**
 * Convert a non-negative USD decimal amount into integer cents.
 * Returns null when the value is out of range or has more than 2 decimals.
 */
export function usdToCents(value: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > MAX_USD_AMOUNT) return null;
  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-6) return null;
  return cents;
}

/** Convert integer cents to a USD number (e.g. 1550 -> 15.5). */
export function centsToUsd(cents: number | null | undefined): number | null {
  if (cents === null || cents === undefined) return null;
  return Math.round(cents) / 100;
}

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function requireUuid(value: string, label: string): string {
  const trimmed = value.trim();
  if (!isUuid(trimmed)) {
    throw new Error(`Invalid ${label}: expected a UUID.`);
  }
  return trimmed;
}

/** Trim and turn empty strings into null. */
export function emptyToNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Mirror the admin product form's tag normalisation (dedupe, max 12). */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result.slice(0, 12);
}

/* ------------------------------------------------------------------ */
/* Image upload helpers                                                */
/* ------------------------------------------------------------------ */

export type ProductImageMime =
  (typeof PRODUCT_IMAGE_UPLOAD.acceptedTypes)[number];

const PRODUCT_IMAGE_EXTENSIONS: Record<ProductImageMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
};

export function productImageExtension(mime: ProductImageMime): string {
  return PRODUCT_IMAGE_EXTENSIONS[mime];
}

function asciiAt(buffer: Uint8Array, offset: number, text: string): boolean {
  if (buffer.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (buffer[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

/** Identify the real image type from its magic bytes (never trust the MIME alone). */
export function detectProductImageMime(
  buffer: Uint8Array,
): ProductImageMime | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (asciiAt(buffer, 0, "RIFF") && asciiAt(buffer, 8, "WEBP")) {
    return "image/webp";
  }
  // AVIF is an ISO-BMFF file: `....ftyp` followed by major brand (8), minor
  // version (12) and compatible brands (16+). Any `avif`/`avis` brand counts.
  if (asciiAt(buffer, 4, "ftyp")) {
    const boxSize =
      ((buffer[0] << 24) |
        (buffer[1] << 16) |
        (buffer[2] << 8) |
        buffer[3]) >>>
      0;
    const limit = Math.min(buffer.length, Math.max(16, Math.min(boxSize, 64)));
    for (let offset = 8; offset + 4 <= limit; offset += 4) {
      if (offset === 12) continue;
      if (
        asciiAt(buffer, offset, "avif") ||
        asciiAt(buffer, offset, "avis")
      ) {
        return "image/avif";
      }
    }
  }
  return null;
}

/**
 * Decode a base64 (or `data:<mime>;base64,...`) product image and verify its
 * declared MIME type against the file's magic bytes and the 4 MB limit.
 */
export function decodeBase64Image(
  rawInput: string,
  declaredMime?: string,
): { bytes: Buffer; mime: ProductImageMime } {
  let base64 = rawInput.trim();
  let embeddedMime: string | undefined;

  const dataUrlMatch = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i.exec(
    base64,
  );
  if (dataUrlMatch) {
    embeddedMime = dataUrlMatch[1].toLowerCase();
    base64 = dataUrlMatch[2];
  }

  const mime = (declaredMime ?? embeddedMime ?? "").trim().toLowerCase();
  if (
    !(PRODUCT_IMAGE_UPLOAD.acceptedTypes as readonly string[]).includes(mime)
  ) {
    throw new Error(
      "Unsupported image type. Allowed MIME types: image/png, image/jpeg, image/webp, image/avif.",
    );
  }

  base64 = base64.replace(/\s+/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("image_base64 is not valid base64 data.");
  }

  const maxBytes = PRODUCT_IMAGE_UPLOAD.maxBytes;
  if (Math.floor((base64.length * 3) / 4) > maxBytes + 3) {
    throw new Error("Image is too large. Maximum size is 4 MB.");
  }

  const bytes = Buffer.from(base64, "base64");
  if (bytes.byteLength === 0) {
    throw new Error("Image data is empty.");
  }
  if (bytes.byteLength > maxBytes) {
    throw new Error("Image is too large. Maximum size is 4 MB.");
  }

  const detected = detectProductImageMime(bytes);
  if (!detected || detected !== mime) {
    throw new Error(
      "Image content does not match its declared MIME type (or is not a valid PNG/JPEG/WebP/AVIF image).",
    );
  }

  return { bytes, mime: detected };
}

/* ------------------------------------------------------------------ */
/* Cache revalidation                                                  */
/* ------------------------------------------------------------------ */

function safeRevalidateTag(tag: string): void {
  try {
    // MCP runs in a Route Handler, where `updateTag` is unavailable. Pass
    // `{ expire: 0 }` so the next request waits for fresh data instead of
    // serving stale-while-revalidate content.
    revalidateTag(tag, { expire: 0 });
  } catch (error) {
    console.error(
      `[mcp] revalidateTag("${tag}") failed:`,
      error instanceof Error ? error.message : error,
    );
  }
}

function safeRevalidatePath(path: string, type?: "page" | "layout"): void {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch (error) {
    console.error(
      `[mcp] revalidatePath("${path}") failed:`,
      error instanceof Error ? error.message : error,
    );
  }
}

/** Mark the cached storefront catalog stale and refresh product pages. */
export function revalidateCatalog(productId?: string): void {
  safeRevalidateTag(CATALOG_CACHE_TAG);
  const paths = ["/", "/shop", "/admin", "/admin/products"];
  if (productId) paths.push(`/admin/products/${productId}`);
  for (const path of paths) safeRevalidatePath(path);
  safeRevalidatePath("/(storefront)/product/[slug]", "page");
}

/** Refresh admin pages that are not part of the cached storefront catalog. */
export function revalidateAdminPaths(paths: readonly string[]): void {
  for (const path of paths) safeRevalidatePath(path);
}
