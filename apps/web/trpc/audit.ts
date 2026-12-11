import type { TenantTx } from "@sovereign/db";
import type { Session } from "./init";

// One list for the type, the filters and the dropdown, so they cannot drift apart.
// A union (not string) so a typo in an action name fails at compile time.
export const AUDIT_ACTIONS = [
  "workflow.created",
  "workflow.updated",
  "workflow.deleted",
  "run.requested",
  "approval.decided"
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_RESOURCE_TYPES = ["workflow", "run", "approval"] as const;
export type AuditResourceType = (typeof AUDIT_RESOURCE_TYPES)[number];

/**
 * Must be called with the SAME tx the mutation used (ctx.db), so the
 * mutation and its audit row commit or roll back together.
 * Keep metadata small and non-sensitive: never store payloads or secrets.
 */
export async function writeAudit(
  tx: TenantTx,
  session: Session,
  entry: {
    action: AuditAction;
    resourceType: AuditResourceType;
    resourceId: string;
    metadata?: Record<string, string | number | boolean>;
  }
) {
  await tx.auditLog.create({
    data: {
      tenantId: session.tenantId,
      actorUserId: session.userId,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      metadata: entry.metadata
    }
  });
}
