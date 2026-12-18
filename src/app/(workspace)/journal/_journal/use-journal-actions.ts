import { useQueryClient } from "@tanstack/react-query";
import { useState, type Dispatch, type SetStateAction } from "react";
import { api } from "@/platform/http/browser-api-client";
import {
  emptyJournalFilters,
  type CapsuleSummary,
  type JournalCollection,
  type JournalFilters,
} from "@/features/journal/core";
import type { JournalLocation } from "@/features/journal/location";
import { journalKeys } from "@/features/journal/queries";
import type { JournalLetterDraft, JournalPanel } from "./journal-panel";

type JournalActionInput = {
  books: JournalCollection[];
  collectionId: string;
  date: string;
  today: string;
  letter: JournalLetterDraft;
  dirty: boolean;
  flush: () => Promise<boolean>;
  show: (panel: JournalPanel | null) => void;
  transition: (next: JournalLocation, push?: boolean) => void;
  setLetter: Dispatch<SetStateAction<JournalLetterDraft | null>>;
  setOpened: Dispatch<SetStateAction<{ title: string; letter: string }>>;
  setFilters: Dispatch<SetStateAction<JournalFilters>>;
};

/**
 * Journal commands that update collections and future-me letters.
 *
 * Collection operations flush unsaved entry edits first. Letter writes merge
 * into the owning Query cache immediately so the UI reflects the committed
 * server state without a full refetch.
 */
export function useJournalActions({
  books,
  collectionId,
  date,
  today,
  letter,
  dirty,
  flush,
  show,
  transition,
  setLetter,
  setOpened,
  setFilters,
}: JournalActionInput) {
  const client = useQueryClient();
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);

  async function perform(action: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    notify("");
    try {
      await action();
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveBook(item: JournalCollection) {
    const exists = books.some((current) => current.id === item.id);
    return perform(async () => {
      if (dirty && !(await flush())) {
        show(null);
        return;
      }
      const { id, name, color, archived } = item;
      const saved = await api<JournalCollection>("/api/journal/collections", {
        method: exists ? "PATCH" : "POST",
        body: JSON.stringify(exists ? { id, name, color, archived } : { name, color }),
      });
      client.setQueryData(
        journalKeys.collections,
        exists ? books.map((current) => (current.id === id ? saved : current)) : [...books, saved],
      );
      if (!exists || archived !== books.find((current) => current.id === id)?.archived) {
        for (const group of ["overview", "timeline", "activity", "trends"])
          void client.invalidateQueries({ queryKey: ["journal", group], refetchType: "none" });
        setFilters(emptyJournalFilters);
      }
      if (!exists || (archived && id === collectionId))
        transition({ date, collectionId: archived ? "personal" : saved.id, view: "overview" });
      else show("books");
    });
  }

  async function seal() {
    await perform(async () => {
      const saved = await api<CapsuleSummary>("/api/journal/capsules", {
        method: "POST",
        body: JSON.stringify({ ...letter, date: today, title: letter.title.trim() }),
      });
      client.setQueryData<CapsuleSummary[]>(journalKeys.capsules, (old) =>
        [...(old ?? []), saved].sort((first, second) =>
          first.opensOn.localeCompare(second.opensOn),
        ),
      );
      setLetter(null);
      show(null);
    });
  }

  async function openLetter(item: CapsuleSummary) {
    if (item.opensOn > today) return;
    await perform(async () => {
      const result = await api<{ letter: string }>("/api/journal/capsules", {
        method: "PUT",
        body: JSON.stringify({ id: item.id }),
      });
      client.setQueryData<CapsuleSummary[]>(journalKeys.capsules, (old) =>
        old?.map((current) => (current.id === item.id ? { ...current, opened: true } : current)),
      );
      setOpened({ title: item.title || "To my future self", letter: result.letter });
      show("letter");
    });
  }

  return { notice, notify, busy, perform, saveBook, seal, openLetter };
}
