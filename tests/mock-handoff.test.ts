import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MOCK_HANDOFF_KEY,
  MOCK_HANDOFF_TTL_MS,
  clearMockHandoff,
  readMockHandoff,
  writeMockHandoff,
} from "../src/lib/ai/mock-handoff";

/**
 * Contract for the `/ask` → `/add` mock hand-off.
 *
 * The reviewed draft used to cross in an in-memory Zustand field, which a hard
 * refresh threw away. It now crosses in this device's storage, and these
 * assertions name the invariants that makes it safe:
 *
 *   1. A write survives the navigation — read returns what was written.
 *   2. A valid read does NOT consume it: the form clears it only once it has
 *      merged the draft, so a re-mount can still apply it.
 *   3. A stale, corrupt, or foreign-version record is rejected AND removed,
 *      so it cannot reappear on every visit.
 *   4. Storage that is missing, denied or full degrades quietly: the flow must
 *      never break the page it is trying to hand off to.
 */

/** A window-like global the module's `safeStorage()` can find. */
function withStorage<T>(
  storage: Storage | null,
  run: () => T,
): T {
  const scope = globalThis as { window?: unknown };
  const previous = scope.window;
  scope.window = storage ? { localStorage: storage } : undefined;
  try {
    return run();
  } finally {
    scope.window = previous;
  }
}

function fakeStorage(options: { throwsOn?: "get" | "set" | "remove" } = {}) {
  const map = new Map<string, string>();
  const storage = {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem(key: string) {
      if (options.throwsOn === "get") throw new Error("denied");
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwsOn === "set") throw new Error("quota");
      map.set(key, value);
    },
    removeItem(key: string) {
      if (options.throwsOn === "remove") throw new Error("denied");
      map.delete(key);
    },
    clear: () => map.clear(),
  } as Storage;
  return { storage, map };
}

const PAYLOAD = {
  values: {
    name: "CGL Tier 2 Mock 7",
    platform: "Testbook",
    type: "full" as const,
    subjects: [],
  },
  date: "2026-12-01",
};

test("a written hand-off is readable and carries its fields and date", () => {
  const { storage } = fakeStorage();
  withStorage(storage, () => {
    writeMockHandoff(PAYLOAD);
    const read = readMockHandoff();
    assert.ok(read, "the hand-off comes back");
    assert.equal(read.values.name, "CGL Tier 2 Mock 7");
    assert.equal(read.values.platform, "Testbook");
    assert.equal(read.values.type, "full");
    assert.equal(read.date, "2026-12-01");
  });
});

test("a valid hand-off survives a read, so a re-mount can still apply it", () => {
  // The consumer clears it only after `MockFormV2` has merged it. Deleting on
  // read would lose the draft whenever the form never got that far.
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    writeMockHandoff(PAYLOAD);
    assert.ok(map.has(MOCK_HANDOFF_KEY), "the write landed under its own key");

    assert.ok(readMockHandoff(), "the first read sees it");
    assert.ok(readMockHandoff(), "a second mount still sees it");
    assert.equal(
      map.has(MOCK_HANDOFF_KEY),
      true,
      "only a merge may clear it",
    );

    clearMockHandoff();
    assert.equal(readMockHandoff(), null, "after the merge it is gone");
  });
});

test("a record with no date is rejected, because the form prefills that date", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    map.set(
      MOCK_HANDOFF_KEY,
      JSON.stringify({ version: 1, savedAt: Date.now(), values: { name: "X" } }),
    );
    assert.equal(readMockHandoff(), null);
    assert.equal(map.has(MOCK_HANDOFF_KEY), false);
  });
});

test("a stale hand-off is rejected and removed", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    const savedAt = Date.now() - MOCK_HANDOFF_TTL_MS - 1000;
    map.set(
      MOCK_HANDOFF_KEY,
      JSON.stringify({ version: 1, savedAt, values: { name: "Old" } }),
    );
    assert.equal(readMockHandoff(), null, "an expired hand-off is not applied");
    assert.equal(map.has(MOCK_HANDOFF_KEY), false, "and it self-heals");
  });
});

test("a foreign version is rejected and removed", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    map.set(
      MOCK_HANDOFF_KEY,
      JSON.stringify({
        version: 2,
        savedAt: Date.now(),
        values: { name: "From a later build" },
      }),
    );
    assert.equal(readMockHandoff(), null);
    assert.equal(map.has(MOCK_HANDOFF_KEY), false);
  });
});

test("corrupt JSON never throws and never survives", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    map.set(MOCK_HANDOFF_KEY, "{not json");
    assert.equal(readMockHandoff(), null);
    assert.equal(map.has(MOCK_HANDOFF_KEY), false);
  });
});

test("a record with no values object is rejected", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    map.set(
      MOCK_HANDOFF_KEY,
      JSON.stringify({ version: 1, savedAt: Date.now() }),
    );
    assert.equal(readMockHandoff(), null);
    assert.equal(map.has(MOCK_HANDOFF_KEY), false);
  });
});

test("missing storage degrades to no hand-off instead of crashing", () => {
  withStorage(null, () => {
    assert.doesNotThrow(() => writeMockHandoff(PAYLOAD));
    assert.equal(readMockHandoff(), null);
    assert.doesNotThrow(() => clearMockHandoff());
  });
});

test("a full bucket or a denied read never breaks the flow", () => {
  const full = fakeStorage({ throwsOn: "set" });
  withStorage(full.storage, () => {
    assert.doesNotThrow(() => writeMockHandoff(PAYLOAD), "quota errors are swallowed");
    assert.equal(readMockHandoff(), null);
  });

  const denied = fakeStorage({ throwsOn: "get" });
  withStorage(denied.storage, () => {
    assert.equal(readMockHandoff(), null);
    assert.doesNotThrow(() => clearMockHandoff());
  });
});

test("clear drops the hand-off without needing a prior read", () => {
  const { storage, map } = fakeStorage();
  withStorage(storage, () => {
    writeMockHandoff(PAYLOAD);
    clearMockHandoff();
    assert.equal(map.has(MOCK_HANDOFF_KEY), false);
    assert.equal(readMockHandoff(), null);
  });
});

test("the hand-off key is distinct from the form's own draft key", () => {
  // Two records with different lifetimes must never share a slot: the form
  // draft is saved every keystroke and lives a week, the hand-off is a moment.
  assert.equal(MOCK_HANDOFF_KEY, "ssc.add.prefill.v1");
  assert.notEqual(MOCK_HANDOFF_KEY, "ssc.add.draft.v2");
});
