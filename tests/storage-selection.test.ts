import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyContextSelection,
  isAllSelected,
  isSomeSelected,
  pruneSelection,
  selectMany,
  selectOnly,
  toggleAll,
  toggleId,
} from "../src/components/shared/files/file-selection";

/**
 * The file manager's selection rules, pinned.
 *
 * These look trivial one at a time and are the things people actually notice:
 * a right click that throws away the three files you were about to move, a
 * "select all" that promises more seats than the picker has, an order that
 * scrambles between clicks. Every function returns a new array and keeps the
 * caller's order, which is what makes a staggered bulk delete read as one
 * action rather than a shuffle.
 */

test("toggle adds then removes, without mutating the input", () => {
  const start = ["a"];
  const added = toggleId(start, "b");
  assert.deepEqual(added, ["a", "b"]);
  assert.deepEqual(start, ["a"], "the original array is never mutated");
  assert.deepEqual(toggleId(added, "a"), ["b"]);
});

test("toggle refuses a seat past the cap instead of dropping an older one", () => {
  assert.deepEqual(toggleId(["a", "b"], "c", 2), ["a", "b"]);
  assert.deepEqual(toggleId(["a"], "c", 2), ["a", "c"]);
  // Removing is always allowed, even at the cap.
  assert.deepEqual(toggleId(["a", "b"], "a", 2), ["b"]);
});

test("selectOnly is a lone selection", () => {
  assert.deepEqual(selectOnly("x"), ["x"]);
});

test("a right click inside a selection keeps it, outside it replaces it", () => {
  assert.deepEqual(applyContextSelection(["a", "b", "c"], "b"), ["a", "b", "c"]);
  assert.deepEqual(applyContextSelection(["a", "b"], "z"), ["z"]);
  assert.deepEqual(applyContextSelection([], "z"), ["z"]);
});

test("selectMany deduplicates, keeps order and respects the limit", () => {
  assert.deepEqual(selectMany(["b", "a", "b", "c"]), ["b", "a", "c"]);
  assert.deepEqual(selectMany(["b", "a", "c"], 2), ["b", "a"]);
  assert.deepEqual(selectMany(["a"], 0), []);
});

test("select all chooses everything missing, and clicking again clears it", () => {
  assert.deepEqual(toggleAll(["a"], ["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(toggleAll(["a", "b", "c"], ["a", "b", "c"]), []);
  assert.deepEqual(toggleAll([], ["a", "b"], 1), ["a"]);
  // An empty listing has nothing to select, and must not claim "all".
  assert.deepEqual(toggleAll([], []), []);
  assert.equal(isAllSelected([], []), false);
});

test("the indeterminate state is some but not all", () => {
  assert.equal(isSomeSelected(["a"], ["a", "b"]), true);
  assert.equal(isSomeSelected(["a", "b"], ["a", "b"]), false);
  assert.equal(isSomeSelected(["z"], ["a", "b"]), false);
  assert.equal(isSomeSelected([], ["a", "b"]), false);
});

test("pruning drops ids that left the listing and keeps the rest in order", () => {
  assert.deepEqual(pruneSelection(["a", "b", "c"], ["c", "a", "d"]), ["a", "c"]);
  assert.deepEqual(pruneSelection(["a"], []), []);
});
