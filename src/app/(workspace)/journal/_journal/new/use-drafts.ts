"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { JournalSaveQueue, type SaveState } from "@/lib/journal/save-queue";
import type { Entry, Checkin, JournalActions } from "./model";
export function useJournalDrafts(actions: JournalActions, extraDirty = false) {
  const [drafts, setDrafts] = useState<Record<string, Entry>>({}),
    [checkins, setCheckins] = useState<Record<string, Checkin>>({}),
    [states, setStates] = useState<SaveState[]>([]);
  const currentActions = useRef(actions);
  useEffect(() => {
    currentActions.current = actions;
  }, [actions]);
  const additionalDirty = useRef(extraDirty);
  useEffect(() => {
    additionalDirty.current = extraDirty;
  }, [extraDirty]);
  const entries = useRef(new Map<string, JournalSaveQueue<Entry>>()),
    checks = useRef(new Map<string, JournalSaveQueue<Checkin>>()),
    timers = useRef(new Map<string, ReturnType<typeof setTimeout>>()),
    cleanup = useRef<Array<() => void>>([]);
  const [localError, setLocalError] = useState("");
  const queues = () => [
    ...entries.current.values(),
    ...checks.current.values(),
  ];
  const dirty = useCallback(
    () =>
      additionalDirty.current ||
      [...entries.current.values(), ...checks.current.values()].some(
        (q) => q.snapshot().dirty,
      ),
    [],
  );
  const leave = useCallback(() => {
    const any = [...entries.current.values(), ...checks.current.values()].some(
      (q) => q.snapshot().dirty,
    );
    return (
      !(any || additionalDirty.current) ||
      window.confirm(
        "You have unsaved journal changes. Leave anyway? Unsaved drafts will be lost if this page closes.",
      )
    );
  }, []);
  useEffect(() => {
    const timerMap = timers.current,
      cleanups = cleanup.current;
    const before = (event: BeforeUnloadEvent) => {
      if (dirty()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const navigation = (event: Event) => {
      if (!leave()) event.preventDefault();
    };
    const links = (event: MouseEvent) => {
      const a = (event.target as Element).closest?.("a");
      if (
        !a?.href ||
        a.target === "_blank" ||
        a.hasAttribute("download") ||
        event.ctrlKey ||
        event.metaKey ||
        a.href === location.href
      )
        return;
      if (!leave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", before);
    window.addEventListener("ssc:before-navigation", navigation);
    document.addEventListener("click", links, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("ssc:before-navigation", navigation);
      document.removeEventListener("click", links, true);
      timerMap.forEach(clearTimeout);
      cleanups.forEach((fn) => fn());
    };
  }, [leave, dirty]);
  const watch = (q: JournalSaveQueue<Entry> | JournalSaveQueue<Checkin>) => {
    cleanup.current.push(
      q.subscribe(() =>
        setStates(
          [...entries.current.values(), ...checks.current.values()].map(
            (item) => item.snapshot(),
          ),
        ),
      ),
    );
  };
  const schedule = (
    id: string,
    q: JournalSaveQueue<Entry> | JournalSaveQueue<Checkin>,
  ) => {
    clearTimeout(timers.current.get(id));
    const state = q.snapshot();
    if (state.status === "conflict" || state.status === "error") return;
    timers.current.set(
      id,
      setTimeout(() => void q.flush(), 2000),
    );
  };
  const editEntry = (previous: Entry, next: Entry) => {
    const id = next.collectionId + ":" + next.date;
    let q = entries.current.get(id);
    if (!q) {
      q = new JournalSaveQueue(previous, previous.version, (content, version) =>
        currentActions.current.saveEntry({ ...content, version }),
      );
      entries.current.set(id, q);
      watch(q);
    }
    q.edit(next);
    setDrafts((old) => ({ ...old, [id]: next }));
    schedule(id, q);
  };
  const editCheckin = (previous: Checkin, next: Checkin) => {
    const id = "checkin:" + next.date;
    let q = checks.current.get(id);
    if (!q) {
      q = new JournalSaveQueue(previous, previous.version, (content, version) =>
        currentActions.current.saveCheckin({ ...content, version }),
      );
      checks.current.set(id, q);
      watch(q);
    }
    q.edit(next);
    setCheckins((old) => ({ ...old, [next.date]: next }));
    schedule(id, q);
  };
  const error = states.find((s) => s.error)?.error ?? localError;
  const status = states.some((s) => s.status === "conflict")
    ? "Conflict"
    : states.some((s) => s.status === "error")
      ? "Not saved"
      : states.some((s) => s.status === "saving")
        ? "Saving…"
        : states.some((s) => s.dirty)
          ? "Unsaved"
          : "Saved";
  const saveNow = () => {
    timers.current.forEach(clearTimeout);
    void Promise.all(queues().map((q) => q.flush()));
  };
  const conflict = states.some((state) => state.status === "conflict");
  const copyDrafts = async () => {
    const payload = {
      schema: "ssc-journal-drafts-v1",
      copiedAt: new Date().toISOString(),
      entries: [...entries.current.entries()]
        .filter(([, queue]) => queue.snapshot().dirty)
        .map(([id]) => ({ id, entry: drafts[id] }))
        .filter((item): item is { id: string; entry: Entry } => !!item.entry),
      checkins: [...checks.current.entries()]
        .filter(([, queue]) => queue.snapshot().dirty)
        .map(([id]) => ({ id, checkin: checkins[id.slice("checkin:".length)] }))
        .filter((item): item is { id: string; checkin: Checkin } => !!item.checkin),
    };
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      return true;
    } catch {
      setLocalError("Your draft could not be copied. Keep this page open and try again.");
      return false;
    }
  };
  return {
    drafts,
    checkins,
    editEntry,
    editCheckin,
    saveStatus: status,
    saveError: error,
    setSaveError: setLocalError,
    saveNow,
    conflict,
    copyDrafts,
    dirty: states.some((s) => s.dirty),
    leave,
  };
}
