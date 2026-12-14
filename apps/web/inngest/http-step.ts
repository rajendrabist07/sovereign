import { NonRetriableError } from "inngest";
import { withTenant } from "@sovereign/db";
import type { WorkflowStep } from "@sovereign/shared";
import { PublicError } from "../lib/errors";
import { SafeFetchError } from "../lib/net/host";
import { safeRequest } from "../lib/net/safe-request";
import { recordStep } from "../lib/runs/state";

type HttpStep = Extract<WorkflowStep, { type: "HTTP_REQUEST" }>;

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 4096;

/** The part of safeRequest this step uses, so a test can stand in for the network. */
type StepRequest = (options: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  maxBytes?: number;
  timeoutMs?: number;
}) => ReturnType<typeof safeRequest>;

export async function executeHttpStep(args: {
  tenantId: string;
  runId: string;
  stepIndex: number;
  definition: HttpStep;
  request?: StepRequest;
}) {
  const { tenantId, runId, stepIndex, definition } = args;
  const request = args.request ?? safeRequest;

  // Short transaction; the network call below happens OUTSIDE any transaction.
  await withTenant(tenantId, (tx) =>
    recordStep(tx, runId, stepIndex, { status: "RUNNING" })
  );

  const hasBody = ["POST", "PUT", "PATCH"].includes(definition.method);

  let response: Awaited<ReturnType<StepRequest>>;
  try {
    response = await request({
      url: definition.url,
      method: definition.method,
      headers: {
        "User-Agent": "Sovereign-Workflow/1.0",
        // Same key on every retry, so the receiver can dedupe a repeated request.
        "Idempotency-Key": `${runId}:${stepIndex}`,
        ...(hasBody && definition.body ? { "Content-Type": "application/json" } : {})
      },
      body: hasBody ? definition.body : undefined,
      maxBytes: MAX_BODY_BYTES,
      timeoutMs: REQUEST_TIMEOUT_MS
    });
  } catch (error) {
    // A refusal will not change on a retry; a timeout or a dropped connection might.
    if (error instanceof SafeFetchError && !error.retryable) {
      throw new NonRetriableError(error.message, { cause: error });
    }
    throw error;
  }
  const bodyPreview = response.body;

  if (response.status === 429 || response.status >= 500) {
    throw new PublicError(`HTTP ${response.status} (will retry)`);
  }
  if (response.status < 200 || response.status >= 300) {
    throw new NonRetriableError(`HTTP ${response.status}`);
  }

  const output = { status: response.status, bodyPreview };
  await withTenant(tenantId, (tx) =>
    recordStep(tx, runId, stepIndex, { status: "COMPLETED", output })
  );
  return output;
}
