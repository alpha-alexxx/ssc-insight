import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canSweep,
  deleteAfterFor,
  hoursUntil,
  quotaDecision,
  shouldPromote,
  type CloudFileLifecycle,
} from "../src/features/storage/lifecycle-core";

/**
 * The retention contract, which is the part of this feature a user can be
 * surprised by: a timetable that vanishes too early breaks an import, and a
 * screenshot that vanishes at all breaks a chat.
 */

const NOW = new Date("2026-12-02T10:00:00.000Z");

function file(over: Partial<CloudFileLifecycle> = {}): CloudFileLifecycle {
  return {
    source: "schedule",
    deleteAfter: new Date(NOW.getTime() - 1),
    extractionState: "extracted",
    deletedAt: null,
    ...over,
  };
}

test("new chat and schedule inputs expire after one day; kept library files do not", () => {
  const expiration = NOW.getTime() + 24 * 60 * 60 * 1000;
  assert.equal(deleteAfterFor("chat", NOW)?.getTime(), expiration);
  assert.equal(deleteAfterFor("schedule", NOW)?.getTime(), expiration);
  assert.equal(deleteAfterFor("library", NOW), null);
});

test("a due, extracted, untrashed schedule document is swept", () => {
  assert.equal(canSweep(file(), NOW), true);
});

test("a pending extraction is protected only for its grace window", () => {
  // The importer is mid-parse; deleting its source would fail a paid request.
  const recent = new Date(NOW.getTime() - 5 * 60 * 1000);
  assert.equal(canSweep(file({ extractionState: "pending", deleteAfter: recent }), NOW), false);
  // A deployment that died mid-import must not strand the row forever: once the
  // grace window closes the bytes are reclaimed anyway.
  const stranded = new Date(NOW.getTime() - 2 * 60 * 60 * 1000);
  assert.equal(canSweep(file({ extractionState: "pending", deleteAfter: stranded }), NOW), true);
  assert.equal(canSweep(file({ extractionState: "failed" }), NOW), true);
  assert.equal(canSweep(file({ extractionState: "not_applicable" }), NOW), true);
});

test("untrashed-but-not-yet-due, expiring chat files and trashed rows wait", () => {
  assert.equal(canSweep(file({ deleteAfter: new Date(NOW.getTime() + 1) }), NOW), false);
  assert.equal(canSweep(file({ deleteAfter: null, source: "chat" }), NOW), false);
  assert.equal(canSweep(file({ deletedAt: new Date("2026-12-01T00:00:00.000Z") }), NOW), false);
});

test("a chat reuse preserves staging expiry and never weakens ownership/retention policy", () => {
  const staged = file();
  assert.equal(shouldPromote(staged, "chat"), false);
  // An explicitly kept file also stays unchanged by a later upload.
  assert.equal(shouldPromote({ ...staged, deleteAfter: null }, "chat"), false);
  assert.equal(shouldPromote(staged, "schedule"), false);
});

test("the expiry badge counts whole hours, clamped at zero", () => {
  const in90 = new Date(NOW.getTime() + 90 * 60 * 1000);
  assert.equal(hoursUntil(in90, NOW), 2);
  assert.equal(hoursUntil(new Date(NOW.getTime() + 60 * 1000), NOW), 1);
  assert.equal(hoursUntil(new Date(NOW.getTime() - 5_000), NOW), 0);
  assert.equal(hoursUntil(null, NOW), null);
});

test("quota allows a file that fits on both axes", () => {
  const decision = quotaDecision({
    usage: { usedBytes: 100, usedFiles: 1 },
    limits: { quotaBytes: 1000, quotaFiles: 10 },
    incomingBytes: 10,
    dedupeHit: false,
  });
  assert.deepEqual(decision, { ok: true });
});

test("the file count is refused before the byte total, and reports both", () => {
  const decision = quotaDecision({
    usage: { usedBytes: 990, usedFiles: 10 },
    limits: { quotaBytes: 1000, quotaFiles: 10 },
    incomingBytes: 10,
    dedupeHit: false,
  });
  assert.equal(decision.ok, false);
  if (decision.ok) return;
  assert.equal(decision.code, "QUOTA_FILES");
  assert.deepEqual(decision.usage, { usedBytes: 990, usedFiles: 10 });
  assert.deepEqual(decision.limits, { quotaBytes: 1000, quotaFiles: 10 });
});

test("bytes are refused when the count still has room", () => {
  const decision = quotaDecision({
    usage: { usedBytes: 995, usedFiles: 1 },
    limits: { quotaBytes: 1000, quotaFiles: 10 },
    incomingBytes: 10,
    dedupeHit: false,
  });
  assert.equal(decision.ok, false);
  if (decision.ok) return;
  assert.equal(decision.code, "QUOTA_BYTES");
});

test("an exact fit is allowed: the limits are ceilings, not exclusions", () => {
  assert.deepEqual(
    quotaDecision({
      usage: { usedBytes: 990, usedFiles: 9 },
      limits: { quotaBytes: 1000, quotaFiles: 10 },
      incomingBytes: 10,
      dedupeHit: false,
    }),
    { ok: true },
  );
});

test("a dedupe hit stores nothing, so it can never breach a quota", () => {
  assert.deepEqual(
    quotaDecision({
      usage: { usedBytes: 1000, usedFiles: 10 },
      limits: { quotaBytes: 1000, quotaFiles: 10 },
      incomingBytes: 10,
      dedupeHit: true,
    }),
    { ok: true },
  );
});
