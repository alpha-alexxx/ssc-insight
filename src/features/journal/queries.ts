import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type {
  JournalDay,
  JournalFilters,
  JournalList,
  JournalOverview,
  JournalTrends,
  JournalActivity,
  JournalQuestion,
  JournalCollection,
  CapsuleSummary,
} from "@/features/journal/core";
const journalPolicy = { staleTime: 30_000, gcTime: 0, retry: false } as const;
export const journalKeys = {
  all: ["journal"] as const,
  overview: (date: string, collectionId: string) =>
    ["journal", "overview", date, collectionId] as const,
  activity: (month: string, date: string) => ["journal", "activity", month, date] as const,
  list: (filters: JournalFilters) => ["journal", "timeline", "list", filters] as const,
  trends: (range: number, through: string) => ["journal", "trends", through, range] as const,
  prompts: (offset: number) => ["journal", "prompts", offset] as const,
  collections: ["journal", "collections"] as const,
  capsules: ["journal", "capsules"] as const,
  day: (date: string, collectionId = "personal") => ["journal", "day", date, collectionId] as const,
};
export function journalDayOptions(date: string, collectionId = "personal") {
  return queryOptions({
    queryKey: journalKeys.day(date, collectionId),
    queryFn: ({ signal }) =>
      api<JournalDay>(
        "/api/journal?projection=writer&date=" +
          date +
          "&collectionId=" +
          encodeURIComponent(collectionId),
        { signal },
      ),
    ...journalPolicy,
  });
}
export function journalCollectionsOptions() {
  return queryOptions({
    queryKey: journalKeys.collections,
    queryFn: ({ signal }) => api<JournalCollection[]>("/api/journal/collections", { signal }),
    ...journalPolicy,
  });
}
export function journalCapsulesOptions() {
  return queryOptions({
    queryKey: journalKeys.capsules,
    queryFn: ({ signal }) => api<CapsuleSummary[]>("/api/journal/capsules", { signal }),
    ...journalPolicy,
  });
}
export function journalOverviewOptions(date: string, collectionId: string) {
  return queryOptions({
    ...journalPolicy,
    queryKey: journalKeys.overview(date, collectionId),
    queryFn: ({ signal }) =>
      api<JournalOverview>(
        "/api/journal?projection=overview&" + new URLSearchParams({ date, collectionId }),
        { signal },
      ),
  });
}
export function journalActivityOptions(month: string, date: string) {
  return queryOptions({
    ...journalPolicy,
    queryKey: journalKeys.activity(month, date),
    queryFn: ({ signal }) =>
      api<JournalActivity>(
        "/api/journal?projection=activity&" + new URLSearchParams({ date, month }),
        { signal },
      ),
  });
}
export function journalTrendsOptions(range: number, through: string) {
  return queryOptions({
    ...journalPolicy,
    queryKey: journalKeys.trends(range, through),
    queryFn: ({ signal }) =>
      api<JournalTrends>("/api/journal?projection=trends&range=" + range, { signal }),
  });
}
export function journalListOptions(filters: JournalFilters) {
  return infiniteQueryOptions({
    ...journalPolicy,
    queryKey: journalKeys.list(filters),
    initialPageParam: "",
    getNextPageParam: (last: JournalList) => last.nextCursor,
    queryFn: ({ signal, pageParam }) => {
      const params = new URLSearchParams({ projection: "list" });
      for (const [key, value] of Object.entries({ ...filters, cursor: pageParam }))
        if (value) params.set(key, value);
      return api<JournalList>("/api/journal/timeline?" + params, { signal });
    },
  });
}
export function journalPromptOptions(offset: number) {
  return queryOptions({
    ...journalPolicy,
    queryKey: journalKeys.prompts(offset),
    queryFn: async ({ signal }) => {
      const { prompts } = await api<{ prompts: { question: string; id: string }[] }>(
        "/api/journal/prompts?limit=1&offset=" + offset,
        { signal },
      );
      return prompts.map(({ question, id }): JournalQuestion => ({
        text: question,
        intentId: id,
        source: "library",
      }));
    },
  });
}
export function journalExcerptOptions(id: string) {
  return queryOptions({
    ...journalPolicy,
    queryKey: ["journal", "excerpt", id],
    queryFn: ({ signal }) =>
      api<{ excerpt: string }>(
        "/api/journal/timeline?projection=excerpt&id=" + encodeURIComponent(id),
        { signal },
      ),
  });
}
