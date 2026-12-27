import { prisma, type TenantTx } from "@sovereign/db";
import { APPROVAL_DECIDED_EVENT } from "./approval";

export type RunMessage = { runId: string; tenantId: string; approvalId?: string };

/** Written in the same transaction as the decision. */
export async function enqueueApproval(
  tx: TenantTx,
  row: { approvalId: string; runId: string; tenantId: string }
): Promise<void> {
  await tx.approvalOutbox.create({ data: row });
}

export async function removeApprovalFromOutbox(approvalId: string): Promise<void> {
  // A leftover row only causes a second wake-up.
  await prisma.approvalOutbox
    .deleteMany({ where: { approvalId } })
    .catch((cause) => console.error("[outbox] cleanup failed", approvalId, cause));
}

export function outboxEvent({ runId, tenantId, approvalId }: RunMessage) {
  return approvalId
    ? { name: APPROVAL_DECIDED_EVENT, data: { approvalId, runId, tenantId } }
    : { name: "workflow/run.requested", data: { runId, tenantId } };
}

/** Written in the same transaction as the run, so both exist or neither does. */
export async function enqueueRun(tx: TenantTx, runId: string, tenantId: string): Promise<void> {
  await tx.outbox.create({ data: { runId, tenantId } });
}

/**
 * Sends rows old enough to have been missed. A row is removed only after its
 * send succeeds, so a message can be sent twice; claimRun makes that harmless.
 */
export async function flushOutbox(options: {
  send: (message: RunMessage) => Promise<unknown>;
  minAgeMs: number;
  now?: Date;
  tenantIds?: string[];
}): Promise<number> {
  const now = options.now ?? new Date();
  const query = {
    where: {
      createdAt: { lte: new Date(now.getTime() - options.minAgeMs) },
      ...(options.tenantIds ? { tenantId: { in: options.tenantIds } } : {})
    },
    orderBy: { createdAt: "asc" as const },
    take: 50
  };
  const runs = await prisma.outbox.findMany(query);
  const approvals = await prisma.approvalOutbox.findMany(query);
  const pending = [
    ...runs.map(({ id, runId, tenantId }) => ({
      message: { runId, tenantId } as RunMessage,
      remove: () => prisma.outbox.deleteMany({ where: { id } })
    })),
    ...approvals.map(({ id, runId, tenantId, approvalId }) => ({
      message: { runId, tenantId, approvalId } as RunMessage,
      remove: () => prisma.approvalOutbox.deleteMany({ where: { id } })
    }))
  ];

  let sent = 0;
  for (const { message, remove } of pending) {
    try {
      await options.send(message);
    } catch (cause) {
      console.error("[outbox] send failed", message.runId, cause);
      continue;
    }
    await remove();
    sent++;
  }
  return sent;
}

export async function removeFromOutbox(runId: string): Promise<void> {
  // A leftover row only causes a second send, which claimRun refuses.
  await prisma.outbox
    .deleteMany({ where: { runId } })
    .catch((cause) => console.error("[outbox] cleanup failed", runId, cause));
}
