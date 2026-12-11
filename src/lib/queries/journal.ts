import { queryOptions } from "@tanstack/react-query";
import { api } from "../api-client";
import type {
  JournalDay,
  JournalSummary,
  JournalCollection,
  JournalTimeline,
  CapsuleSummary,
} from "../journal/core";
export const journalKeys = {
  all: ["journal"] as const,
  collections: ["journal", "collections"] as const,
  capsules: ["journal", "capsules"] as const,
  day: (date: string, collectionId = "personal") => ["journal", "day", date, collectionId] as const,
  summary: (range: number, collectionId?: string) =>
    ["journal", "summary", range, collectionId ?? "all"] as const,
};
export function journalDayOptions(date: string, collectionId = "personal") {
  return queryOptions({
    queryKey: journalKeys.day(date, collectionId),
    queryFn: ({ signal }) =>
      api<JournalDay>(
        "/api/journal?date=" + date + "&collectionId=" + encodeURIComponent(collectionId),
        { signal },
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
export function journalSummaryOptions(range: number, collectionId?: string) {
  return queryOptions({
    queryKey: journalKeys.summary(range, collectionId),
    queryFn: ({ signal }) =>
      api<JournalSummary>(
        "/api/journal?range=" +
          range +
          (collectionId ? "&collectionId=" + encodeURIComponent(collectionId) : ""),
        { signal },
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export function journalCollectionsOptions() {
  return queryOptions({
    queryKey: journalKeys.collections,
    queryFn: ({ signal }) => api<JournalCollection[]>("/api/journal/collections", { signal }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
export function journalCapsulesOptions() {
  return queryOptions({
    queryKey: journalKeys.capsules,
    queryFn: ({ signal }) => api<CapsuleSummary[]>("/api/journal/capsules", { signal }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
export function journalTimelineOptions(filters: Record<string, string> = {}) {
  const search = new URLSearchParams(filters).toString();
  return queryOptions({
    queryKey: [...journalKeys.all, "timeline", search],
    queryFn: ({ signal }) => api<JournalTimeline>("/api/journal/timeline?" + search, { signal }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
