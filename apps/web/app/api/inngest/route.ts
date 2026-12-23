import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { runWorkflow } from "@/inngest/run-workflow";
import { sweepOutbox } from "@/inngest/sweep-outbox";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [runWorkflow, sweepOutbox]
});
