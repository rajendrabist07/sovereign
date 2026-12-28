import { createGroqClient } from "../lib/agent/groq";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const extra = { google: { thought_signature: "sig-123" } };
const bodies: { messages: { tool_calls?: Record<string, unknown>[] }[] }[] = [];
const call = (id: string, more: object) => ({ id, function: { name: "query_runs", arguments: "{}" }, ...more });

globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
  bodies.push(JSON.parse(String(init?.body)));
  const message = { content: null, tool_calls: [call("a", { extra_content: extra }), call("b", {})] };
  return new Response(JSON.stringify({ choices: [{ message }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
}) as typeof fetch;

const client = createGroqClient({ apiKey: "test-key" });
const first = await client.complete({ messages: [{ role: "user", content: "hi" }], tools: [] });
check("both tool calls are read", first.toolCalls.map((c) => c.id).join() === "a,b");
const kept = (first.toolCalls[0] as { providerExtra?: unknown } | undefined)?.providerExtra;
check("the provider's extra content is kept", JSON.stringify(kept) === JSON.stringify(extra));

await client.complete({
  messages: [{ role: "assistant", content: null, toolCalls: first.toolCalls }],
  tools: []
});
const sent = bodies[1]?.messages[0]?.tool_calls;
check("it is sent back unchanged", JSON.stringify(sent?.[0]?.extra_content) === JSON.stringify(extra));
check("a call without it gets no extra field", sent?.[1] !== undefined && !("extra_content" in sent[1]));

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
