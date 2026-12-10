"use client";
import { useState } from "react";
import { ApiError } from "@/lib/api-client";
import { JournalWorkspace } from "./workspace";
import type { JournalModel, JournalActions } from "./model";
const prompts = [
  "What gave you a little energy today?",
  "What is one thing you are learning about yourself?",
  "What would make tomorrow feel a little lighter?",
  "Which small moment would you like to remember?",
  "What did you give yourself permission to do today?",
];
const initial: JournalModel = {
  collections: [
    {
      id: "personal",
      name: "Personal",
      color: "#536C8A",
      builtIn: true,
      archived: false,
    },
    {
      id: "work",
      name: "Work",
      color: "#5C6069",
      builtIn: true,
      archived: false,
    },
    {
      id: "gratitude",
      name: "Gratitude",
      color: "#65805B",
      builtIn: true,
      archived: false,
    },
  ],
  entries: [
    {
      id: "sample1",
      date: "2026-12-08",
      collectionId: "personal",
      title: "Finding a little more room",
      thoughts:
        "The morning went slowly, and I let it.\n\nI worked through the questions I had been putting off. The useful part wasn’t getting everything right. It was seeing exactly where I was guessing.\n\n**Something to remember:** a short walk made the afternoon feel different.",
      answer: "",
      tags: ["reflection", "study"],
      mood: null,
      rating: null,
      prompt: null,
      version: 1,
    },
    {
      id: "sample2",
      date: "2026-12-06",
      collectionId: "gratitude",
      title: "An ordinary Sunday",
      thoughts:
        "Tea with a friend. A chapter finished. The light coming through the window at four.\n\nSmall things, but they count.",
      answer: "",
      tags: ["small-things"],
      mood: null,
      rating: null,
      prompt: null,
      version: 1,
    },
  ],
  checkins: [
    {
      date: "2026-12-08",
      version: 1,
      mood: "calm",
      rating: 7,
      energy: "steady",
      sleep: 7.5,
      gratitude: "An unhurried conversation",
      factors: ["Learning", "Friends"],
    },
    {
      date: "2026-12-06",
      version: 1,
      mood: "happy",
      rating: 8,
      energy: "high",
      sleep: 8,
      gratitude: "A quiet afternoon",
      factors: ["Rest"],
    },
  ],
  letters: [],
  prompts,
};
export function JournalPreview({
  onFocusChange,
}: {
  onFocusChange?: (v: boolean) => void;
}) {
  const [model, setModel] = useState(() => {
    const scenario =
      typeof location === "undefined"
        ? ""
        : new URLSearchParams(location.search).get("scenario");
    if (scenario === "empty") return { ...initial, entries: [], checkins: [] };
    if (scenario === "filled" || scenario === "letter-due")
      return {
        ...initial,
        entries: [
          ...initial.entries,
          { ...initial.entries[0], id: "today", date: "2026-12-09" },
        ],
        checkins: [
          ...initial.checkins,
          { ...initial.checkins[0], date: "2026-12-09" },
        ],
        letters: [
          {
            id: "sealed-demo",
            date: "2026-11-09",
            opensOn: scenario === "letter-due" ? "2026-12-09" : "2027-01-01",
            title: "Remember where you began",
            letter:
              "You do not need to have everything figured out. Keep making room for the small things.",
            opened: false,
          },
        ],
      };
    return initial;
  });
  const scenario =
    typeof location === "undefined"
      ? ""
      : new URLSearchParams(location.search).get("scenario");
  const actions: JournalActions = {
    saveEntry: async (entry) => {
      if (scenario === "save-error") throw new Error("Preview save failure");
      if (scenario === "conflict")
        throw new ApiError("Preview version conflict", 409, "CONFLICT");
      const next = { ...entry, version: entry.version + 1 };
      setModel((m) => ({
        ...m,
        entries: [
          ...m.entries.filter(
            (e) =>
              e.date !== entry.date || e.collectionId !== entry.collectionId,
          ),
          next,
        ],
      }));
      return next;
    },
    saveCheckin: async (checkin) => {
      if (scenario === "save-error") throw new Error("Preview save failure");
      if (scenario === "conflict")
        throw new ApiError("Preview version conflict", 409, "CONFLICT");
      const next = { ...checkin, version: checkin.version + 1 };
      setModel((m) => ({
        ...m,
        checkins: [...m.checkins.filter((c) => c.date !== checkin.date), next],
      }));
      return next;
    },
    saveCollection: async (collection) => {
      const next = {
        ...collection,
        id: collection.id === "new" ? crypto.randomUUID() : collection.id,
      };
      setModel((m) => ({
        ...m,
        collections: [...m.collections.filter((c) => c.id !== next.id), next],
      }));
      return next;
    },
    sealLetter: async (letter) => {
      const next = { ...letter, id: crypto.randomUUID(), opened: false };
      setModel((m) => ({ ...m, letters: [...m.letters, next] }));
      return next;
    },
    openLetter: async (letter) => {
      const next = { ...letter, opened: true };
      setModel((m) => ({
        ...m,
        letters: m.letters.map((l) => (l.id === next.id ? next : l)),
      }));
      return next;
    },
  };
  return (
    <JournalWorkspace
      model={model}
      actions={actions}
      today="2026-12-09"
      onFocusChange={onFocusChange}
      loading={scenario === "loading"}
      error={
        scenario === "error"
          ? "Your journal could not be opened. Please retry."
          : undefined
      }
      onRetry={() => (location.search = "")}
    />
  );
}
