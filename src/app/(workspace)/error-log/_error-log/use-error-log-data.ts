"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import {
  errorLogSearchParams,
  type ErrorLogItem,
  type ErrorLogListParams,
  type ErrorLogPageResult,
  type ErrorLogStats,
} from "@/platform/error-log-core";
import { errorLogKeys } from "@/features/diagnostics/queries";

/**
 * Error-log data hooks.
 *
 * The list polls every 30 s while the surface is mounted (the "live" feed the
 * plan asks for) and keeps the previous page while the next one loads, so
 * paging and filtering never flash a skeleton. Every mutation invalidates the
 * list and the stats so a resolve changes both the row and the summary strip.
 */

const POLL_INTERVAL_MS = 30_000;

export function useErrorLogPage(params: ErrorLogListParams, enabled = true) {
  return useQuery({
    queryKey: errorLogKeys.list(params),
    queryFn: async () => {
      const search = errorLogSearchParams(params);
      return api<ErrorLogPageResult>(`/api/error-log?${search.toString()}`);
    },
    enabled,
    placeholderData: (previous) => previous,
    refetchInterval: POLL_INTERVAL_MS,
    // A log surface is read-only until the user acts; a brief error should not
    // replace the table it is showing.
    retry: 1,
  });
}

export function useErrorLogStats(userId: string | undefined) {
  return useQuery({
    queryKey: errorLogKeys.stats(userId ?? ""),
    queryFn: async () => api<ErrorLogStats>("/api/error-log/stats"),
    enabled: !!userId,
    refetchInterval: POLL_INTERVAL_MS,
    retry: 1,
  });
}

export function useErrorLogDetail(id: string | null) {
  return useQuery({
    queryKey: errorLogKeys.detail(id ?? ""),
    queryFn: async () => api<ErrorLogItem>(`/api/error-log/${id}`),
    enabled: !!id,
    retry: 1,
  });
}

export function useResolveError() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api<ErrorLogItem>(`/api/error-log/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ resolved }),
      }),
    onSuccess: (updated, { id }) => {
      queryClient.setQueryData(errorLogKeys.detail(id), updated);
      void queryClient.invalidateQueries({ queryKey: errorLogKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: [...errorLogKeys.all, "stats"],
      });
    },
  });
}

export function useDeleteError() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ success: true }>(`/api/error-log/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: errorLogKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: errorLogKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: [...errorLogKeys.all, "stats"],
      });
    },
  });
}

export function useBulkResolveErrors() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      // Sequential, not a burst: each write is rate-limited like any other.
      for (const id of ids) {
        await api(`/api/error-log/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ resolved: true }),
        });
      }
      return ids;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: errorLogKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: [...errorLogKeys.all, "stats"],
      });
    },
  });
}
