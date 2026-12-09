import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { RateDecision, RateLimiter, RateRule } from "./rate-limit";

type StoreReply = { success: boolean; reset: number; reason?: string };

/** The part of the Upstash limiter this adapter uses. */
export type StoreLimiter = { limit(key: string): Promise<StoreReply> };

const STORE_TIMEOUT_MS = 1000;

function defaultMakeLimiter(rule: RateRule): StoreLimiter {
  return new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.fixedWindow(rule.limit, `${rule.windowMs} ms` as const),
    // A different rule never shares counters with another one.
    prefix: `sovereign:${rule.limit}:${rule.windowMs}`,
    // After this the library lets the call pass (reason "timeout").
    timeout: STORE_TIMEOUT_MS,
    analytics: false
  });
}

/**
 * A rate limiter whose counters live in a shared store, so every server
 * instance sees the same count. If the store fails, calls are allowed and the
 * failure is reported: a broken limiter must not take the app down.
 */
export function createUpstashRateLimiter(
  options: {
    makeLimiter?: (rule: RateRule) => StoreLimiter;
    now?: () => number;
    onError?: (error: unknown) => void;
  } = {}
): RateLimiter {
  const makeLimiter = options.makeLimiter ?? defaultMakeLimiter;
  const now = options.now ?? Date.now;
  const onError =
    options.onError ?? ((error: unknown) => console.error("[rate-limit] store failed, call allowed", error));
  const limiters = new Map<string, StoreLimiter>();

  return {
    async check(key, rule): Promise<RateDecision> {
      if (!Number.isInteger(rule.limit) || rule.limit < 1 || rule.windowMs < 1) {
        throw new Error("A rate rule needs a limit of at least 1 and a positive window");
      }
      const ruleKey = `${rule.limit}:${rule.windowMs}`;
      let store = limiters.get(ruleKey);
      if (!store) {
        store = makeLimiter(rule);
        limiters.set(ruleKey, store);
      }
      try {
        const reply = await store.limit(key);
        if (reply.reason === "timeout" || reply.success) return { allowed: true, retryAfterMs: 0 };
        return { allowed: false, retryAfterMs: Math.max(1, reply.reset - now()) };
      } catch (error) {
        onError(error);
        return { allowed: true, retryAfterMs: 0 };
      }
    }
  };
}
