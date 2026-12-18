import { queryOptions } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type { PlanItemView, PlanView } from "@/features/plans/domain";

/**
 * User-plan domain: every plan the signed-in account owns, with its items.
 * One cache entry per account — the calendar, the /plans workspace and the
 * import dialog all read it, so a completion tick lands everywhere at once.
 */

/** Mutable item fields (a patch, never a replace). */
export type PlanItemPatchInput = Partial<
  Pick<
    PlanItemView,
    | "date"
    | "startMinute"
    | "durationMinutes"
    | "title"
    | "kind"
    | "subject"
    | "url"
    | "notes"
    | "completed"
  >
>;

/** One row as the API accepts it (server assigns id, planId and position). */
export type PlanItemCreateInput = {
  date: string;
  startMinute?: number | null;
  durationMinutes?: number | null;
  title: string;
  kind?: PlanItemView["kind"];
  subject?: PlanItemView["subject"];
  url?: string | null;
  notes?: string | null;
  completed?: boolean;
};

export type PlanCreateRequest = {
  title: string;
  notes?: string | null;
  sourceLabel?: string | null;
  items: PlanItemCreateInput[];
};

export const planCollectionKeys = {
  all: ["plans"] as const,
  current: () => [...planCollectionKeys.all, "current"] as const,
};

export const plansQueryOptions = queryOptions({
  queryKey: planCollectionKeys.current(),
  // Writes patch the cache optimistically and only refetch on failure, so this
  // only guards against a pointless refetch on a shell remount.
  staleTime: 10 * 60_000,
  queryFn: ({ signal }) => api<PlanView[]>("/api/plans", { signal }),
});

export function createPlanRequest(input: PlanCreateRequest) {
  return api<PlanView>("/api/plans", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function appendPlanItemsRequest(planId: string, items: PlanItemCreateInput[]) {
  return api<PlanView>(`/api/plans/${planId}/items`, {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export function updatePlanRequest(
  planId: string,
  patch: { title?: string; notes?: string | null },
) {
  return api<PlanView>(`/api/plans/${planId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deletePlanRequest(planId: string) {
  return api<{ id: string }>(`/api/plans/${planId}`, { method: "DELETE" });
}

export function updatePlanItemRequest(planId: string, itemId: string, patch: PlanItemPatchInput) {
  return api<PlanItemView>(`/api/plans/${planId}/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deletePlanItemRequest(planId: string, itemId: string) {
  return api<{ id: string }>(`/api/plans/${planId}/items/${itemId}`, {
    method: "DELETE",
  });
}
