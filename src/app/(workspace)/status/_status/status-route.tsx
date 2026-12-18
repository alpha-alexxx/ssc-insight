"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import { statusKeys } from "@/features/status/queries";
import type { StatusHistoryPayload, SweepResult } from "@/features/status/contracts";
import { StatusView } from "./status-view";

/**
 * The `/status` client host.
 *
 * Two queries and no effects that set state:
 *
 *  - **history** arrives already hydrated from the Server Component, so the
 *    first paint carries the real bars.
 *  - **sweep** is a query rather than a mutation on purpose. Opening the page
 *    *is* the check, and `useQuery` fetches on mount without an effect. "Check
 *    now" is `refetch()`, so there is exactly one code path that runs a sweep.
 *
 * The sweep is cached server-side for 30 s per account, so a remount or a fast
 * double-click cannot drain the caller's read-token burst.
 */
export function StatusRoute({ userId }: { userId: string }) {
  const queryClient = useQueryClient();

  const history = useQuery({
    queryKey: statusKeys.history(userId),
    queryFn: () => api<StatusHistoryPayload>("/api/status/history"),
    staleTime: 30_000,
  });

  const check = useQuery({
    queryKey: statusKeys.check(userId),
    queryFn: () => api<SweepResult>("/api/status/check"),
    staleTime: 30_000,
    // A failed round is worth retrying by hand, not in a loop that spends more
    // of the caller's tokens.
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Storage just changed today's aggregate; pull the bars again rather than
  // leaving a green bar standing over a sweep that just failed.
  useEffect(() => {
    if (!check.dataUpdatedAt) return;
    void queryClient.invalidateQueries({ queryKey: statusKeys.history(userId) });
  }, [check.dataUpdatedAt, queryClient, userId]);

  return (
    <StatusView
      history={history.data}
      historyLoading={history.isPending}
      historyError={history.error}
      onRetryHistory={() => void history.refetch()}
      report={check.data}
      sweepRunning={check.isFetching}
      sweepError={check.error}
      onCheck={() => void check.refetch()}
    />
  );
}
