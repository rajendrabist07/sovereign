import { createUpstashRateLimiter } from "../lib/rate-limit-upstash";

// No database, no network: how the Upstash adapter turns answers into decisions.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const RULE = { limit: 3, windowMs: 60_000 };
type Reply = { success: boolean; reset: number; reason?: string };

function setup(reply: Reply | Error, now = 1_000_000) {
  const made: unknown[] = [];
  const keys: string[] = [];
  const errors: unknown[] = [];
  const limiter = createUpstashRateLimiter({
    now: () => now,
    onError: (error: unknown) => errors.push(error),
    makeLimiter: (rule) => {
      made.push(rule);
      return {
        async limit(key: string) {
          keys.push(key);
          if (reply instanceof Error) throw reply;
          return reply;
        }
      };
    }
  });
  return { limiter, made, keys, errors };
}

{
  const { limiter } = setup({ success: true, reset: 1_050_000 });
  const d = await limiter.check("k", RULE);
  check("a pass from the store is allowed with no wait", d.allowed && d.retryAfterMs === 0);
}
{
  const { limiter } = setup({ success: false, reset: 1_004_200 });
  const d = await limiter.check("k", RULE);
  check("a refusal is not allowed", !d.allowed);
  check("the wait is the reset time minus now, in milliseconds", d.retryAfterMs === 4200);
}
{
  const { limiter } = setup({ success: false, reset: 999_000 });
  const d = await limiter.check("k", RULE);
  check("a reset time already past still asks for at least 1 ms", !d.allowed && d.retryAfterMs === 1);
}
{
  const { limiter, made } = setup({ success: true, reset: 0 });
  await limiter.check("a", RULE);
  await limiter.check("b", RULE);
  check("one store limiter is built per rule and reused", made.length === 1);
  await limiter.check("a", { limit: 5, windowMs: 60_000 });
  check("a different rule builds a different store limiter", made.length === 2);
}
{
  const boom = new Error("store down");
  const { limiter, errors } = setup(boom);
  const d = await limiter.check("k", RULE);
  check("when the store fails the call is allowed (fail open)", d.allowed && d.retryAfterMs === 0);
  check("the failure is reported once, not hidden", errors.length === 1 && errors[0] === boom);
}
{
  const { limiter, errors } = setup({ success: false, reset: 1_004_200, reason: "timeout" });
  const d = await limiter.check("k", RULE);
  check("a store timeout is allowed even if it says refused", d.allowed && errors.length === 0);
}
{
  const { limiter, made } = setup({ success: true, reset: 0 });
  let threw = false;
  try {
    await limiter.check("k", { limit: 0, windowMs: 60_000 });
  } catch {
    threw = true;
  }
  check("a limit below 1 is a mistake and never reaches the store", threw && made.length === 0);
}
{
  const { limiter, keys } = setup({ success: true, reset: 0 });
  await limiter.check("trpc:org:user", RULE);
  check("the key is passed to the store unchanged", keys.length === 1 && keys[0] === "trpc:org:user");
}

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all upstash adapter checks passed");
