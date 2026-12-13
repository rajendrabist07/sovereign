import type { AuditAction, AuditResourceType } from "@/trpc/audit";

// Record<...> so adding an action or a type without a label fails to compile.
const ACTION_LABELS: Record<AuditAction, string> = {
  "workflow.created": "Workflow created",
  "workflow.updated": "Workflow updated",
  "workflow.deleted": "Workflow deleted",
  "run.requested": "Run requested",
  "approval.decided": "Approval decided"
};

const RESOURCE_LABELS: Record<AuditResourceType, string> = {
  workflow: "Workflow",
  run: "Run",
  approval: "Approval"
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SUMMARY = 120;

/** An action this version does not know is shown as stored, never hidden. */
export function actionLabel(action: string): string {
  return Object.hasOwn(ACTION_LABELS, action) ? ACTION_LABELS[action as AuditAction] : action;
}

export function resourceLabel(type: string): string {
  return Object.hasOwn(RESOURCE_LABELS, type) ? RESOURCE_LABELS[type as AuditResourceType] : type;
}

/** Emails are not readable across users, so another person is shown by id. */
export function actorLabel(actorUserId: string, isYou: boolean): string {
  return isYou ? "You" : `User ${actorUserId.slice(0, 8)}`;
}

/** Only a run has a page. The id comes from the database but is checked anyway. */
export function resourceHref(type: string, id: string): string | null {
  return type === "run" && UUID.test(id) ? `/runs/${id}` : null;
}

/** Flat key: value pairs only. Nested values are left out, not dumped. */
export function metadataSummary(metadata: unknown): string {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) return "";
  const parts = Object.entries(metadata as Record<string, unknown>)
    .filter(([, value]) => ["string", "number", "boolean"].includes(typeof value))
    .map(([key, value]) => `${key}: ${String(value)}`);
  const text = parts.join(", ");
  return text.length > MAX_SUMMARY ? `${text.slice(0, MAX_SUMMARY - 1)}…` : text;
}
