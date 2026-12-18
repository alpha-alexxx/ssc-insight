import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INTENT_GRACE_MS,
  intentDueForReap,
  reapActionFor,
} from "../src/features/storage/intents-core";

/**
 * The presign-intent ledger's rules (ADR-004), which exist so an abandoned
 * large upload cannot strand an object in the bucket forever. The surprise
 * this contract guards against is the opposite one: reaping an upload that
 * actually completed and deleting a live file's bytes.
 */

const NOW = new Date("2026-12-11T12:00:00.000Z");

function intent(over: { expiresAt?: Date; completedAt?: Date | null } = {}) {
  return {
    // URL expired an hour ago by default — inside the grace window.
    expiresAt: over.expiresAt ?? new Date(NOW.getTime() - 60 * 60 * 1000),
    completedAt: over.completedAt ?? null,
  };
}

test("the grace window is one full day past the URL expiry", () => {
  assert.equal(INTENT_GRACE_MS, 24 * 60 * 60 * 1000);
});

test("an intent only becomes due a full day past its URL expiry", () => {
  // Expired an hour ago: a slow-but-live upload could still be claiming.
  assert.equal(intentDueForReap(intent(), NOW), false);
  // Expired exactly grace ago: due.
  assert.equal(
    intentDueForReap(intent({ expiresAt: new Date(NOW.getTime() - INTENT_GRACE_MS) }), NOW),
    true,
  );
  // Expired well past grace: due.
  assert.equal(
    intentDueForReap(intent({ expiresAt: new Date(NOW.getTime() - 7 * 24 * 60 * 60 * 1000) }), NOW),
    true,
  );
  // Not expired at all: never a candidate.
  assert.equal(intentDueForReap(intent({ expiresAt: new Date(NOW.getTime() + 1000) }), NOW), false);
});

test("a claimed intent is never due, however old", () => {
  assert.equal(
    intentDueForReap(
      intent({
        expiresAt: new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000),
        completedAt: new Date(NOW.getTime() - 1),
      }),
      NOW,
    ),
    false,
  );
});

test("an orphaned intent deletes its object", () => {
  const action = reapActionFor(
    intent({ expiresAt: new Date(NOW.getTime() - INTENT_GRACE_MS) }),
    { claimedByFile: false },
    NOW,
  );
  assert.deepEqual(action, { action: "delete-object" });
});

test("a claimed file row heals the intent instead of deleting the object", () => {
  // The safety interlock: complete marks its intent best-effort AFTER writing
  // the file row. A pending intent with a live row means the mark failed —
  // the object belongs to a real file and must not be touched.
  const action = reapActionFor(
    intent({ expiresAt: new Date(NOW.getTime() - INTENT_GRACE_MS) }),
    { claimedByFile: true },
    NOW,
  );
  assert.deepEqual(action, { action: "heal-intent" });
});

test("an intent inside its grace window is skipped even if the SQL returned it", () => {
  const action = reapActionFor(intent(), { claimedByFile: false }, NOW);
  assert.deepEqual(action, { action: "skip" });
});
