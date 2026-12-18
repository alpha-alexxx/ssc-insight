import assert from "node:assert/strict";
import { test } from "node:test";
import { journalLocationHref, readJournalLocation } from "../src/features/journal/location";

test("journal links round-trip view, date and collection through browser history", () => {
  const today = "2026-12-09";
  const selection = { date: "2026-12-04", collectionId: "work", view: "timeline" as const };
  const href = journalLocationHref(
    "https://example.test/journal?scenario=review#journal",
    selection,
  );
  const restored = readJournalLocation(new URL(href, "https://example.test").search, today);
  assert.deepEqual(restored, selection);
  assert.match(href, /scenario=review/);
  assert.match(href, /#journal$/);
});

test("opening a daily entry removes the previous view and default collection from its link", () => {
  const href = journalLocationHref("https://example.test/journal?view=insights&collection=work", {
    date: "2026-12-09",
    collectionId: "personal",
    view: "today",
  });
  assert.equal(href, "/journal?date=2026-12-09");
});

test("invalid journal links resolve to a safe current day and default view", () => {
  for (const date of ["2027-01-01", "2026-02-30", "private"]) {
    assert.deepEqual(
      readJournalLocation(`?date=${date}&collection=../private&view=unknown`, "2026-12-09"),
      {
        date: "2026-12-09",
        collectionId: "personal",
        view: "today",
      },
    );
  }
});

test("undated journal opens overview while dated links open the diary", () => {
  const today = "2026-12-15";
  assert.equal(readJournalLocation("", today).view, "overview");
  assert.deepEqual(readJournalLocation("?date=2026-12-09&collection=work", today), {
    date: "2026-12-09",
    collectionId: "work",
    view: "today",
  });
});
