import "server-only";

import type { AdminUser } from "@/lib/admin/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAfterResponse } from "@/lib/utils/after";
import type { TablesInsert } from "@/types/database";

/**
 * Best-effort audit trail for dashboard and MCP mutations.
 *
 * Entries are written in the background after the response is sent, so a
 * logging failure can never block or break an admin action, order flow or MCP
 * tool call. Only `admin_audit_log` is written via the service-role client.
 */

export type AuditEvent = {
  /** Stable machine code, e.g. "order.update" or "product.delete". */
  action: string;
  /** Entity kind, e.g. "order", "product", "review". */
  entityType: string;
  /** Primary identifier of the affected row, when available. */
  entityId?: string | null;
  /** Short Arabic description of what changed (max 500 chars). */
  summary: string;
};

type AuditActor = { type: "admin"; admin: AdminUser } | { type: "mcp" };

function cleanText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function buildRow(
  actor: AuditActor,
  event: AuditEvent,
): TablesInsert<"admin_audit_log"> {
  const isAdmin = actor.type === "admin";
  const actorName = isAdmin
    ? cleanText(actor.admin.name || actor.admin.email || "مدير", 120)
    : "MCP";
  const actorEmail = isAdmin
    ? cleanText(actor.admin.email, 200) || null
    : null;
  const entityId = event.entityId?.trim();

  return {
    actor_type: actor.type,
    actor_id: isAdmin ? actor.admin.id : null,
    actor_email: actorEmail,
    actor_name: actorName || "مدير",
    action: cleanText(event.action, 64) || "unknown",
    entity_type: cleanText(event.entityType, 32) || "unknown",
    entity_id: entityId ? cleanText(entityId, 200) || null : null,
    summary: cleanText(event.summary, 500) || "—",
  };
}

function enqueueAudit(actor: AuditActor, event: AuditEvent): void {
  try {
    const row = buildRow(actor, event);
    runAfterResponse(async () => {
      try {
        const supabase = createAdminClient();
        const { error } = await supabase.from("admin_audit_log").insert(row);
        if (error) {
          console.error(
            "[admin/audit] insert failed:",
            error.code ?? "unknown",
          );
        }
      } catch (error) {
        console.error(
          "[admin/audit] insert threw:",
          error instanceof Error ? error.name : "unknown",
        );
      }
    });
  } catch (error) {
    console.error(
      "[admin/audit] enqueue failed:",
      error instanceof Error ? error.name : "unknown",
    );
  }
}

/** Record a dashboard mutation performed by the signed-in admin. */
export function recordAdminAudit(admin: AdminUser, event: AuditEvent): void {
  enqueueAudit({ type: "admin", admin }, event);
}

/** Record a mutation performed through the MCP API (shared API key actor). */
export function recordMcpAudit(event: AuditEvent): void {
  enqueueAudit({ type: "mcp" }, event);
}
