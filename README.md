# Sovereign

Multi-tenant workflow automation with human approval gates, role-based access, an audit log, quotas, and database-level tenant isolation (Postgres row level security). A portfolio project built on free tiers.

- Live: https://sovereign-saas-platform.vercel.app
- CI: [![CI](https://github.com/rajendrabist07/sovereign/actions/workflows/ci.yml/badge.svg)](https://github.com/rajendrabist07/sovereign/actions/workflows/ci.yml)

## Screenshots

A run paused at an approval step:

![Run waiting for approval](docs/screenshots/run-waiting.png)

The pending decision:

![Approvals page with Approve and Reject](docs/screenshots/approvals.png)

The audit log, visible to admins:

![Audit log](docs/screenshots/audit-log.png)

## What works

- Sign-in and organisations with Clerk; each organisation is a tenant.
- Roles VIEWER < MEMBER < ADMIN < OWNER, enforced on the server for every call.
- Workflow builder: HTTP request, wait, manual approval and AI agent steps.
- Durable runs on Inngest, with a run list and a step timeline.
- Approvals: a run pauses until an ADMIN decides; the decision is stored in the database.
- Monthly run quota (100 runs on the free plan), an audit log, and error messages that do not leak server details in production.
- An audit log page for admins: newest first, filtered by action and resource, paged. Checked in the browser as an admin only.
- Tenant isolation in Postgres: row level security is enabled and forced on every tenant table. The app connects as a restricted role that cannot bypass it.

## Not built yet

- The AI agent step was checked against the real Groq API (`openai/gpt-oss-120b`) in a manual smoke test: token usage, a tool call and its round trip. One agent run also completed on the live site. This is not an automated test. A 429 (the per-minute request limit) and a 413 (one request over the 8,000 tokens-per-minute limit) were seen once from the real service in manual scripts, and the handling is tested against a local stub. A 429 from the token bucket or the daily token limit was not seen. Without `GROQ_API_KEY`, an agent step fails with a clear message.
- API keys (the table exists, there is no code) and a replay button for failed steps.
- Rate limiting uses Upstash Redis and is on only where `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set (the live deployment has them). If the store fails, calls are allowed. On the live site the run-start limit has been seen to refuse a call; the general request limit has not been checked there.
- The OWNER role is never assigned: Clerk `org:admin` maps to ADMIN, everything else to MEMBER.
- The outbox covers run start and approval decisions: if the send fails, a 10 minute sweeper sends it again. It does not cover an event that is sent before the run has started waiting; that run waits until the 7 day timeout and then reads the saved decision, unless the decision is sent again. The sweeper has been seen completing on the live site, but not re-sending a missed event there.
- Optional Gemini fallback for agent steps, off unless `LLM_FALLBACK=gemini` and `GEMINI_API_KEY` are both set (`GEMINI_MODEL` is optional). It takes over only when the first model call of a step fails with a temporary error or a long rate limit. On Google's free tier, prompts and answers may be used to improve its products and may be read by people, so use it with demo data only. It is not set on the live site. A two-turn tool call through the app client was checked locally against the real Gemini API, with the first provider failure simulated. It has not been tried inside a workflow run.
- Development and the live site share one database.

## Architecture

```mermaid
flowchart LR
  Browser --> Next["Next.js app (tRPC)"]
  Next --> Clerk
  Next --> DB[("Postgres (Supabase)")]
  Next -- "workflow/run.requested" --> Inngest
  Inngest -- "steps" --> Next
```

## Stack

Turborepo, pnpm, Node 24, Next.js 16, React 19, TypeScript (strict), tRPC 11, Prisma 7, Supabase Postgres, Clerk, Inngest, Vercel, GitHub Actions.

## Running it locally

1. `pnpm install`, then copy `.env.example` to `.env` at the repo root and fill it in. `apps/web/.env.local` and `packages/db/.env` are symlinks to it.
2. Apply migrations with `DIRECT_URL` pointing at an admin connection:
   `cd packages/db && pnpm exec prisma migrate deploy`
3. Create the restricted runtime role. Migrations do not create it (it is a cluster-level role), so this is a manual step. Run it after the migrations:

```sql
CREATE ROLE app_user LOGIN PASSWORD '<choose-a-strong-password>'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  api_keys, approvals, memberships, quotas, run_steps,
  tenants, users, workflow_runs, workflows TO app_user;
GRANT SELECT, INSERT ON TABLE audit_log TO app_user;
GRANT SELECT, INSERT, DELETE ON TABLE outbox TO app_user;
GRANT SELECT, INSERT, DELETE ON TABLE approval_outbox TO app_user;
```

4. Point `RUNTIME_DATABASE_URL` at that role. The database connection verifies the server certificate when `DB_SSL_CA` is set, and production refuses to start without it.
5. Start the app and the Inngest dev server in two terminals:
   `pnpm dev` and `pnpm run dev:inngest`

## Testing

Test scripts live in `apps/web/scripts` and `packages/db/scripts`.

- Full chain (needs the dev stack), from the repo root: `pnpm run verify-stack verify`. One complete run: 39 scripts started, 680 checks passed, 0 failed (`verify-agent-run` is one of the 39, but it skips itself when `GROQ_API_KEY` is set, because it would call a real model, so its checks did not run). An earlier run stopped on a Prisma `P2028` transaction-start timeout; it was not reproduced, and the cause is not established.
- Database-only subset, in `apps/web`: `pnpm run verify-fast` (621 checks passed in the last run).
- Permission model, in `packages/db`: `pnpm run verify-permissions` (35 checks). On the live database it passes. The role SQL above and the first 8 migrations were also run on a throwaway local Postgres 17 with two seeded tenants, where all 31 checks passed. That was not run on Supabase from scratch.
- CI runs typecheck, lint, the tests that need no database, and a build. A separate `database` job runs `pnpm run verify-permissions` against a throwaway Postgres 17 with two seeded tenants. The same job also runs `verify-fast` from `apps/web` against that database. The `apps/web` tests outside `verify-fast`, including the ones that need the dev stack, are not run in CI.

## Known limits

Free-tier limits apply (Inngest executions, Supabase storage, Groq rate limits). The error masking for unexpected server errors is covered by unit tests but has not been triggered on the live site.

Two separate token limits exist. Each organisation has a monthly plan limit (`PLAN_LIMITS` in `packages/shared`: 100,000 tokens for free); that number is a guess, not derived from any measurement. Separately, all organisations share one Groq API key, and Groq's free plan allows `openai/gpt-oss-120b` 30 requests per minute, 1,000 per day, 8,000 tokens per minute and 200,000 tokens per day (read on the Groq limits page). The plan limit does not stop the shared Groq daily limit from running out; a daily 429 would fail agent steps for every organisation. What Groq sends in that case was not observed.

## License

MIT. See [LICENSE](LICENSE). The bundled font has its own license in `apps/web/assets/fonts`.
