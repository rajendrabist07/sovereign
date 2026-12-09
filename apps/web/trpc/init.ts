import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { withTenant } from "@sovereign/db";
import { roleAtLeast, type Role } from "@sovereign/shared";
import type { RateLimiter, RateRule } from "../lib/rate-limit";
import { maskInternalError } from "./mask";

export type Session = { userId: string; tenantId: string; role: Role };

export type Context = {
  session: Session | null;
  /** When set, every signed-in call is counted. Left out in tests that do not need it. */
  rateLimiter?: RateLimiter;
  /** Why session is null, so we can return the right error code. */
  reason?: "UNAUTHENTICATED" | "NO_ORGANIZATION";
};

type AfterCommit = (fn: () => Promise<void>) => void;

/** A guess, not a measurement: per organisation and user, per minute. */
const TRPC_RATE_RULE: RateRule = { limit: 120, windowMs: 60_000 };

/** A second, stricter counter for calls that cost real money. Also a guess. */
type ExtraLimit = { prefix: string; rule: RateRule; what: string };
const RUN_START_LIMIT: ExtraLimit = {
  prefix: "run-start",
  rule: { limit: 10, windowMs: 60_000 },
  what: "runs started"
};

function tooMany(what: string, retryAfterMs: number): TRPCError {
  const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return new TRPCError({
    code: "TOO_MANY_REQUESTS",
    message: `Too many ${what}. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`
  });
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error, path }) {
    const masked = maskInternalError({
      shape,
      production: process.env.NODE_ENV === "production"
    });
    // What the person sees is generic; the real error stays here, in the server
    // log, under the same reference they can quote.
    if (masked.ref) console.error(`tRPC internal error ${masked.ref} on ${path ?? "<no-path>"}:`, error);
    return masked.shape;
  }
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

/**
 * Gates 1 and 2, no database access:
 *   1. signed in + has an active organization
 *   2. role is high enough
 * Middlewares are inline on purpose: that lets TypeScript narrow
 * ctx.session to non-null for everything after gate 1.
 */
const authorized = (minRole: Role, extra?: ExtraLimit) =>
  t.procedure
    .use(({ ctx, next }) => {
      if (!ctx.session) {
        throw new TRPCError(
          ctx.reason === "NO_ORGANIZATION"
            ? {
                code: "PRECONDITION_FAILED",
                message: "Select or create an organization first"
              }
            : { code: "UNAUTHORIZED", message: "Sign in required" }
        );
      }
      return next({ ctx: { session: ctx.session } });
    })
    .use(async ({ ctx, next }) => {
      // After gate 1, so a signed-out caller never uses up anyone's counter.
      if (ctx.rateLimiter) {
        const decision = await ctx.rateLimiter.check(
          `trpc:${ctx.session.tenantId}:${ctx.session.userId}`,
          TRPC_RATE_RULE
        );
        if (!decision.allowed) {
          throw tooMany("requests", decision.retryAfterMs);
        }
      }
      return next();
    })
    .use(async ({ ctx, next }) => {
      if (!roleAtLeast(ctx.session.role, minRole)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `Requires ${minRole} role or higher`
        });
      }
      // After the role check, so a caller who may not do this never uses up the organisation's counter.
      if (extra && ctx.rateLimiter) {
        const decision = await ctx.rateLimiter.check(`${extra.prefix}:${ctx.session.tenantId}`, extra.rule);
        if (!decision.allowed) throw tooMany(extra.what, decision.retryAfterMs);
      }
      return next();
    });

/**
 * Gate 3 on top: the procedure runs inside withTenant(), so ctx.db is
 * RLS-scoped. Side effects that must only happen if the transaction
 * COMMITS (queueing a job, sending an email) go through ctx.afterCommit(),
 * which runs them after the commit and never if the procedure failed.
 */
export const procedureFor = (minRole: Role, extra?: ExtraLimit) =>
  authorized(minRole, extra).use(async ({ ctx, next }) => {
    const pending: Array<() => Promise<void>> = [];
    const afterCommit: AfterCommit = (fn) => {
      pending.push(fn);
    };

    const result = await withTenant(ctx.session.tenantId, async (tx) => {
      const inner = await next({ ctx: { db: tx, afterCommit } });
      // tRPC returns procedure errors as a value instead of throwing.
      // Re-throw so the transaction ROLLS BACK instead of committing
      // half-finished work.
      if (!inner.ok) throw inner.error;
      return inner;
    });

    // The transaction has committed: now it is safe to tell the outside world.
    for (const fn of pending) await fn();
    return result;
  });

/** Session facts only (no database): for cheap queries like "what is my role?". */
export const sessionProcedure = authorized("VIEWER");

export const viewerProcedure = procedureFor("VIEWER");
export const memberProcedure = procedureFor("MEMBER");
/** Starting a run spends AI tokens, so it also has its own, stricter limit. */
export const runStartProcedure = procedureFor("MEMBER", RUN_START_LIMIT);
export const adminProcedure = procedureFor("ADMIN");
