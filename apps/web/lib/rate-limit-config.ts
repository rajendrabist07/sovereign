import type { RateLimiter } from "./rate-limit";
import { createUpstashRateLimiter } from "./rate-limit-upstash";

const URL_KEY = "UPSTASH_REDIS_REST_URL";
const TOKEN_KEY = "UPSTASH_REDIS_REST_TOKEN";

/**
 * The shared limiter, or undefined when its settings are missing. There is no
 * in-memory fallback on purpose: on a serverless host each instance would
 * count alone, which looks like protection and is not.
 */
export function createRateLimiterFromEnv(
  env: Record<string, string | undefined> = process.env
): RateLimiter | undefined {
  const url = env[URL_KEY]?.trim();
  const token = env[TOKEN_KEY]?.trim();
  if (!url || !token) return undefined;
  return createUpstashRateLimiter();
}
