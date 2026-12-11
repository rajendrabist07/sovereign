import { z } from "@sovereign/shared";
import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES } from "../audit";
import { adminProcedure, router } from "../init";

export const auditRouter = router({
  /**
   * The organisation's audit log, newest first. Admins only. The database
   * (row-level security) already limits it to this organisation. The actor is
   * a raw user id: a person's email is only readable by that person.
   */
  list: adminProcedure
    .input(
      z
        .object({
          action: z.enum(AUDIT_ACTIONS).optional(),
          resourceType: z.enum(AUDIT_RESOURCE_TYPES).optional(),
          cursor: z.string().uuid().nullish(),
          limit: z.number().int().min(1).max(100).default(25)
        })
        .default({})
    )
    .query(async ({ ctx, input }) => {
      // Fetch one extra row to learn whether another page exists.
      const rows = await ctx.db.auditLog.findMany({
        where: {
          ...(input.action ? { action: input.action } : {}),
          ...(input.resourceType ? { resourceType: input.resourceType } : {})
        },
        // id breaks ties so paging stays stable for identical timestamps.
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: input.limit + 1,
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {})
      });
      const hasMore = rows.length > input.limit;
      const page = hasMore ? rows.slice(0, input.limit) : rows;
      return {
        items: page.map((row) => ({ ...row, isYou: row.actorUserId === ctx.session.userId })),
        nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null
      };
    })
});
