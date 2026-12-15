import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL,
  TODAY,
  activity,
  entryKey,
  envelopeStore,
  sample,
  searchEntries,
  shiftDay,
  shiftMonth,
  summary,
  week,
} from "../scripts/journal-preview/sample";

test("review uses the IST day, prevents future entries and aggregates distinct days", () => {
  const { entries } = sample();
  assert.equal(week(TODAY)[0], "2026-12-14");
  assert.equal(shiftMonth("2026-01-31", -1), "2025-12-01");
  assert.throws(() => entryKey(shiftDay(TODAY, 1), "personal"));
  assert.notEqual(entryKey(TODAY, "personal"), entryKey(TODAY, "study"));
  assert.equal(activity(entries).streak, 5);
  assert.equal(activity(entries.slice(1)).streak, 4);
  assert.equal(activity(entries).counts.get("2026-12-13"), 2);
  assert.equal(activity([]).streak, 0);
});

test("tag-only search hits survive a combined collection and mood filter", () => {
  const { entries, checkins } = sample();
  const filters = {
    ...ALL,
    text: "SMALL WINS",
    tag: "small wins",
    collection: "personal",
    mood: "happy",
  };
  assert.equal(searchEntries(entries, checkins, filters)[0].date, TODAY);
  assert.equal(searchEntries(entries, checkins, { ...filters, tag: "revision" }).length, 0);
});

test("rating zero counts, missing ratings stay absent and small groups stay hidden", () => {
  const { entries, checkins } = sample();
  const days = checkins.slice(0, 2).map((item, index) => ({ ...item, rating: index ? null : 0 }));
  const totals = summary(entries, days, 30);
  assert.equal(totals.average, 0);
  assert.equal(totals.ratedDays, 1);
  assert.equal(totals.factors.length, 0);
  assert.equal(summary([], [], 90).average, null);
  assert.ok(summary(entries, checkins, 90).dates > totals.dates);
});

test("letter lists expose only metadata and the opening date is enforced", () => {
  const store = envelopeStore(false);
  const [due, future] = store.summaries();
  assert.equal("letter" in due, false);
  assert.equal(store.open(future.id), null);
  assert.equal(store.open("unknown"), null);
  assert.ok(store.open(due.id));
  assert.throws(() => store.seal("hello", "letter", TODAY));
  store.seal("hello", "letter", shiftDay(TODAY, 1));
  assert.equal(store.summaries().length, 3);
  assert.equal(store.open(store.summaries()[1].id), null);
});
