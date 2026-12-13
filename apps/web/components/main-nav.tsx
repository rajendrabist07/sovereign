"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { roleAtLeast } from "@sovereign/shared";
import { useTRPC } from "@/trpc/client";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/workflows", label: "Workflows" },
  { href: "/runs", label: "Runs" },
  { href: "/approvals", label: "Approvals" }
] as const;

/** Shown to admins only. A convenience: the server refuses everyone else anyway. */
const ADMIN_LINKS = [{ href: "/audit", label: "Audit log" }] as const;

export function MainNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const trpc = useTRPC();
  const me = useQuery(trpc.me.queryOptions());
  const links: ReadonlyArray<{ href: string; label: string }> =
    me.data && roleAtLeast(me.data.role, "ADMIN") ? [...LINKS, ...ADMIN_LINKS] : LINKS;
  return (
    <nav aria-label="Main" className={className}>
      {links.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "block rounded-md px-3 py-2 text-sm",
              active ? "bg-paper font-medium text-ink" : "text-muted hover:text-ink"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
