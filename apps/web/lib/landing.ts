export type Proof = { pkg: "apps/web" | "packages/db"; script: string };
export type Claim = { title: string; body: string; proofs: Proof[] };

export const LIVE_CLAIMS: Claim[] = [
  {
    title: "Tenant isolation in the database",
    body: "Workflows, runs, approvals, quotas and the audit log sit behind Postgres row-level security, so a forgotten WHERE clause cannot leak another organisation's data.",
    proofs: [
      { pkg: "packages/db", script: "verify-permissions" },
      { pkg: "apps/web", script: "verify-run-list" },
      { pkg: "apps/web", script: "verify-user-context" }
    ]
  },
  {
    title: "Role-based access",
    body: "Admins and members get different permissions. The server checks the role on every request, and the audit page is admin only.",
    proofs: [
      { pkg: "apps/web", script: "verify-rbac" },
      { pkg: "apps/web", script: "verify-audit-list" }
    ]
  },
  {
    title: "Durable workflow runs",
    body: "Steps run through Inngest. A failed step stops the run, and the steps after it are shown as skipped.",
    proofs: [
      { pkg: "apps/web", script: "verify-runner" },
      { pkg: "apps/web", script: "verify-run-list" }
    ]
  },
  {
    title: "Quotas that refund",
    body: "Monthly run limits are enforced atomically. If a run cannot be queued, its reservation is given back.",
    proofs: [
      { pkg: "apps/web", script: "verify-quota" },
      { pkg: "apps/web", script: "verify-quota-refund" }
    ]
  },
  {
    title: "Append-only audit log",
    body: "Every change is recorded, and the database role the app uses cannot update or delete log rows. Admins can filter and browse the log.",
    proofs: [
      { pkg: "packages/db", script: "verify-permissions" },
      { pkg: "apps/web", script: "verify-audit" },
      { pkg: "apps/web", script: "verify-audit-list" }
    ]
  },
  {
    title: "Guarded HTTP steps",
    body: "Requests to private and reserved network addresses are refused, including names that resolve to them, so a workflow cannot reach internal services.",
    proofs: [
      { pkg: "apps/web", script: "verify-public-url" },
      { pkg: "apps/web", script: "verify-safe-request" },
      { pkg: "apps/web", script: "verify-http-step" }
    ]
  },
  {
    title: "Human approval gates",
    body: "A workflow can pause until a person approves or rejects it. The decision is recorded in the audit log.",
    proofs: [
      { pkg: "apps/web", script: "verify-approval" },
      { pkg: "apps/web", script: "verify-approval-logic" }
    ]
  },
  {
    title: "Bounded AI agent step",
    body: "An agent step calls a model with tools, under caps on iterations, tokens and tool calls. A cut-off answer or a provider limit fails the step with a clear message.",
    proofs: [
      { pkg: "apps/web", script: "verify-agent-logic" },
      { pkg: "apps/web", script: "verify-groq-adapter" }
    ]
  }
];

export const NEXT_ITEMS: string[] = [
  "API keys for starting runs from other systems",
  "A replay button for failed steps",
  "Rate limiting switched on in production (built, not enabled yet)"
];
