import type { RateLimiter } from "../lib/rate-limit";
import { createCaller } from "../trpc/routers/_app";

// No database, no network: the rate limit gate in front of every signed-in call.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

async function outcome(promise: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await promise;
    return { code: "OK", message: "" };
  } catch (error) {
    const e = error as { code?: string; message?: string };
    return { code: e.code ?? "ERR", message: e.message ?? "" };
  }
}

function stub(decision: { allowed: boolean; retryAfterMs: number }) {
  const keys: string[] = [];
  const limiter: RateLimiter = {
    async check(key) {
      keys.push(key);
      return decision;
    }
  };
  return { limiter, keys };
}

const session = (tenantId: string, userId = "verify-user") => ({ userId, tenantId, role: "VIEWER" as const });

{
  const { limiter } = stub({ allowed: true, retryAfterMs: 0 });
  const result = await outcome(createCaller({ session: session("t-ok"), rateLimiter: limiter }).me());
  check("a call under the limit goes through", result.code === "OK");
}
{
  const { limiter, keys } = stub({ allowed: true, retryAfterMs: 0 });
  await outcome(createCaller({ session: session("t-key", "u-key"), rateLimiter: limiter }).me());
  check(
    "the limiter is asked once, with a key that holds the organisation and the user",
    keys.length === 1 && keys[0]!.includes("t-key") && keys[0]!.includes("u-key")
  );
}
{
  const { limiter } = stub({ allowed: false, retryAfterMs: 4200 });
  const result = await outcome(createCaller({ session: session("t-over"), rateLimiter: limiter }).me());
  check("a call over the limit is refused with TOO_MANY_REQUESTS", result.code === "TOO_MANY_REQUESTS");
  check("the message gives the wait in whole seconds, rounded up", result.message.includes("5 seconds"));
}
{
  const { limiter, keys } = stub({ allowed: false, retryAfterMs: 1000 });
  const result = await outcome(
    createCaller({ session: null, reason: "UNAUTHENTICATED", rateLimiter: limiter }).me()
  );
  check(
    "a signed-out call is refused as signed-out and never reaches the limiter",
    result.code === "UNAUTHORIZED" && keys.length === 0
  );
}
{
  const result = await outcome(createCaller({ session: session("t-none") }).me());
  check("with no limiter configured, calls behave as before", result.code === "OK");
}
{
  const { limiter, keys } = stub({ allowed: true, retryAfterMs: 0 });
  await outcome(createCaller({ session: session("t-one"), rateLimiter: limiter }).me());
  await outcome(createCaller({ session: session("t-two"), rateLimiter: limiter }).me());
  check("two organisations never share a counter", keys.length === 2 && keys[0] !== keys[1]);
}

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all rate-limit gate checks passed");
