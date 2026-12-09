export type RateRule = { limit: number; windowMs: number };

export type RateDecision = { allowed: boolean; retryAfterMs: number };

/**
 * Counts calls per key. Async because the production version (a shared
 * store) needs the network; the in-memory one below is for tests and for a
 * single process only.
 */
export interface RateLimiter {
  check(key: string, rule: RateRule): Promise<RateDecision>;
}

type Entry = { count: number; windowStart: number };

export function createMemoryRateLimiter(options: { now?: () => number } = {}): RateLimiter {
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry>();

  return {
    async check(key, rule) {
      if (!Number.isInteger(rule.limit) || rule.limit < 1 || rule.windowMs < 1) {
        throw new Error("A rate rule needs a limit of at least 1 and a positive window");
      }
      const at = now();
      let entry = entries.get(key);
      if (!entry || at - entry.windowStart >= rule.windowMs) {
        entry = { count: 0, windowStart: at };
        entries.set(key, entry);
      }
      if (entry.count >= rule.limit) {
        return { allowed: false, retryAfterMs: entry.windowStart + rule.windowMs - at };
      }
      entry.count += 1;
      return { allowed: true, retryAfterMs: 0 };
    }
  };
}
