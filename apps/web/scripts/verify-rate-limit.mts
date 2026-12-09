import { createMemoryRateLimiter } from "../lib/rate-limit";

// No database, no network: the counting rules of the rate limiter.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const RULE = { limit: 3, windowMs: 60_000 };

{
  let now = 0;
  const limiter = createMemoryRateLimiter({ now: () => now });
  const first = await limiter.check("a", RULE);
  const second = await limiter.check("a", RULE);
  const third = await limiter.check("a", RULE);
  check("the first calls up to the limit are allowed", first.allowed && second.allowed && third.allowed);
  const fourth = await limiter.check("a", RULE);
  check("the call over the limit is refused", !fourth.allowed);
  check("a refused call says how long to wait", fourth.retryAfterMs === 60_000);

  now = 10_000;
  const later = await limiter.check("a", RULE);
  check("the wait shrinks as the window runs out", !later.allowed && later.retryAfterMs === 50_000);

  const other = await limiter.check("b", RULE);
  check("another key has its own counter", other.allowed);

  now = 59_999;
  const edge = await limiter.check("a", RULE);
  check("one millisecond before the window ends it is still refused", !edge.allowed && edge.retryAfterMs === 1);

  now = 60_000;
  const reset = await limiter.check("a", RULE);
  check("when the window ends the counter starts again", reset.allowed);
}

{
  let now = 0;
  const limiter = createMemoryRateLimiter({ now: () => now });
  await limiter.check("a", RULE);
  now = 30_000;
  await limiter.check("a", RULE);
  await limiter.check("a", RULE);
  const over = await limiter.check("a", RULE);
  check("the window counts from the first call, not the latest", !over.allowed && over.retryAfterMs === 30_000);
}

{
  const limiter = createMemoryRateLimiter({ now: () => 0 });
  let threw = false;
  try {
    await limiter.check("a", { limit: 0, windowMs: 60_000 });
  } catch {
    threw = true;
  }
  check("a limit below 1 is a mistake, not a silent block", threw);
}

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all rate-limit checks passed");
