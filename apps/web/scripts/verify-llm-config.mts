import { getLlmClient } from "../inngest/llm";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const calls: { url: string; key: string; model: string }[] = [];
globalThis.fetch = (async (url: unknown, init?: { headers?: Record<string, string>; body?: unknown }) => {
  calls.push({
    url: String(url),
    key: init?.headers?.Authorization ?? "",
    model: JSON.parse(String(init?.body)).model
  });
  return new Response("", { status: 503 });
}) as typeof fetch;

async function run(env: Record<string, string>) {
  for (const name of ["GROQ_MODEL", "GEMINI_API_KEY", "GEMINI_MODEL", "LLM_FALLBACK"]) delete process.env[name];
  Object.assign(process.env, { GROQ_API_KEY: "groq-key" }, env);
  calls.length = 0;
  await getLlmClient().complete({ messages: [{ role: "user", content: "hi" }], tools: [] }).catch(() => {});
  return [...calls];
}

const off = await run({ GEMINI_API_KEY: "gem-key" });
check("a Gemini key alone does not turn the fallback on", off.length === 1);

const noKey = await run({ LLM_FALLBACK: "gemini" });
check("the switch without a key does nothing", noKey.length === 1);

const on = await run({ LLM_FALLBACK: "gemini", GEMINI_API_KEY: "gem-key" });
const second = on[1];
check(
  "with both set, the second call goes to Gemini",
  second?.url === "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
);
check("each provider only gets its own key", on[0]?.key === "Bearer groq-key" && second?.key === "Bearer gem-key");
check("Gemini is asked for the default model", second?.model === "gemini-3.5-flash-lite");

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
