import type { TenantTx } from "@sovereign/db";

export async function claimRun(tx: TenantTx, runId: string, claimId: string): Promise<boolean> {
  const claimed = await tx.workflowRun.updateMany({
    where: { id: runId, OR: [{ claimedBy: null, status: "PENDING" }, { claimedBy: claimId }] },
    data: { claimedBy: claimId }
  });
  return claimed.count === 1;
}
