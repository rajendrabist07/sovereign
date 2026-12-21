import Link from "next/link";
import { BrandWordmark } from "@/components/brand-wordmark";
import { LIVE_CLAIMS, NEXT_ITEMS } from "@/lib/landing";

const SOURCE_URL = "https://github.com/rajendrabist07/sovereign";

export default function Home() {
  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-6">
      <header className="flex items-center justify-between py-6">
        <BrandWordmark href="/" />
        <nav aria-label="Account" className="flex items-center gap-5 text-sm">
          <a href={SOURCE_URL} className="text-muted hover:text-ink">
            Source
          </a>
          <Link href="/sign-in" className="text-muted hover:text-ink">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="py-16 sm:py-24">
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Workflow automation where every tenant stays isolated.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted">
            Define multi-step workflows, run them durably, and keep each
            organisation&rsquo;s data apart at the database layer, not just in
            application code.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-md bg-brand px-4 py-2 font-medium text-on-brand hover:opacity-90"
            >
              Open dashboard
            </Link>
            <Link
              href="/sign-up"
              className="rounded-md border border-line px-4 py-2 font-medium hover:bg-surface"
            >
              Create account
            </Link>
          </div>
        </section>

        <section aria-labelledby="live-heading" className="pb-16">
          <h2 id="live-heading" className="text-xl font-semibold tracking-tight">
            What works today
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {LIVE_CLAIMS.map((claim) => (
              <li
                key={claim.title}
                className="flex flex-col rounded-lg border border-line bg-surface p-5"
              >
                <h3 className="font-medium">{claim.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{claim.body}</p>
                <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-line pt-3 text-xs leading-5 text-muted">
                  <span className="font-medium text-ink">Checked by</span>
                  {claim.proofs.map((p) => (
                    <code
                      key={p.pkg + p.script}
                      className="whitespace-nowrap rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[0.6875rem]"
                    >
                      {p.script}
                    </code>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="next-heading" className="pb-20">
          <h2 id="next-heading" className="text-xl font-semibold tracking-tight">
            Building next
          </h2>
          <ul className="mt-4 space-y-2 text-muted">
            {NEXT_ITEMS.map((item) => (
              <li key={item} className="flex gap-3">
                <span
                  aria-hidden
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-pending"
                />
                {item}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-sm text-muted">
        <a
          href={SOURCE_URL}
          className="underline underline-offset-4 hover:text-ink"
        >
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}
