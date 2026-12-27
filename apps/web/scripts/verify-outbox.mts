import { randomUUID } from "node:crypto";
import { prisma, withTenant } from "@sovereign/db";
import { APPROVAL_DECIDED_EVENT } from "../lib/runs/approval";
import { enqueueApproval, enqueueRun, flushOutbox, outboxEvent, type RunMessage } from "../lib/runs/outbox";
import { createCaller } from "../trpc/routers/_app";
import { inngest } from "../inngest/client";

const tenantId = `verify-${randomUUID()}`;
let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const sent: RunMessage[] = [];
const ok = async (m: RunMessage) => { sent.push(m); };
const broken = async () => { throw new Error("queue down"); };
const later = () => new Date(Date.now() + 120_000);
const rows = (runId: string) => prisma.outbox.count({ where: { runId } });
const sweep = (send: (m: RunMessage) => Promise<unknown>, now?: Date) =>
  flushOutbox({ send, now, minAgeMs: 60_000, tenantIds: [tenantId] });

try {
  await withTenant(tenantId, (tx) =>
    tx.tenant.create({ data: { id: tenantId, name: `Verify ${tenantId}`, slug: tenantId } })
  );
  const admin = createCaller({ session: { userId: "verify-user", tenantId, role: "ADMIN" } });
  const flow = await admin.workflow.create({
    name: "outbox-flow",
    definition: { steps: [{ type: "WAIT", name: "pause", seconds: 1 }] }
  });
  const newRun = () =>
    withTenant(tenantId, (tx) => tx.workflowRun.create({ data: { workflowId: flow.id, tenantId } }));

  const run = await newRun();
  await withTenant(tenantId, (tx) => enqueueRun(tx, run.id, tenantId));
  check("enqueue writes one row", (await rows(run.id)) === 1);

  const undone = await newRun();
  await withTenant(tenantId, async (tx) => {
    await enqueueRun(tx, undone.id, tenantId);
    throw new Error("rollback");
  }).catch(() => {});
  check("a rolled back transaction leaves no row", (await rows(undone.id)) === 0);

  await sweep(ok);
  check("a fresh row is left alone", sent.length === 0 && (await rows(run.id)) === 1);

  await sweep(broken, later());
  check("a failed send keeps the row", (await rows(run.id)) === 1);

  await sweep(ok, later());
  check("the next sweep sends it with its ids", sent.length === 1 && sent[0]?.runId === run.id && sent[0]?.tenantId === tenantId);
  check("a sent row is removed", (await rows(run.id)) === 0);

  await sweep(ok, later());
  check("nothing is sent twice", sent.length === 1);

  const waiting = await newRun();
  const approval = await withTenant(tenantId, async (tx) => {
    const step = await tx.runStep.create({
      data: { tenantId, runId: waiting.id, stepIndex: 0, type: "MANUAL_APPROVAL", status: "RUNNING" }
    });
    return tx.approval.create({ data: { tenantId, runId: waiting.id, stepId: step.id } });
  });
  inngest.send = (async () => { throw new Error("queue down"); }) as unknown as typeof inngest.send;
  await admin.approval.decide({ approvalId: approval.id, decision: "APPROVED" }).catch(() => {});
  const saved = await withTenant(tenantId, (tx) => tx.approval.findUnique({ where: { id: approval.id } }));
  check("a decision is saved even when the wake-up fails", saved?.decision === "APPROVED");
  sent.length = 0;
  await sweep(ok, later());
  const wake = sent[0] as (RunMessage & { approvalId?: string }) | undefined;
  check(
    "the next sweep sends the approval wake-up with its ids",
    sent.length === 1 && wake?.approvalId === approval.id && wake?.runId === waiting.id && wake?.tenantId === tenantId
  );

  const approvalRows = (approvalId: string) => prisma.approvalOutbox.count({ where: { approvalId } });
  check("a sent approval row is removed", (await approvalRows(approval.id)) === 0);
  const event = wake ? outboxEvent(wake) : undefined;
  check("an approval row becomes the approval event", event?.name === APPROVAL_DECIDED_EVENT && JSON.stringify(event.data) === JSON.stringify({ approvalId: approval.id, runId: waiting.id, tenantId }));
  check("a run row becomes the run event", outboxEvent({ runId: run.id, tenantId }).name === "workflow/run.requested");

  const other = await newRun();
  const second = await withTenant(tenantId, async (tx) => {
    const step = await tx.runStep.create({
      data: { tenantId, runId: other.id, stepIndex: 0, type: "MANUAL_APPROVAL", status: "RUNNING" }
    });
    return tx.approval.create({ data: { tenantId, runId: other.id, stepId: step.id } });
  });
  await withTenant(tenantId, async (tx) => {
    await enqueueApproval(tx, { approvalId: second.id, runId: other.id, tenantId });
    throw new Error("rollback");
  }).catch(() => {});
  check("a rolled back decision leaves no approval row", (await approvalRows(second.id)) === 0);

  let during = -1;
  inngest.send = (async () => { during = await approvalRows(second.id); }) as unknown as typeof inngest.send;
  await admin.approval.decide({ approvalId: second.id, decision: "APPROVED" });
  check("decide has the row in place when it sends", during === 1);
  check("decide removes the row after the send", (await approvalRows(second.id)) === 0);

  let seen = -1;
  let startedId = "";
  inngest.send = (async (event: { data: { runId: string } }) => {
    startedId = event.data.runId;
    seen = await rows(startedId);
  }) as unknown as typeof inngest.send;
  await admin.run.start({ workflowId: flow.id });
  check("run.start has the row in place when it sends", seen === 1);
  check("run.start removes the row after the send", (await rows(startedId)) === 0);

  inngest.send = (async (event: { data: { runId: string } }) => {
    startedId = event.data.runId;
    throw new Error("queue down");
  }) as unknown as typeof inngest.send;
  await admin.run.start({ workflowId: flow.id }).catch(() => {});
  check("a run that could not be sent leaves no row", (await rows(startedId)) === 0);
} finally {
  await withTenant(tenantId, (tx) => tx.tenant.deleteMany({ where: { id: tenantId } }));
  await prisma.$disconnect();
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
