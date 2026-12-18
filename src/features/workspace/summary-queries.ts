import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type { SidebarSummary } from "@/features/workspace/sidebar-summary-types";

export type { SidebarSummary };

export const workspaceSummaryKeys = {
  all: ["workspace-sidebar-summary"] as const,
};

export const workspaceSummaryQueryOptions = queryOptions({
  queryKey: workspaceSummaryKeys.all,
  staleTime: 30_000,
  gcTime: 5 * 60_000,
  refetchOnReconnect: true,
  queryFn: ({ signal }) => api<SidebarSummary>("/api/workspace/sidebar-summary", { signal }),
});

export function invalidateWorkspaceSummary(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: workspaceSummaryKeys.all });
}
