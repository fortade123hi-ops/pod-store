const PRODUCT_IMAGES_BUCKET = "product-images";

/**
 * Turn a stored `product-images` object path (`{uid}/{file}.jpg`) into its
 * public URL. Absolute URLs are passed through unchanged; returns `null` when
 * there is no path or Supabase is not configured.
 */
export function productImageUrl(
  storagePath: string | null | undefined,
): string | null {
  if (!storagePath) return null;
  const trimmed = storagePath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;

  const encodedPath = trimmed
    .replace(/^\/+/, "")
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${encodedPath}`;
}
