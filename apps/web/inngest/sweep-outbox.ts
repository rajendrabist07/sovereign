import { flushOutbox } from "../lib/runs/outbox";
import { inngest } from "./client";

export const sweepOutbox = inngest.createFunction(
  { id: "sweep-outbox", triggers: { cron: "*/10 * * * *" } },
  async ({ step }) => {
    // Local and live share one database: a local sweeper would take live rows.
    if (process.env.INNGEST_DEV) return { skipped: "dev" };
    return step.run("flush", async () => ({
      sent: await flushOutbox({
        minAgeMs: 60_000,
        send: (data) => inngest.send({ name: "workflow/run.requested", data })
      })
    }));
  }
);
