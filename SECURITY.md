# Security

## Reporting a problem

Please report security issues privately, not in a public issue. Use GitHub's "Report a vulnerability" on the Security tab of this repository. This is a portfolio project, so there is no response-time commitment.

## What is claimed, and what backs it

Each claim below says which test covers it. "Not proved" lists what is not covered by a test. Tests run against a real Postgres database and the live Supabase instance.

### Tenant isolation

- Claim: one organisation cannot read or change another organisation's data.
- Exception: `outbox` (run id, tenant id, time) and `approval_outbox` (approval id, run id, tenant id, time) have no row level security, so the app role can read them across organisations. `verify-permissions` checks their columns and grants.
- How: Postgres row level security is enabled and forced on every tenant table, and the app connects as a role that is not a superuser and cannot bypass it. The tenant id is set per transaction with `set_config(..., true)`.
- Proved by: `verify-permissions` (36 checks: role attributes, RLS on and forced with a policy on every tenant table, rows hidden without a tenant set, rows of another tenant hidden); `verify-rbac` (tenant B gets zero rows and `NOT_FOUND` on get, update and delete of tenant A's workflow, and A's workflow is unchanged).
- Reproduced (before the run claim and outbox migrations): the 8 migrations plus the role SQL in the README were run on a throwaway local Postgres 17 with two seeded tenants, and all 31 permission checks passed.
- Not proved: a second organisation signing in on the live site is supported by screenshots only, not by an explicit check. CI runs `verify-permissions` against a throwaway Postgres, not the live database. The same job also runs `verify-fast` from `apps/web` against that database. The `apps/web` tests outside `verify-fast`, including the ones that need the dev stack, are not run in CI.

### Roles

- Claim: VIEWER < MEMBER < ADMIN < OWNER, enforced on the server.
- Proved by: `verify-rbac`, `verify-session`, `verify-approval` (a VIEWER or MEMBER cannot decide an approval).
- Not proved: OWNER has no test, and the app never assigns it (Clerk `org:admin` maps to ADMIN, everything else to MEMBER).

### Audit log

- Claim: the audit log can be written and read, but not edited or deleted by the app.
- Proved by: `verify-audit` (UPDATE and DELETE on `audit_log` are rejected, rows are unchanged after tamper attempts, a failed attempt writes no row, tenant B cannot read tenant A's log) and `verify-permissions` (the database refuses UPDATE and DELETE; no TRUNCATE grant).
- Not proved: the audit log is not protected against a database administrator, and not every action is logged (workflow create, update, delete, run requested and approval decided are).
- Claim (viewer): only an admin can list the audit log (`audit.list`), newest first, with filters and paging. The actor is shown as You or a short user id, never an email, because a user row is readable only by its owner.
- Proved by: `verify-audit-list` (viewer and member are refused, filters, paging, the caller's own entries marked, no email in the answer, another organisation sees only its own entry and cannot probe with a foreign cursor) and `verify-audit-format` (the text helpers). The admin guard, the action filter and the own-entry mark were each checked by breaking them.
- Not proved: the page was checked in the browser as an admin only, so what a non-admin sees there was not checked. Separation between organisations comes from row level security: the router has no tenant filter of its own, and that was not tested by breaking it. The list is not indexed on creation time, so a very large log may be slow (not measured).

### Approvals

- Claim: only an ADMIN or OWNER of the same tenant can decide, and a decision is recorded once.
- Proved by: `verify-approval` (permission checks, tenant isolation, 5 simultaneous decisions with exactly one winner, a late opposite decision changes nothing).

### Outbound requests (SSRF)

- Claim: the AI agent's HTTP tool only reaches https hosts on an allowlist and never private addresses. The address is checked when the socket connects, redirects are not followed, and size and time are capped.
- Proved by: `verify-safe-fetch` (host rules, decimal and hex IPv4, IPv6, an IPv4 hidden in IPv6, the cloud metadata address) and `verify-agent-step`.
- Claim (workflow `HTTP_REQUEST` step): it sends through `safeRequest`. The URL must be https with no credentials and must not name a local machine or a private, loopback or reserved address (an IPv4 address inside IPv6 and 100.64.0.0/10 included). The socket then connects through a lookup that refuses private answers, so a public name that points at a private address is refused. Redirects are not followed and the answer is capped at 4096 bytes. A refusal fails the step for good; a timeout or a dropped connection is retried. Any public host and port is allowed: there is no per-organisation allowlist, so an admin can make the server call any public address.
- Proved by: `verify-public-url` (22 refused and 8 allowed URLs, no network), `verify-safe-request` (a server on this machine: a private answer is refused with no connection made, what is sent, the size cap, no redirect following, the retry flags) and `verify-http-step` (database only, with a stand-in request: statuses, retry or not, the idempotency key, a refusal keeps its message). Breaking the URL check, the size cap, the default lookup, the refusal wrapping, the status check and each retry flag fails a test.
- Seen once on the real internet (a manual script, not in the repo): example.com answered 200 and httpbin.org 404 through the real TLS path; `localtest.me` (a public name that resolves to 127.0.0.1) and `https://127.0.0.1/` were refused. On the author's network a request took 4 to 12 seconds, and the step timeout is 10 seconds.
- Also seen: `verify-runner` (the end-to-end test: a local Inngest dev server and the app) passed 11 of 11 after this change, run once on the author's machine against the shared database through the session pooler. A real GET to httpbin.org completed with HTTP 200, a 404 failed the run and the step after it never ran, and `https://localhost/` was refused. This is a manual run, not part of CI. A later run, with the duplicate-event check added, passed 12 of 12.
- Not proved: the stand-in request, the 4096 cap in the step, the idempotency header, the redirect, timeout and content-length handling, and the `.local` and `.localhost` suffix rules were not tested by breaking them. A 4096-byte cut can fall inside a multi-byte character (not tested). There is no allowlist, so reaching a public service the admin should not call is not prevented.

### Prompt injection

- Claim: data fetched by tools is wrapped as untrusted input for the model, tools take strictly validated arguments, and the agent has hard limits. The defaults in code are 5 iterations, 8000 tokens and 4 tool calls per turn; a test asserts the 5, and the other two limits are enforced and tested with smaller values, but their default numbers are not asserted by a test.
- Proved by: `verify-agent-logic` against a scripted fake model.
- Not proved: resistance to prompt injection was not tested against a real model. The real Groq API was called only in a manual smoke test and one live run, with harmless input.

### AI provider limits

- Claim: when the AI provider answers 429 with a numeric `retry-after`, the step waits that long and retries. A wait longer than two minutes, a 413 (one request over the token limit) and a rejected key or missing model are permanent and never retried. An answer cut off by the output limit (`finish_reason: length`) fails at once with a clear message, without a retry. No message contains the provider's response body.
- Proved by: `verify-groq-adapter` against a local stub server.
- Not proved: real Groq was seen once to send 429 with `retry-after: 2` for the per-minute request limit, and 413 with `retry-after: 9` for a single request over the 8000 tokens-per-minute limit (manual script, not in the repo). Not seen: a 429 from the per-minute token bucket filled by many small requests, or from the daily token limit, so what `retry-after` Groq sends there is unknown. The wait and retry through Inngest was not watched end to end. Real Groq counts reasoning tokens inside `max_tokens`: with a limit of 16 and of 40 it answered 200 with `finish_reason: length` and an empty answer (small prompt, manual script). With the default limit of 1024 a one-line question used 41 to 53 reasoning tokens; larger tasks were not measured. A cut-off answer that comes together with tool calls is not handled or tested. The agent's token cap is checked after each model call, so a single call can pass it. The monthly token limit is per organisation and its number is a guess; all organisations share one Groq key with a daily limit of 200,000 tokens, which the per-organisation limit does not protect.

### Error messages

- Claim: in production, an unexpected server error shows a generic message with a reference, and the real error stays in the server log. A failed step stores only messages the app wrote itself.
- Proved by: `verify-error-text` (unit tests) and `verify-runner` (authored messages such as `HTTP 404` survive).
- Not proved: it has not been triggered on the live site, and the failed-step path for an unexpected error has no end-to-end test.

### Secrets and the public repository

- The repository is public. `.env` is git-ignored; only `.env.example` (names, no values) is committed.
- A scan of the commit history in an earlier session found no real keys or passwords. The matches were test placeholders and `${...}` templates. That scan was not re-run for this file and is not part of CI.
- Not proved: no automated secret scanning runs in CI.

### Rate limiting

- Claim: when a limiter is configured, every signed-in tRPC call is counted per organisation and user (120 per minute) after sign-in and before the database, and starting a run is also counted per organisation (10 per minute) after the role check. A refused call gets TOO_MANY_REQUESTS with the wait in seconds. If the shared store fails or times out, the call is allowed and the failure is logged (fail open), so a store outage removes the limit. The numbers are guesses.
- Proved by: `verify-rate-limit`, `verify-rate-limit-trpc`, `verify-rate-limit-upstash` and `verify-rate-limit-config`, using stubs and a fake clock. No real store is involved.
- Seen on the live site: the run-start limit refused a call and showed a wait in seconds (a manual check, not a test). Not proved: the general request limit and a store outage against the real Upstash service. The wiring in `trpc/context.ts` has no test. The order of the role check and the run counter was not tested by breaking it.

### Known gaps

- Optional Gemini fallback for agent steps, off unless `LLM_FALLBACK=gemini` and `GEMINI_API_KEY` are both set (`GEMINI_MODEL` is optional). It takes over only when the first model call of a step fails with a temporary error or a long rate limit. On Google's free tier, prompts and answers may be used to improve its products and may be read by people, so use it with demo data only. It is not set on the live site. A two-turn tool call through the app client was checked locally against the real Gemini API, with the first provider failure simulated. It has not been tried inside a workflow run.
- Development and the live site share one database.
- Rate limiting is on in production and allows calls if the store fails. Preview deployments have no Upstash settings, so they are not limited. API keys are not implemented.
- A run start or approval decision that was committed but whose event could not be sent is re-sent by a 10 minute sweeper (`verify-outbox`). The sweeper's re-send has not been seen on the live site. An approval event sent before the run has started waiting is not covered.
- The restricted database role is created by hand, not by a migration.
