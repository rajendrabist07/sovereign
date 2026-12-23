import { randomUUID } from "node:crypto";
import { prisma, withTenant } from "@sovereign/db";
import { enqueueRun, flushOutbox, type RunMessage } from "../lib/runs/outbox";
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
