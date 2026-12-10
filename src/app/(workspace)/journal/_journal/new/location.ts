import { isIsoDate } from "@/lib/format";

export type JournalView = "today" | "timeline" | "insights" | "letters";
export type JournalLocation = {
  date: string;
  collectionId: string;
  view: JournalView;
};

export function parseJournalView(value: string | null | undefined): JournalView {
  return value === "timeline" || value === "insights" || value === "letters"
    ? value
    : "today";
}

export function readJournalLocation(search: string, today: string): JournalLocation {
  const params = new URLSearchParams(search);
  const date = params.get("date") ?? today;
  const collectionId = params.get("collection") ?? "personal";
  return {
    date: isIsoDate(date) && date <= today ? date : today,
    collectionId: /^[a-zA-Z0-9_-]{1,80}$/.test(collectionId)
      ? collectionId
      : "personal",
    view: parseJournalView(params.get("view")),
  };
}

export function journalLocationHref(href: string, selection: JournalLocation): string {
  const url = new URL(href);
  url.searchParams.set("date", selection.date);
  if (selection.collectionId === "personal") url.searchParams.delete("collection");
  else url.searchParams.set("collection", selection.collectionId);
  if (selection.view === "today") url.searchParams.delete("view");
  else url.searchParams.set("view", selection.view);
  return url.pathname + url.search + url.hash;
}
