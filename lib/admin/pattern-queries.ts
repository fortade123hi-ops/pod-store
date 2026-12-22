import "server-only";

import { studioPatternUrl } from "@/lib/studio/patterns";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";

export type AdminStudioPattern = Tables<"studio_patterns"> & {
  url: string | null;
};

/**
 * Privileged list of every Studio pattern (active or hidden) for the admin
 * dashboard. Callers MUST verify the admin with `requireAdminPage()` first.
 */
export async function listAdminStudioPatterns(): Promise<AdminStudioPattern[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("studio_patterns")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[admin/pattern-queries] list patterns:", error.message);
    throw new Error("تعذر تحميل النقشات من قاعدة البيانات.");
  }

  return (data ?? []).map((row) => ({
    ...row,
    url: studioPatternUrl(row.storage_path),
  }));
}
