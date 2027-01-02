"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/button";
import { ListEmpty, ListError, ListSkeleton } from "@/components/list-states";
import { ListInlineError } from "@/components/list-inline-error";
import { listView } from "@/lib/list-view";
import { friendlyMessage } from "@/lib/errors";
import { RunRows } from "@/components/run-rows";
import { pollDelay, youngestActiveAge } from "@/lib/polling";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 10;

export function RunHistory() {
  const trpc = useTRPC();
  const runs = useInfiniteQuery({
    ...trpc.run.list.infiniteQueryOptions(
      { limit: PAGE_SIZE },
      { getNextPageParam: (lastPage) => lastPage.nextCursor }
    ),
    // Polling refetches every loaded page, so keep it to "something is in flight".
    refetchInterval: (query) =>
      pollDelay(
        query.state.data
          ? youngestActiveAge(query.state.data.pages.flatMap((page) => page.items))
          : null
      )
  });

  const view = listView({
    hasData: runs.data !== undefined,
    isError: runs.isError,
    isFetchNextPageError: runs.isFetchNextPageError,
    errorCode: runs.error?.data?.code
  });
  if (view === "pending") return <ListSkeleton />;
  if (view === "error" || !runs.data) {
    return (
      <ListError
        title="Couldn't load runs."
        message={friendlyMessage(runs.error)}
        onRetry={() => runs.refetch()}
      />
    );
  }

  const items = runs.data.pages.flatMap((page) => page.items);

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <ListEmpty title="No runs yet" hint="Start a workflow and its run shows up here." />
      ) : (
        <RunRows runs={items} />
      )}
      {(view === "next-page-error" || view === "refresh-error") && (
        <ListInlineError
          message={friendlyMessage(runs.error)}
          retrying={runs.isFetching}
          onRetry={() => (view === "next-page-error" ? runs.fetchNextPage() : runs.refetch())}
        />
      )}
      {runs.hasNextPage && view === "ready" && (
        <Button variant="quiet" onClick={() => runs.fetchNextPage()} disabled={runs.isFetchingNextPage}>
          {runs.isFetchingNextPage ? "Loading" : "Load more"}
        </Button>
      )}
    </div>
  );
}
