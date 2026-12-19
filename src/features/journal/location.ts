import { isIsoDate } from "@/platform/format";

export type JournalView = "overview" | "today" | "timeline" | "insights" | "letters";
export type JournalLocation = {
  date: string;
  collectionId: string;
  view: JournalView;
};

export function parseJournalView(value: string | null | undefined): JournalView {
  return value === "overview" || value === "timeline" || value === "insights" || value === "letters"
    ? value
    : "today";
}

export function readJournalLocation(search: string, today: string): JournalLocation {
  const params = new URLSearchParams(search);
  const date = params.get("date") ?? today;
  const collectionId = params.get("collection") ?? "personal";
  return {
    date: isIsoDate(date) && date <= today ? date : today,
    collectionId: /^[a-zA-Z0-9_-]{1,80}$/.test(collectionId) ? collectionId : "personal",
    view:
      !params.has("date") && !params.has("view")
        ? "overview"
        : parseJournalView(params.get("view")),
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

export function journalSectionHref(view: JournalView, current?: JournalLocation, today?: string) {
  if (!current || !today) return view === "overview" ? "/journal" : "/journal?view=" + view;
  return journalLocationHref("https://workspace.invalid/journal", {
    ...current,
    view,
    date: view === "today" ? today : current.date,
  });
}
