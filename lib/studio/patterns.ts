import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { StudioPattern } from "@/lib/studio/types";
import { createPublicClient } from "@/lib/supabase/public";

/** Cache tag for the public Studio patterns read; expire with `updateTag`. */
export const STUDIO_PATTERNS_CACHE_TAG = "studio-patterns";

/** Public Supabase Storage bucket holding admin-uploaded pattern images. */
export const STUDIO_PATTERNS_BUCKET = "studio-patterns";

/**
 * Turn a stored `studio-patterns` object path (`patterns/{uuid}.png`) into its
 * public URL. Absolute URLs are passed through unchanged; returns `null` when
 * there is no path or Supabase is not configured.
 */
export function studioPatternUrl(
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

  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${STUDIO_PATTERNS_BUCKET}/${encodedPath}`;
}

/**
 * Active ready-made patterns for the Design Studio, ordered by the admin's
 * sort order. Cached with `"use cache"` and tagged so admin actions can expire
 * it immediately. Failures degrade to an empty list so the Studio still works.
 */
export async function getActiveStudioPatterns(): Promise<StudioPattern[]> {
  "use cache";
  cacheTag(STUDIO_PATTERNS_CACHE_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("studio_patterns")
      .select("id, name, storage_path, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      console.error(
        "[studio-patterns] failed to load active patterns:",
        error.message,
      );
      return [];
    }

    return (data ?? []).flatMap((row) => {
      const url = studioPatternUrl(row.storage_path);
      return url ? [{ id: row.id, name: row.name, url }] : [];
    });
  } catch (error) {
    console.error("[studio-patterns] unexpected error loading patterns:", error);
    return [];
  }
}
