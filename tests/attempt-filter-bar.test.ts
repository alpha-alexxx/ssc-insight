import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HISTORY_CHIP_ID,
  applyFiltersPatch,
  filtersFrom,
  filtersPatch,
  historyFilterFields,
  isHistoryNarrowed,
} from "../src/features/attempts/client/filter-bar-adapter";
import type { Filters } from "../src/features/attempts/domain";

const CONTEXT = {
  platforms: ["RBE", "Testbook"],
  tiers: [
    { id: "tier1", label: "Tier 1" },
    { id: "tier2", label: "Tier 2" },
  ],
};

test("adapter round-trips every filter the bar can express, include and exclude", () => {
  const filters: Filters = {
    typeNot: "full",
    subject: ["quant", "english"],
    subjectNot: ["ga"],
    platform: ["RBE", "Testbook"],
    platformNot: ["Careerwill"],
    tierIn: ["tier1"],
    tierNot: ["tier2"],
    from: "2026-01-01",
    to: "2026-01-31",
    search: "algebra",
    examId: "cgl",
  };
  const chips = filtersFrom(filters);
  const next = applyFiltersPatch(filters, filtersPatch(chips));
  assert.deepEqual(next, filters);
});

test("empty and all-normalized filters produce no chips", () => {
  assert.deepEqual(filtersFrom({}), []);
  assert.deepEqual(filtersFrom({ type: "all" }), []);
  assert.deepEqual(filtersFrom({ tier: "all" }), []);
  assert.deepEqual(applyFiltersPatch({ type: "all", search: "x" }, filtersPatch([])), {
    search: "x",
  });
});

test("type canonicalises to one positive type, one exclusion, or nothing", () => {
  const chip = (op: "is" | "is not", values: string[]) => ({
    id: "t",
    field: "type",
    op,
    values,
  });
  // Two included types are the same set as one excluded type.
  assert.deepEqual(filtersPatch([chip("is", ["full", "subject"])]), { typeNot: "sectional" });
  // Excluding two types leaves the third as the positive filter.
  assert.deepEqual(filtersPatch([chip("is not", ["full", "subject"])]), { type: "sectional" });
  // All three included is "no type filter".
  assert.deepEqual(filtersPatch([chip("is", ["full", "subject", "sectional"])]), {});
  // All three excluded is a contradiction the contract can still carry honestly.
  assert.deepEqual(filtersPatch([chip("is not", ["full", "subject", "sectional"])]), {
    type: "full",
    typeNot: "full",
  });
  assert.deepEqual(filtersPatch([chip("is", ["bogus"])]), {});
});

test("unknown subjects and blank platform/tier values are dropped", () => {
  const patch = filtersPatch([
    { id: "a", field: "subject", op: "is", values: ["quant", "bogus"] },
    { id: "b", field: "platform", op: "is", values: [" Testbook ", "   ", ""] },
    { id: "c", field: "tier", op: "is not", values: ["tier2", " "] },
  ]);
  assert.deepEqual(patch, {
    subject: ["quant"],
    platform: ["Testbook"],
    tierNot: ["tier2"],
  });
});

test("date range maps to from/to and drops malformed day keys", () => {
  assert.deepEqual(
    filtersPatch([{ id: "d", field: "date", op: "between", from: "2026-01-01", to: "2026-01-31" }]),
    { from: "2026-01-01", to: "2026-01-31" },
  );
  assert.deepEqual(filtersPatch([{ id: "d", field: "date", op: "between", from: "2026-01-01" }]), {
    from: "2026-01-01",
  });
  assert.deepEqual(
    filtersPatch([{ id: "d", field: "date", op: "between", from: "not-a-day", to: "2026-02-01" }]),
    { to: "2026-02-01" },
  );
  assert.deepEqual(filtersPatch([{ id: "d", field: "date", op: "between" }]), {});
});

test("legacy single tier and tier lists both render as the tier chip", () => {
  assert.deepEqual(filtersFrom({ tier: "tier1" }), [
    { id: HISTORY_CHIP_ID.tier, field: "tier", op: "is", values: ["tier1"] },
  ]);
  assert.deepEqual(filtersFrom({ tierIn: ["tier1", "tier2"] }), [
    { id: HISTORY_CHIP_ID.tier, field: "tier", op: "is", values: ["tier1", "tier2"] },
  ]);
  // A legacy single `tier` and a list both round-trip into the list form the
  // bar owns; the semantics (match these tiers) are identical.
  assert.deepEqual(filtersPatch(filtersFrom({ tier: "tier1" })), { tierIn: ["tier1"] });
  assert.deepEqual(filtersPatch(filtersFrom({ tierIn: ["tier1", "tier2"] })), {
    tierIn: ["tier1", "tier2"],
  });
});

test("applying a bar patch clears every bar-owned key and keeps search and exam", () => {
  const current: Filters = {
    type: "full",
    typeNot: "subject",
    subject: ["quant"],
    subjectNot: ["ga"],
    platform: ["RBE"],
    platformNot: ["Testbook"],
    tier: "tier2",
    tierIn: ["tier1"],
    tierNot: ["tier2"],
    from: "2026-01-01",
    to: "2026-01-31",
    search: "mock",
    examId: "cgl",
  };
  const next = applyFiltersPatch(current, { platform: ["RBE"] });
  assert.deepEqual(next, { search: "mock", examId: "cgl", platform: ["RBE"] });
  assert.deepEqual(applyFiltersPatch(current, {}), { search: "mock", examId: "cgl" });
});

test("field list offers the values the reader can pick and keeps deep-link values", () => {
  const plain = historyFilterFields(CONTEXT);
  assert.deepEqual(
    plain.map((field) => field.id),
    ["type", "subject", "platform", "tier", "date"],
  );
  assert.equal(plain.find((field) => field.id === "date")?.type, "range");
  assert.deepEqual(plain.find((field) => field.id === "type")?.options, [
    { value: "full", label: "Full mocks" },
    { value: "subject", label: "Subject wise" },
    { value: "sectional", label: "Sectional wise" },
  ]);

  // A deep link naming a retired platform or tier stays visible and removable.
  const deep = historyFilterFields(CONTEXT, {
    platform: ["Old Platform"],
    platformNot: ["Retired"],
    tier: "tier9",
  });
  const platform = deep.find((field) => field.id === "platform");
  assert.deepEqual(
    platform?.options?.map((option) => option.value),
    ["Old Platform", "RBE", "Retired", "Testbook"],
  );
  const tier = deep.find((field) => field.id === "tier");
  assert.ok(tier?.options?.some((option) => option.value === "tier9"));

  // No platforms in the account and a single-tier exam: neither row is noise.
  const bare = historyFilterFields({ platforms: [], tiers: [{ id: "tier2", label: "Tier 2" }] });
  assert.deepEqual(
    bare.map((field) => field.id),
    ["type", "subject", "date"],
  );
});

test("narrowed reports any active bar field, date range or search", () => {
  assert.equal(isHistoryNarrowed({}), false);
  assert.equal(isHistoryNarrowed({ type: "all" }), false);
  for (const filters of [
    { type: "full" },
    { typeNot: "full" },
    { subject: ["quant"] },
    { subjectNot: ["ga"] },
    { platform: ["RBE"] },
    { platformNot: ["RBE"] },
    { tier: "tier1" },
    { tierIn: ["tier1"] },
    { tierNot: ["tier1"] },
    { from: "2026-01-01" },
    { to: "2026-01-31" },
    { search: "algebra" },
  ] satisfies Filters[]) {
    assert.equal(isHistoryNarrowed(filters), true, JSON.stringify(filters));
  }
});
