"use client";
import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import {
  journalDayOptions,
  journalCollectionsOptions,
  journalCapsulesOptions,
  journalTimelineOptions,
  journalSummaryOptions,
  journalKeys,
} from "@/lib/queries/journal";
import type {
  JournalEntry,
  JournalCheckin,
  JournalCollection,
  CapsuleSummary,
  JournalTimeline as TimelineResponse,
  JournalContent,
} from "@/lib/journal/core";
import { useWorkspacePresentation } from "@/components/workspace-presentation";
import { JournalWorkspace } from "./workspace";
import {
  emptyEntry,
  type Entry,
  type Checkin,
  type JournalModel,
  type JournalActions,
  type Letter,
} from "./model";
import type { JournalView } from "./location";
const toEntry = (entry: JournalEntry): Entry => ({
  ...entry,
  title: entry.title ?? "",
  tags: entry.tags ?? [],
  prompt: entry.prompt?.text ?? null,
  collectionId: entry.collectionId ?? "personal",
});
export function JournalRouteV2({
  initialDate,
  today,
  initialCollectionId = "personal",
  initialView = "today",
}: {
  initialDate: string;
  today: string;
  initialCollectionId?: string;
  initialView?: JournalView;
}) {
  const client = useQueryClient();
  const [selection, setSelection] = useState({
      date: initialDate,
      collectionId: initialCollectionId,
    }),
    [filters, setFilters] = useState<Record<string, string>>({ limit: "50" }),
    [extra, setExtra] = useState<TimelineResponse["entries"]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [moreBusy, setMoreBusy] = useState(false),
    [actionError, setActionError] = useState("");
  const { setFocused } = useWorkspacePresentation();
  const day = useQuery(
    journalDayOptions(selection.date, selection.collectionId),
  );
  const collections = useQuery(journalCollectionsOptions());
  const capsules = useQuery(journalCapsulesOptions());
  const timeline = useQuery(journalTimelineOptions(filters));
  const summary30 = useQuery(journalSummaryOptions(30));
  const summary90 = useQuery(journalSummaryOptions(90));
  const prompts = useQuery({
    queryKey: [...journalKeys.all, "prompts"],
    queryFn: ({ signal }) =>
      api<{ prompts: { id: string; category: string; question: string }[] }>(
        "/api/journal/prompts?limit=50",
        { signal },
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const onSelectionChange = useCallback(
    (date: string, collectionId: string) =>
      setSelection((old) =>
        old.date === date && old.collectionId === collectionId
          ? old
          : { date, collectionId },
      ),
    [],
  );
  const onFilters = useCallback((input: Record<string, string>) => {
    const next = Object.fromEntries(
      Object.entries(input).filter(([, v]) => !!v),
    );
    setFilters((old) =>
      JSON.stringify(old) === JSON.stringify({ ...next, limit: "50" })
        ? old
        : { ...next, limit: "50" },
    );
    setExtra([]);
    setCursor(null);
  }, []);
  const allTimeline = useMemo(
    () => [...(timeline.data?.entries ?? []), ...extra],
    [timeline.data, extra],
  );
  // TanStack keeps the previous query result available while a new selection
  // is loading. Treat the day payload as authoritative only once its identity
  // matches the current date and collection; otherwise the editor must stay
  // read-only instead of briefly showing the previous day.
  const selectedDayReady =
    !!day.data &&
    !day.isError &&
    day.data.date === selection.date &&
    (day.data.collectionId ?? "personal") === selection.collectionId;
  const selectedTimeline = useMemo(() => {
    if (!selectedDayReady) return allTimeline;
    return allTimeline.filter(
      (entry) =>
        !(
          entry.date === selection.date &&
          (entry.collectionId ?? "personal") === selection.collectionId
        ),
    );
  }, [allTimeline, selectedDayReady, selection]);
  const entries = useMemo(() => {
    const result = new Map<string, Entry>();
    for (const e of selectedTimeline)
      result.set((e.collectionId ?? "personal") + ":" + e.date, toEntry(e));
    if (selectedDayReady && day.data?.entry)
      result.set(
        selection.collectionId + ":" + selection.date,
        toEntry(day.data.entry),
      );
    return [...result.values()];
  }, [day.data, selectedDayReady, selectedTimeline, selection]);
  const model: JournalModel = {
    collections: collections.data ?? [],
    entries,
    checkins: [
      ...new Map(
        [
          ...selectedTimeline.flatMap((e) =>
            selectedDayReady && e.date === selection.date
              ? []
              : e.checkin
                ? [{ ...e.checkin, date: e.date, version: 0 }]
                : [],
          ),
          ...(selectedDayReady && day.data?.checkin ? [day.data.checkin] : []),
        ].map((c) => [c.date, c as Checkin]),
      ).values(),
    ],
    letters: capsules.data ?? [],
    prompts: prompts.data?.prompts.map((p) => p.question) ?? [],
    summaryStatus: { 30: summary30.status, 90: summary90.status },
    lettersStatus: capsules.status,
    onRetry: () => {
      void client.invalidateQueries({ queryKey: journalKeys.all });
    },
    summaries: {
      ...(summary30.data ? { 30: summary30.data } : {}),
      ...(summary90.data ? { 90: summary90.data } : {}),
    },
  };
  const refresh = () => {
    void client.invalidateQueries({ queryKey: journalKeys.all });
  };
  const actions: JournalActions = {
    saveEntry: async (entry) => {
      const prompt = entry.prompt
        ? prompts.data?.prompts.find((p) => p.question === entry.prompt)
        : undefined;
      const snapshot = entry.prompt
        ? {
            text: entry.prompt,
            source: "library" as const,
            intentId: prompt?.id ?? "library",
          }
        : null;
      const content: JournalContent = {
        thoughts: entry.thoughts,
        title: entry.title,
        tags: entry.tags,
        answer: entry.answer,
        prompt: snapshot,
        mood: entry.mood as JournalContent["mood"],
        rating: entry.rating,
      };
      const result = await api<JournalEntry | null>("/api/journal", {
        method: "PUT",
        body: JSON.stringify({
          ...content,
          date: entry.date,
          collectionId: entry.collectionId,
          version: entry.version,
        }),
      });
      refresh();
      return result
        ? toEntry(result)
        : { ...emptyEntry(entry.date, entry.collectionId), version: 0 };
    },
    saveCheckin: async (checkin) => {
      const { date, version, mood, rating, energy, sleep, gratitude, factors } =
        checkin;
      const content = {
        date,
        version,
        mood,
        rating,
        energy,
        sleep,
        gratitude,
        factors,
      };
      const result = await api<JournalCheckin | null>("/api/journal/checkin", {
        method: "PUT",
        body: JSON.stringify(content),
      });
      refresh();
      return result ?? { ...checkin, version: 0 };
    },
    saveCollection: async (collection) => {
      const creating = collection.id === "new";
      const result = await api<JournalCollection>("/api/journal/collections", {
        method: creating ? "POST" : "PATCH",
        body: JSON.stringify(
          creating
            ? { name: collection.name, color: collection.color }
            : {
                id: collection.id,
                name: collection.name,
                color: collection.color,
                archived: collection.archived,
              },
        ),
      });
      refresh();
      return result;
    },
    sealLetter: async (letter) => {
      const result = await api<CapsuleSummary>("/api/journal/capsules", {
        method: "POST",
        body: JSON.stringify(letter),
      });
      refresh();
      return result;
    },
    openLetter: async (letter) => {
      const result = await api<Letter>("/api/journal/capsules", {
        method: "PUT",
        body: JSON.stringify({ id: letter.id }),
      });
      refresh();
      return { ...letter, ...result };
    },
  };
  const loadMore = async () => {
    const next = cursor ?? timeline.data?.nextCursor;
    if (!next || moreBusy) return;
    setMoreBusy(true);
    try {
      const result = await client.fetchQuery(
        journalTimelineOptions({ ...filters, cursor: next }),
      );
      setExtra((old) => [...old, ...result.entries]);
      setCursor(result.nextCursor ?? "");
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : "More entries could not load. Retry.",
      );
    } finally {
      setMoreBusy(false);
    }
  };
  const error = day.isError
    ? day.error instanceof Error
      ? day.error.message
      : "Your journal could not be opened."
    : collections.isError
      ? "Your collections could not be loaded. Retry."
      : actionError;
  return (
    <JournalWorkspace
      initialDate={initialDate}
      initialCollectionId={initialCollectionId}
      initialView={initialView}
      syncLocation
      today={today}
      model={model}
      actions={actions}
      onFocusChange={setFocused}
      onSelectionChange={onSelectionChange}
      loading={!selectedDayReady || collections.isPending || !!error}
      error={error}
      onRetry={() => {
        setActionError("");
        void day.refetch();
        void collections.refetch();
        void timeline.refetch();
      }}
      timeline={{
        entries: allTimeline.map(toEntry),
        loading: timeline.isFetching || moreBusy,
        nextCursor:
          cursor === null
            ? (timeline.data?.nextCursor ?? null)
            : cursor || null,
        onFilters,
        error: timeline.isError
          ? "Your timeline could not be loaded. Retry."
          : actionError,
        onRetry: () => {
          setActionError("");
          void timeline.refetch();
        },
        onLoadMore: () => void loadMore(),
      }}
    />
  );
}
