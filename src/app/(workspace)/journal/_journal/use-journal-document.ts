import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import {
  EMPTY_CHECKIN,
  EMPTY_JOURNAL,
  journalContentSchema,
  journalCheckinSchema,
  type JournalCheckin,
  type JournalCheckinContent,
  type JournalContent,
  type JournalDay,
  type JournalEntry,
  type JournalOverview,
} from "@/features/journal/core";
import { JournalSaveQueue } from "@/features/journal/save-queue";
import { journalDayOptions, journalKeys } from "@/features/journal/queries";

function useDraft<Value extends object>(
  initial: Value,
  version: number,
  write: (content: Value, version: number) => Promise<{ version: number } | null>,
) {
  const [queue, setQueue] = useState(() => new JournalSaveQueue(initial, version, write));
  const state = useSyncExternalStore(queue.subscribe, queue.snapshot, queue.snapshot);
  const [draft, setDraft] = useState<Value | null>(null);
  const [undo, remember] = useState<Value[]>([]);
  const value = draft ?? initial;
  useEffect(() => {
    if (state.status !== "unsaved") return;
    const timer = setTimeout(() => void queue.flush(), 2000);
    return () => clearTimeout(timer);
  }, [queue, state]);
  function apply(next: Value) {
    if (!draft) {
      const fresh = new JournalSaveQueue(initial, version, write);
      fresh.edit(next);
      setQueue(fresh);
    } else queue.edit(next);
    setDraft(next);
  }
  return {
    value,
    state,
    flush: queue.flush,
    undo,
    update(patch: Partial<Value>) {
      const keys = Object.keys(patch) as Array<keyof Value>;
      if (keys.every((key) => Object.is(value[key], patch[key]))) return;
      const next = { ...value, ...patch };
      remember((previous) => [...previous.slice(-19), value]);
      apply(next);
    },
    revert() {
      if (undo.length) {
        apply(undo[undo.length - 1]);
        remember(undo.slice(0, -1));
      }
    },
    reset(saved: Value, latestVersion: number, keep: boolean) {
      const fresh = new JournalSaveQueue(saved, latestVersion, write);
      if (keep) fresh.edit(value);
      else {
        setDraft(null);
        remember([]);
      }
      setQueue(fresh);
      return keep ? fresh.flush() : Promise.resolve(true);
    },
  };
}

function savedWriting(day?: JournalDay): JournalContent {
  if (!day?.entry) return EMPTY_JOURNAL;
  const content = journalContentSchema.strip().parse(day.entry);
  if (content.prompt === undefined && day.question) content.prompt = day.question;
  return content;
}

export function useDocument(
  date: string,
  collectionId: string,
  day: JournalDay | undefined,
  overview: JournalOverview | undefined,
) {
  const client = useQueryClient();
  const key = journalKeys.day(date, collectionId);
  function invalidate(scope: string) {
    void client.invalidateQueries({ queryKey: ["journal", scope], refetchType: "none" });
  }
  const writing = useDraft<JournalContent>(
    savedWriting(day),
    day?.entry?.version ?? 0,
    async (content, version) => {
      const result = await api<JournalEntry | null>("/api/journal", {
        method: "PUT",
        body: JSON.stringify({ ...content, date, collectionId, version }),
      });
      client.setQueryData<JournalDay>(key, (old) => (old ? { ...old, entry: result } : old));
      invalidate("timeline");
      invalidate("trends");
      invalidate("overview");
      invalidate("activity");
      return result;
    },
  );
  const checkin = day ? day.checkin : overview?.checkin;
  const daily = useDraft<JournalCheckinContent>(
    checkin ? journalCheckinSchema.strip().parse(checkin) : EMPTY_CHECKIN,
    checkin?.version ?? 0,
    async (content, version) => {
      const result = await api<JournalCheckin | null>("/api/journal/checkin", {
        method: "PUT",
        body: JSON.stringify({ ...content, date, version }),
      });
      client.setQueriesData<JournalDay>({ queryKey: ["journal", "day", date] }, (old) =>
        old ? { ...old, checkin: result } : old,
      );
      client.setQueriesData<JournalOverview>({ queryKey: ["journal", "overview", date] }, (old) =>
        old
          ? {
              ...old,
              checkin: result,
              recent: old.recent.map((row) =>
                row.date === date ? { ...row, mood: result?.mood ?? null } : row,
              ),
            }
          : old,
      );
      invalidate("timeline");
      invalidate("trends");
      return result;
    },
  );
  const states = [writing.state, daily.state];
  const status = (["conflict", "error", "saving", "unsaved", "saved"] as const).find((name) =>
    states.some((item) => item.status === name),
  )!;
  const [other, setOther] = useState<JournalDay>();
  const [problem, report] = useState("");
  async function compare() {
    report("");
    try {
      setOther(await client.fetchQuery({ ...journalDayOptions(date, collectionId), staleTime: 0 }));
    } catch {
      report("The saved version could not load. Your draft is still here.");
    }
  }
  const entryConflict = writing.state.status === "conflict";
  function resolve(keep: boolean) {
    if (!other) return;
    if (entryConflict) void writing.reset(savedWriting(other), other.entry?.version ?? 0, keep);
    else {
      client.setQueriesData<JournalOverview>({ queryKey: ["journal", "overview", date] }, (old) =>
        old ? { ...old, checkin: other.checkin ?? null } : old,
      );
      void daily.reset(
        other.checkin ? journalCheckinSchema.strip().parse(other.checkin) : EMPTY_CHECKIN,
        other.checkin?.version ?? 0,
        keep,
      );
    }
    invalidate("overview");
    invalidate("timeline");
    invalidate("trends");
    setOther(undefined);
  }
  const flushWriting = writing.flush,
    flushDaily = daily.flush;
  const flush = useCallback(
    async () => (await Promise.all([flushWriting(), flushDaily()])).every(Boolean),
    [flushWriting, flushDaily],
  );
  return {
    writing,
    daily,
    status,
    compare,
    resolve,
    other,
    entryConflict,
    problem,
    clearOther: () => setOther(undefined),
    dirty: states.some((item) => item.dirty),
    flush,
  };
}
