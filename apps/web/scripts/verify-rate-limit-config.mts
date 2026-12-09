import { createRateLimiterFromEnv } from "../lib/rate-limit-config";

// No database, no network: when the shared rate limiter is switched on.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const URL_KEY = "UPSTASH_REDIS_REST_URL";
const TOKEN_KEY = "UPSTASH_REDIS_REST_TOKEN";

check("no settings means no limiter", createRateLimiterFromEnv({}) === undefined);
check("a URL without a token means no limiter", createRateLimiterFromEnv({ [URL_KEY]: "https://x.example" }) === undefined);
check("a token without a URL means no limiter", createRateLimiterFromEnv({ [TOKEN_KEY]: "t" }) === undefined);
check(
  "blank values count as missing",
  createRateLimiterFromEnv({ [URL_KEY]: "  ", [TOKEN_KEY]: "" }) === undefined
);
check(
  "a URL of only spaces counts as missing",
  createRateLimiterFromEnv({ [URL_KEY]: "   ", [TOKEN_KEY]: "t" }) === undefined
);
check(
  "a token of only spaces counts as missing",
  createRateLimiterFromEnv({ [URL_KEY]: "https://x.example", [TOKEN_KEY]: "   " }) === undefined
);
const on = createRateLimiterFromEnv({ [URL_KEY]: "https://x.example", [TOKEN_KEY]: "t" });
check("both settings give a limiter with a check function", typeof on?.check === "function");

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all rate-limit config checks passed");
