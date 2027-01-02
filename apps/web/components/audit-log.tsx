"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/button";
import { controlClass, Field } from "@/components/field";
import { ListEmpty, ListError, ListSkeleton } from "@/components/list-states";
import { ListInlineError } from "@/components/list-inline-error";
import { listView } from "@/lib/list-view";
import { actionLabel, actorLabel, metadataSummary, resourceHref, resourceLabel } from "@/lib/audit-format";
import { friendlyMessage } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES } from "@/trpc/audit";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 25;

export function AuditLog() {
  const trpc = useTRPC();
  const [action, setAction] = useState("");
  const [resourceType, setResourceType] = useState("");

  const entries = useInfiniteQuery(
    trpc.audit.list.infiniteQueryOptions(
      {
        limit: PAGE_SIZE,
        ...(action ? { action: action as (typeof AUDIT_ACTIONS)[number] } : {}),
        ...(resourceType ? { resourceType: resourceType as (typeof AUDIT_RESOURCE_TYPES)[number] } : {})
      },
      { getNextPageParam: (lastPage) => lastPage.nextCursor }
    )
  );

  const filters = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Action">
        {({ id, describedBy, invalid }) => (
          <select
            id={id}
            aria-describedby={describedBy}
            className={controlClass(invalid)}
            value={action}
            onChange={(event) => setAction(event.target.value)}
          >
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((value) => (
              <option key={value} value={value}>
                {actionLabel(value)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Resource">
        {({ id, describedBy, invalid }) => (
          <select
            id={id}
            aria-describedby={describedBy}
            className={controlClass(invalid)}
            value={resourceType}
            onChange={(event) => setResourceType(event.target.value)}
          >
            <option value="">All resources</option>
            {AUDIT_RESOURCE_TYPES.map((value) => (
              <option key={value} value={value}>
                {resourceLabel(value)}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );

  let body: React.ReactNode;
  const view = listView({
    hasData: entries.data !== undefined,
    isError: entries.isError,
    isFetchNextPageError: entries.isFetchNextPageError,
    errorCode: entries.error?.data?.code
  });
  if (view === "pending") {
    body = <ListSkeleton />;
  } else if (view === "error" || !entries.data) {
    body = (
      <ListError
        title="Couldn't load the audit log."
        message={friendlyMessage(entries.error)}
        onRetry={() => entries.refetch()}
      />
    );
  } else {
    const items = entries.data.pages.flatMap((page) => page.items);
    const list =
      items.length === 0 ? (
        <ListEmpty title="No entries" hint="Nothing matches these filters yet." />
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-line border-y border-line">
            {items.map((entry) => {
              const href = resourceHref(entry.resourceType, entry.resourceId);
              const summary = metadataSummary(entry.metadata);
              return (
                <li key={entry.id} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_10rem_8rem]">
                  <div className="min-w-0">
                    <p className="font-medium">{actionLabel(entry.action)}</p>
                    <p className="truncate text-sm text-muted">
                      {resourceLabel(entry.resourceType)}{" "}
                      {href ? (
                        <Link href={href} className="underline">
                          {entry.resourceId.slice(0, 8)}
                        </Link>
                      ) : (
                        entry.resourceId.slice(0, 8)
                      )}
                      {summary ? ` · ${summary}` : ""}
                    </p>
                  </div>
                  <p className="text-sm text-muted">{actorLabel(entry.actorUserId, entry.isYou)}</p>
                  <time dateTime={entry.createdAt.toISOString()} className="text-sm text-muted">
                    {formatRelative(entry.createdAt)}
                  </time>
                </li>
              );
            })}
          </ul>
          {entries.hasNextPage && view === "ready" && (
            <Button variant="quiet" onClick={() => entries.fetchNextPage()} disabled={entries.isFetchingNextPage}>
              {entries.isFetchingNextPage ? "Loading" : "Load more"}
            </Button>
          )}
        </div>
      );
    body = (
      <div className="space-y-4">
        {list}
        {(view === "next-page-error" || view === "refresh-error") && (
          <ListInlineError
            message={friendlyMessage(entries.error)}
            retrying={entries.isFetching}
            onRetry={() => (view === "next-page-error" ? entries.fetchNextPage() : entries.refetch())}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {filters}
      {body}
    </div>
  );
}
