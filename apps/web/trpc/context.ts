import { auth } from "@clerk/nextjs/server";
import { ensureUserAndTenant } from "@/lib/auth/ensure-tenant";
import { createRateLimiterFromEnv } from "@/lib/rate-limit-config";
import type { Context } from "./init";

// Built once per server instance, outside the handler, so its in-memory
// cache of blocked keys can live as long as the instance does.
// Undefined when the Upstash settings are missing: then nothing is limited.
const rateLimiter = createRateLimiterFromEnv();

export async function createTRPCContext(): Promise<Context> {
  const { userId } = await auth();
  if (!userId) return { session: null, reason: "UNAUTHENTICATED" };

  const result = await ensureUserAndTenant();
  if (result.needsOrganization) {
    return { session: null, reason: "NO_ORGANIZATION" };
  }
  return { session: result.session, rateLimiter };
}
