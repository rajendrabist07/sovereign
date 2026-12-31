import { createFallbackClient } from "../lib/agent/fallback";
import { createGroqClient } from "../lib/agent/groq";
import { LlmProviderError, type LlmClient, type LlmRequest } from "../lib/agent/llm";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const request: LlmRequest = { messages: [{ role: "user", content: "hi" }], tools: [] };

function fake(...script: (string | Error)[]) {
  let calls = 0;
  const client: LlmClient = {
    async complete() {
      const next = script[calls++] ?? "unscripted";
      if (next instanceof Error) throw next;
      return { content: next, toolCalls: [], usage: { promptTokens: 1, completionTokens: 1 } };
    }
  };
  return { client, calls: () => calls };
}
const ask = (client: LlmClient) => client.complete(request).then((r) => r.content, (error: unknown) => error);

const busy = new LlmProviderError("busy", { retryable: true });
const usedUp = new LlmProviderError("used up", { retryable: false, tryFallback: true });
const badKey = new LlmProviderError("bad key", { retryable: false });
const bug = new Error("bug");

async function firstCall(error: Error) {
  const second = fake("from fallback");
  const answer = await ask(createFallbackClient({ primary: fake(error).client, fallback: second.client }));
  return { answer, fallbackCalls: second.calls() };
}

const p1 = fake("from primary");
const f1 = fake();
const a1 = await ask(createFallbackClient({ primary: p1.client, fallback: f1.client }));
check("a working primary is used and the fallback is left alone", a1 === "from primary" && f1.calls() === 0);

const p2 = fake(busy, "from primary");
const c2 = createFallbackClient({ primary: p2.client, fallback: fake("one", "two").client });
check("a busy primary on the first call hands over", (await ask(c2)) === "one");
check("the rest of the step stays on the fallback", (await ask(c2)) === "two" && p2.calls() === 1);

const f3 = fake();
const c3 = createFallbackClient({ primary: fake("ok", busy).client, fallback: f3.client });
await ask(c3);
check("after the primary has answered there is no switch", (await ask(c3)) === busy && f3.calls() === 0);

check("a used-up rate limit hands over", (await firstCall(usedUp)).answer === "from fallback");

const bad = await firstCall(badKey);
check("a rejected key is shown, not hidden", bad.answer === badKey && bad.fallbackCalls === 0);

const other = await firstCall(bug);
check("an ordinary error is passed on", other.answer === bug && other.fallbackCalls === 0);

const c8 = createFallbackClient({ primary: fake(busy).client, fallback: fake(badKey).client });
check("when both fail the primary error is reported", (await ask(c8)) === busy);

globalThis.fetch = (async () =>
  new Response("", { status: 429, headers: { "retry-after": "3600" } })) as typeof fetch;
const limited = await ask(createGroqClient({ apiKey: "test-key" }));
check(
  "a long rate limit from the adapter allows a fallback",
  limited instanceof LlmProviderError && !limited.retryable && limited.tryFallback
);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
