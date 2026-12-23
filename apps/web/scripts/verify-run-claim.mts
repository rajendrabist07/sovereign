import { randomUUID } from "node:crypto";
import { prisma, withTenant } from "@sovereign/db";
import { claimRun } from "../lib/runs/claim";
import { createCaller } from "../trpc/routers/_app";

const tenantA = `verify-${randomUUID()}`;
const tenantB = `verify-${randomUUID()}`;

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const claim = (tenantId: string, runId: string, claimId: string) =>
  withTenant(tenantId, (tx) => claimRun(tx, runId, claimId));

try {
  for (const id of [tenantA, tenantB]) {
    await withTenant(id, (tx) =>
      tx.tenant.create({ data: { id, name: `Verify ${id}`, slug: id } })
    );
  }
  const admin = createCaller({ session: { userId: "verify-user", tenantId: tenantA, role: "ADMIN" } });
  const flow = await admin.workflow.create({
    name: "claim-flow",
    definition: { steps: [{ type: "WAIT", name: "pause", seconds: 1 }] }
  });
  const newRun = () =>
    withTenant(tenantA, (tx) =>
      tx.workflowRun.create({ data: { workflowId: flow.id, tenantId: tenantA } })
    );

  const first = await newRun();
  check("first claim wins", (await claim(tenantA, first.id, "exec-1")) === true);
  check("a different execution is refused", (await claim(tenantA, first.id, "exec-2")) === false);
  check("the same execution can claim again", (await claim(tenantA, first.id, "exec-1")) === true);

  const second = await newRun();
  check("another tenant cannot claim the run", (await claim(tenantB, second.id, "exec-b")) === false);
  check("the owner can still claim it afterwards", (await claim(tenantA, second.id, "exec-1")) === true);

  const third = await newRun();
  const both = await Promise.all([
    claim(tenantA, third.id, "exec-x"),
    claim(tenantA, third.id, "exec-y")
  ]);
  check("of two claims at once exactly one wins", both.filter(Boolean).length === 1);

  const done = await withTenant(tenantA, (tx) =>
    tx.workflowRun.create({ data: { workflowId: flow.id, tenantId: tenantA, status: "COMPLETED" } })
  );
  check("a finished run cannot be claimed", (await claim(tenantA, done.id, "exec-1")) === false);
} finally {
  for (const id of [tenantA, tenantB]) {
    await withTenant(id, (tx) => tx.tenant.deleteMany({ where: { id } }));
  }
  await prisma.$disconnect();
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
