import { prisma, type TenantTx } from "@sovereign/db";

export type RunMessage = { runId: string; tenantId: string };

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
  const rows = await prisma.outbox.findMany({
    where: {
      createdAt: { lte: new Date(now.getTime() - options.minAgeMs) },
      ...(options.tenantIds ? { tenantId: { in: options.tenantIds } } : {})
    },
    orderBy: { createdAt: "asc" },
    take: 50
  });

  let sent = 0;
  for (const row of rows) {
    try {
      await options.send({ runId: row.runId, tenantId: row.tenantId });
    } catch (cause) {
      console.error("[outbox] send failed", row.runId, cause);
      continue;
    }
    await prisma.outbox.deleteMany({ where: { id: row.id } });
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
