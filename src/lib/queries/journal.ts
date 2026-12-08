import { queryOptions } from "@tanstack/react-query";
import { api } from "../api-client";
import type { JournalDay, JournalSummary } from "../journal/core";
export const journalKeys = { all: ["journal"] as const, day: (date: string) => ["journal", "day", date] as const, summary: (range: number) => ["journal", "summary", range] as const };
export function journalDayOptions(date: string) {
  return queryOptions({ queryKey: journalKeys.day(date), queryFn: ({ signal }) => api<JournalDay>("/api/journal?date=" + date, { signal }), staleTime: 0, gcTime: 0, retry: false });
}
export function journalSummaryOptions(range: number) {
  return queryOptions({ queryKey: journalKeys.summary(range), queryFn: ({ signal }) => api<JournalSummary>("/api/journal?range=" + range, { signal }), staleTime: 0, gcTime: 0, retry: false });
}
