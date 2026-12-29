import "server-only";

import { paginationMeta } from "@/lib/pagination";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";

/**
 * Privileged read-only access to the admin/MCP mutation audit trail.
 *
 * Uses the service-role client (bypasses RLS). Pages MUST verify the caller
 * with `requireAdminPage()` before calling into this module.
 */

export const AUDIT_PAGE_SIZE = 50;

const AUDIT_COLUMNS =
  "id, actor_type, actor_id, actor_email, actor_name, action, entity_type, entity_id, summary, created_at";

export type AdminAuditEntry = Tables<"admin_audit_log">;

export type AdminAuditListResult = {
  entries: AdminAuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  generatedAt: string;
};

function fail(message: string): never {
  console.error(`[admin/audit-queries] list audit log: ${message}`);
  throw new Error("تعذر تحميل سجل النشاط من قاعدة البيانات.");
}

/** List audit log entries, newest first, with pagination. */
export async function listAdminAuditEntries(
  requestedPage: number,
): Promise<AdminAuditListResult> {
  const supabase = createAdminClient();
  const page = Math.max(
    1,
    Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1,
  );

  const buildQuery = (targetPage: number) => {
    const from = (targetPage - 1) * AUDIT_PAGE_SIZE;
    return supabase
      .from("admin_audit_log")
      .select(AUDIT_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + AUDIT_PAGE_SIZE - 1);
  };

  const first = await buildQuery(page);
  if (first.error) fail(first.error.message);

  const total = first.count ?? 0;
  const meta = paginationMeta(page, AUDIT_PAGE_SIZE, total);
  let entries = (first.data ?? []) as AdminAuditEntry[];
  if (meta.page !== page && total > 0) {
    const retry = await buildQuery(meta.page);
    if (retry.error) fail(retry.error.message);
    entries = (retry.data ?? []) as AdminAuditEntry[];
  }

  return {
    entries,
    total,
    page: meta.page,
    pageSize: meta.pageSize,
    totalPages: meta.totalPages,
    generatedAt: new Date().toISOString(),
  };
}
