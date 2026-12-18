import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { journalTrends, type JournalFilters } from "@/features/journal/core";
import type { JournalView } from "@/features/journal/location";
import {
  journalActivityOptions,
  journalCapsulesOptions,
  journalCollectionsOptions,
  journalDayOptions,
  journalKeys,
  journalListOptions,
  journalOverviewOptions,
  journalPromptOptions,
  journalTrendsOptions,
} from "@/features/journal/queries";
import type { JournalPanel } from "./journal-panel";

type JournalQueryInput = {
  date: string;
  collectionId: string;
  view: JournalView;
  month: string;
  panel: JournalPanel | null;
  applied: JournalFilters;
  range: number;
  today: string;
  promptOffset: number;
};

/**
 * Server-owned Journal reads for the active route state.
 *
 * Each query is enabled only for views that display it, and the 30-day trend
 * view derives from a fresh 90-day cache entry when one is available.
 */
export function useJournalQueries({
  date,
  collectionId,
  view,
  month,
  panel,
  applied,
  range,
  today,
  promptOffset,
}: JournalQueryInput) {
  const client = useQueryClient();
  const collections = useQuery(journalCollectionsOptions());
  const overview = useQuery({
    ...journalOverviewOptions(date, collectionId),
    enabled: view === "overview",
  });
  const activity = useQuery({
    ...journalActivityOptions(month, date),
    enabled: view === "overview" || view === "insights" || panel === "calendar",
  });
  const prompts = useQuery({
    ...journalPromptOptions(promptOffset),
    enabled: view === "overview" || view === "today",
  });
  const day = useQuery({ ...journalDayOptions(date, collectionId), enabled: view === "today" });
  const capsules = useQuery({ ...journalCapsulesOptions(), enabled: view === "letters" });
  const timeline = useInfiniteQuery({
    ...journalListOptions(applied),
    enabled: view === "timeline",
  });
  const long = useQuery({
    ...journalTrendsOptions(90, today),
    enabled: view === "insights" && range === 90,
  });
  const cachedRange = client.getQueryCache().find({ queryKey: journalKeys.trends(90, today) });
  const reuse =
    long.data?.through === today && cachedRange && !cachedRange.isStaleByTime(30000) && long.data;
  const short = useQuery({
    ...journalTrendsOptions(30, today),
    enabled: view === "insights" && range === 30 && !reuse,
  });
  const trends = range === 90 ? long.data : reuse ? journalTrends(today, 30, reuse) : short.data;
  const stats = range === 90 ? long : short;
  const books = collections.data ?? [];
  const book = books.find((item) => item.id === collectionId);
  const counts = new Map(activity.data?.map((item) => [item.date, item.entries]));
  const ready = day.data?.date === date && (day.data?.collectionId ?? "personal") === collectionId;

  return {
    collections,
    overview,
    activity,
    prompts,
    day,
    capsules,
    timeline,
    trends,
    stats,
    books,
    book,
    counts,
    ready,
  };
}
