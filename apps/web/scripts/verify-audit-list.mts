import { randomUUID } from "node:crypto";
import { prisma, withTenant } from "@sovereign/db";
import type { Role } from "@sovereign/shared";
import { createCaller } from "../trpc/routers/_app";
import { codeOf, createChecker } from "./lib";

// Database only: who may read the audit log, and what they see.

const { check, finish } = createChecker();
const tenantA = `verify-${randomUUID()}`;
const tenantB = `verify-${randomUUID()}`;
const ME = "verify-user";

const as = (tenantId: string, role: Role) =>
  createCaller({ session: { userId: ME, tenantId, role } });

try {
  await prisma.$connect();
  for (const id of [tenantA, tenantB]) {
    await withTenant(id, (tx) => tx.tenant.create({ data: { id, name: `Verify ${id}`, slug: id } }));
  }

  const base = Date.now() - 3_600_000;
  const seed = [
    { action: "workflow.created", resourceType: "workflow", actorUserId: "someone-else", metadata: { name: "a" } },
    { action: "workflow.updated", resourceType: "workflow", actorUserId: "someone-else" },
    { action: "run.requested", resourceType: "run", actorUserId: ME },
    { action: "approval.decided", resourceType: "approval", actorUserId: "someone-else" },
    { action: "run.requested", resourceType: "run", actorUserId: "someone-else" }
  ];
  const ids: string[] = [];
  for (const [i, row] of seed.entries()) {
    const created = await withTenant(tenantA, (tx) =>
      tx.auditLog.create({
        data: { tenantId: tenantA, resourceId: randomUUID(), createdAt: new Date(base + i * 1000), ...row }
      })
    );
    ids.push(created.id);
  }
  await withTenant(tenantB, (tx) =>
    tx.auditLog.create({
      data: {
        tenantId: tenantB,
        actorUserId: "b-actor",
        action: "workflow.created",
        resourceType: "workflow",
        resourceId: randomUUID()
      }
    })
  );
  const newestFirst = [...ids].reverse();

  const adminA = as(tenantA, "ADMIN");
  const all = await adminA.audit.list();
  check(
    "an admin sees every entry of the organisation, newest first",
    JSON.stringify(all.items.map((i) => i.id)) === JSON.stringify(newestFirst)
  );
  check("a short list has no next page", all.nextCursor === null);
  check("a viewer may not read the audit log", (await codeOf(as(tenantA, "VIEWER").audit.list())) === "FORBIDDEN");
  check("a member may not read the audit log", (await codeOf(as(tenantA, "MEMBER").audit.list())) === "FORBIDDEN");

  const byAction = await adminA.audit.list({ action: "run.requested" });
  check(
    "the action filter keeps only that action",
    JSON.stringify(byAction.items.map((i) => i.id)) === JSON.stringify([ids[4], ids[2]])
  );
  const byType = await adminA.audit.list({ resourceType: "workflow" });
  check(
    "the resource type filter keeps only that type",
    JSON.stringify(byType.items.map((i) => i.id)) === JSON.stringify([ids[1], ids[0]])
  );

  const first = await adminA.audit.list({ limit: 2 });
  check("a full page says there is more", first.items.length === 2 && first.nextCursor !== null);
  const collected: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10; page++) {
    const res: Awaited<ReturnType<typeof adminA.audit.list>> = await adminA.audit.list({ limit: 2, cursor });
    collected.push(...res.items.map((i) => i.id));
    cursor = res.nextCursor;
    if (!cursor) break;
  }
  check(
    "paging walks every entry once, in order",
    JSON.stringify(collected) === JSON.stringify(newestFirst)
  );

  check(
    "only the signed-in person's own entry is marked as theirs",
    all.items.filter((i) => i.isYou).length === 1 && all.items.find((i) => i.isYou)?.id === ids[2]
  );
  const sample = all.items[0] as Record<string, unknown>;
  check(
    "an entry carries the raw actor id and no email",
    sample.actorUserId === "someone-else" && !("email" in sample)
  );
  check(
    "metadata is passed through",
    JSON.stringify(all.items.find((i) => i.id === ids[0])?.metadata) === JSON.stringify({ name: "a" })
  );

  const seenByB = await as(tenantB, "ADMIN").audit.list();
  check(
    "another organisation sees only its own entry",
    seenByB.items.length === 1 && seenByB.items[0]?.actorUserId === "b-actor"
  );
  check(
    "another organisation cannot probe with a foreign entry id as a cursor",
    (await as(tenantB, "ADMIN").audit.list({ cursor: ids[0] })).items.length === 0
  );
  check(
    "an unknown action filter is a bad request",
    (await codeOf(adminA.audit.list({ action: "nope" as never }))) === "BAD_REQUEST"
  );
} finally {
  for (const id of [tenantA, tenantB]) {
    await withTenant(id, (tx) => tx.tenant.deleteMany({ where: { id } }));
  }
  await prisma.$disconnect();
}

finish();
