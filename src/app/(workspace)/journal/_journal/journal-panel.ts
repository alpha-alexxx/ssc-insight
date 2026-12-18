/** Modal surfaces coordinated by the Journal workspace. */
export type JournalPanel =
  "calendar" | "books" | "create" | "checkin" | "resolve" | "privacy" | "compose" | "letter";

/** Unsaved future-me letter draft held outside the durable entry queue. */
export type JournalLetterDraft = {
  title: string;
  letter: string;
  opensOn: string;
};
