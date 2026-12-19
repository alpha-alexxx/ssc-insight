import assert from "node:assert/strict";
import { test } from "node:test";
import { describeDeadline } from "../src/platform/deadline-descriptor";

test("deadline wording follows the Asia/Kolkata date key", () => {
  const today = "2026-12-17";
  assert.deepEqual(describeDeadline("2026-12-15", today), {
    label: "Overdue by 2 days",
    tone: "warning",
    days: -2,
  });
  assert.equal(describeDeadline("2026-12-16", today)?.label, "Overdue by 1 day");
  assert.equal(describeDeadline(today, today)?.label, "Due today");
  assert.equal(describeDeadline("2026-12-18", today)?.label, "Due tomorrow");
  assert.deepEqual(describeDeadline("2026-12-20", today), {
    label: "Due in 3 days",
    tone: "primary",
    days: 3,
  });
  assert.equal(describeDeadline("2026-12-24", today)?.tone, "neutral");
  assert.equal(describeDeadline(null, today), null);
});

test("midnight rolls one IST calendar day without changing timezone", () => {
  assert.equal(describeDeadline("2026-12-17", "2026-12-16")?.label, "Due tomorrow");
  assert.equal(describeDeadline("2026-12-17", "2026-12-18")?.label, "Overdue by 1 day");
});
