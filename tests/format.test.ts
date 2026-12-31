import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isIsoDate,
  istDateKey,
  istNowMinute,
  longDate,
  shortDate,
  timeOfDayLabel,
  timeOfDayShort,
} from "../src/platform/format";

test("IST attempt date is stable across UTC midnight", () => {
  assert.equal(istDateKey("2026-10-23T18:30:00.000Z"), "2026-10-24");
  assert.equal(istDateKey("2026-10-24T18:29:59.999Z"), "2026-10-24");
  assert.equal(istDateKey("2026-10-24T18:30:00.000Z"), "2026-10-25");
  assert.equal(istDateKey("2026-10-24"), "2026-10-24");
});

test("invalid legacy dates render safely without inventing a date", () => {
  assert.equal(istDateKey("not-a-date"), "");
  assert.equal(shortDate("not-a-date"), "—");
  assert.equal(longDate("not-a-date"), "—");
});

test("the IST clock reads minutes after IST midnight across the UTC day", () => {
  assert.equal(istNowMinute("2026-11-04T00:00:00+05:30"), 0);
  assert.equal(istNowMinute("2026-11-04T09:30:00+05:30"), 570);
  assert.equal(istNowMinute("2026-11-04T18:29:00Z"), 1_439);
  assert.equal(istNowMinute("2026-11-04T18:30:00Z"), 0);
  assert.equal(istNowMinute("2026-11-04T12:00:00+05:30"), 720);
  assert.equal(istNowMinute(new Date("2026-11-04T00:00:00Z")), 330);
  assert.ok(Number.isNaN(istNowMinute("not-a-date")));
});

test("ISO date validation rejects datetime strings and impossible dates", () => {
  assert.equal(isIsoDate("2026-10-27"), true);
  assert.equal(isIsoDate("2026-10-27T00:00:00Z"), false);
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(isIsoDate("2026-02-28"), true);
  assert.equal(isIsoDate("27-10-2026"), false);
});
test("time-of-day labels read a plan item's minute offset", () => {
  assert.equal(timeOfDayShort(0), "00:00");
  assert.equal(timeOfDayShort(570), "09:30");
  assert.equal(timeOfDayShort(1_439), "23:59");
  assert.equal(timeOfDayLabel(0), "12:00 AM");
  assert.equal(timeOfDayLabel(570), "09:30 AM");
  assert.equal(timeOfDayLabel(720), "12:00 PM");
  assert.equal(timeOfDayLabel(1_439), "11:59 PM");
  // Missing, non-finite and out-of-range values degrade to an empty label
  // rather than inventing a time.
  assert.equal(timeOfDayShort(null), "");
  assert.equal(timeOfDayShort(undefined), "");
  assert.equal(timeOfDayShort(Number.NaN), "");
  assert.equal(timeOfDayLabel(-30), "12:00 AM");
  assert.equal(timeOfDayLabel(5_000), "11:59 PM");
});
