import { randomUUID } from "node:crypto";
import { prisma, withTenant } from "@sovereign/db";
import type { WorkflowStep } from "@sovereign/shared";
import { executeHttpStep } from "../inngest/http-step";
import { SafeFetchError } from "../lib/net/host";
import type { SafeRequestResult } from "../lib/net/safe-request";
import { createCaller } from "../trpc/routers/_app";
import { createChecker } from "./lib";

// Needs the database only: the request is a stand-in, so no Inngest and no network.

type HttpStep = Extract<WorkflowStep, { type: "HTTP_REQUEST" }>;
type Call = {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  maxBytes?: number;
  timeoutMs?: number;
};
type Request = (options: Call) => Promise<SafeRequestResult>;

const { check, finish } = createChecker();
const tenantA = `verify-${randomUUID()}`;
const adminA = createCaller({ session: { userId: "verify-admin", tenantId: tenantA, role: "ADMIN" } });

const http = (overrides: Partial<HttpStep> = {}): HttpStep => ({
  type: "HTTP_REQUEST",
  name: "Call hook",
  method: "GET",
  url: "https://hook.example.test/a?b=1",
  ...overrides
});
const answer = (status: number, body = ""): SafeRequestResult => ({ status, body, truncated: false });

function answering(result: SafeRequestResult | Error) {
  const calls: Call[] = [];
  const request: Request = async (options) => {
    calls.push(options);
    if (result instanceof Error) throw result;
    return result;
  };
  return { calls, request };
}

const stepRow = (runId: string) =>
  withTenant(tenantA, (tx) => tx.runStep.findFirst({ where: { runId, stepIndex: 0 } }));

async function seedRun(workflowId: string, step: HttpStep) {
  return withTenant(tenantA, async (tx) => {
    const run = await tx.workflowRun.create({ data: { workflowId, tenantId: tenantA } });
    await tx.runStep.create({
      data: { runId: run.id, tenantId: tenantA, stepIndex: 0, type: step.type, input: step }
    });
    return run;
  });
}

// Judged by name, not instanceof: the script is an ES module and the code under
// test is CommonJS, so two copies of a library can exist.
let lastError: { name?: string; message?: string } | undefined;
let lastValue: unknown;
async function outcome(promise: Promise<unknown>): Promise<"ok" | "non-retriable" | "retriable"> {
  lastError = undefined;
  lastValue = undefined;
  try {
    lastValue = await promise;
    return "ok";
  } catch (error) {
    lastError = error as { name?: string; message?: string };
    return lastError?.name === "NonRetriableError" ? "non-retriable" : "retriable";
  }
}

try {
  await prisma.$connect();
  await withTenant(tenantA, (tx) =>
    tx.tenant.create({ data: { id: tenantA, name: `Verify${tenantA}`, slug: tenantA } })
  );
  const workflow = await adminA.workflow.create({
    name: "http test",
    definition: { steps: [{ type: "WAIT", name: "w", seconds: 1 }] }
  });

  async function call(step: HttpStep, request?: Request) {
    const run = await seedRun(workflow.id, step);
    const result = await outcome(
      executeHttpStep({
        tenantId: tenantA,
        runId: run.id,
        stepIndex: 0,
        definition: step,
        ...(request ? { request } : {})
      })
    );
    return { runId: run.id, result, error: lastError, value: lastValue };
  }

  // A good answer, and what is sent
  {
    const step = http();
    const stub = answering(answer(200, "hello"));
    const done = await call(step, stub.request);
    const value = done.value as { status?: number; bodyPreview?: string } | undefined;
    check("a 200 answer returns its status and body preview", done.result === "ok" && value?.status === 200 && value?.bodyPreview === "hello");
    const row = await stepRow(done.runId);
    const output = row?.output as { status?: number; bodyPreview?: string } | null;
    check(
      "the step is recorded as COMPLETED with the same output",
      row?.status === "COMPLETED" && output?.status === 200 && output?.bodyPreview === "hello"
    );
    const sent = stub.calls[0];
    check("the request goes to the step's URL with its method", stub.calls.length === 1 && sent?.url === step.url && sent?.method === "GET");
    check(
      "the headers carry the idempotency key (run and step) and a user agent",
      sent?.headers?.["Idempotency-Key"] === `${done.runId}:0` && sent?.headers?.["User-Agent"] === "Sovereign-Workflow/1.0"
    );
    check(
      "a GET sends no body and no content type",
      stub.calls.length === 1 && sent?.body === undefined && sent?.headers?.["Content-Type"] === undefined
    );
    check("the answer is capped at 4096 bytes", sent?.maxBytes === 4096);
  }
  {
    const stub = answering(answer(200));
    await call(http({ method: "POST", body: '{"a":1}' }), stub.request);
    const sent = stub.calls[0];
    check(
      "a POST sends its body as given, with a JSON content type",
      sent?.method === "POST" && sent?.body === '{"a":1}' && sent?.headers?.["Content-Type"] === "application/json"
    );
  }
  {
    const stub = answering(answer(200));
    await call(http({ method: "GET", body: '{"a":1}' }), stub.request);
    check("a GET never sends a body even if the step has one", stub.calls.length === 1 && stub.calls[0]?.body === undefined && stub.calls[0]?.headers?.["Content-Type"] === undefined);
  }
  {
    const stub = answering(answer(200));
    await call(http({ method: "POST" }), stub.request);
    check("a POST without a body sends no content type", stub.calls.length === 1 && stub.calls[0]?.headers?.["Content-Type"] === undefined);
  }
  {
    const step = http();
    const run = await seedRun(workflow.id, step);
    let during: string | undefined;
    await outcome(
      executeHttpStep({
        tenantId: tenantA,
        runId: run.id,
        stepIndex: 0,
        definition: step,
        request: async () => {
          during = (await stepRow(run.id))?.status;
          return answer(200);
        }
      })
    );
    check("the step is already RUNNING while the request is made", during === "RUNNING");
  }

  // Statuses
  {
    const done = await call(http(), answering(answer(404)).request);
    const row = await stepRow(done.runId);
    check(
      "a 404 fails for good with its status, and the step is not COMPLETED",
      done.result === "non-retriable" && done.error?.message === "HTTP 404" && row?.status !== "COMPLETED"
    );
  }
  {
    const done = await call(http(), answering(answer(500)).request);
    check(
      "a 500 is retried with a safe message",
      done.result === "retriable" && done.error?.name === "PublicError" && done.error?.message === "HTTP 500 (will retry)"
    );
  }
  {
    const done = await call(http(), answering(answer(429)).request);
    check(
      "a 429 is retried with a safe message",
      done.result === "retriable" && done.error?.name === "PublicError" && done.error?.message === "HTTP 429 (will retry)"
    );
  }
  {
    const stub = answering(answer(302));
    const done = await call(http(), stub.request);
    check(
      "a redirect is a permanent failure and is not followed",
      done.result === "non-retriable" && done.error?.message === "HTTP 302" && stub.calls.length === 1
    );
  }

  // Failures of the request itself
  {
    const refusal = new SafeFetchError("Private or local addresses are not allowed");
    const done = await call(http(), answering(refusal).request);
    check(
      "a refusal by the address check fails for good and keeps its message",
      done.result === "non-retriable" && done.error?.message === "Private or local addresses are not allowed"
    );
  }
  {
    const transient = new SafeFetchError("The request timed out", { retryable: true });
    const done = await call(http(), answering(transient).request);
    check(
      "a timeout is retried and keeps its safe message",
      done.result === "retriable" && done.error?.name === "SafeFetchError" && done.error?.message === "The request timed out"
    );
  }
  {
    const boom = new Error("boom");
    const done = await call(http(), answering(boom).request);
    check("an unexpected error is passed on unchanged and retried", done.result === "retriable" && done.error === boom);
  }

  // No request given: the real one, which refuses before any network use
  {
    const done = await call(http({ url: "https://localhost/" }));
    check(
      "with no request given, a private address is refused for real",
      done.result === "non-retriable" && /Private/.test(done.error?.message ?? "")
    );
  }
  {
    const done = await call(http({ url: "https://[::ffff:127.0.0.1]/" }));
    check(
      "an IPv4 address hidden in IPv6 is refused for real too",
      done.result === "non-retriable" && /Private/.test(done.error?.message ?? "")
    );
  }
} finally {
  await withTenant(tenantA, (tx) => tx.tenant.deleteMany({ where: { id: tenantA } }));
  await prisma.$disconnect();
}

finish();
