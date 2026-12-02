import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FOLDER_DEPTH_MAX,
  canMoveFolder,
  depthOf,
  descendantIds,
  freeFolderName,
  heightOf,
  MOVE_REFUSAL_TEXT,
  resolvePath,
  sameFolderName,
  sanitiseFolderName,
  type FolderNode,
} from "../src/lib/storage/folders-core";

/**
 * The folder tree's pure rules.
 *
 * These are the checks that stop a tree from becoming a ring, a ladder past
 * the depth cap, or a level with two folders of the same name. They run on
 * plain node data, so every awkward shape (a cycle, a deep chain, a name that
 * sanitises to nothing) is a case here rather than a manual experiment against
 * a real library.
 */

const node = (
  id: string,
  name: string,
  parentId: string | null = null,
): FolderNode => ({ id, name, parentId });

/** root → A → B → C, plus a sibling D at the root. */
const TREE: FolderNode[] = [
  node("a", "A"),
  node("b", "B", "a"),
  node("c", "C", "b"),
  node("d", "D"),
];

test("resolvePath returns ancestors root-first, ending at the folder", () => {
  assert.deepEqual(
    resolvePath(TREE, "c").map((each) => each.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(resolvePath(TREE, "a").map((each) => each.id), ["a"]);
  assert.deepEqual(resolvePath(TREE, null), [], "the root has no crumbs");
  assert.deepEqual(resolvePath(TREE, "missing"), [], "an unknown id is the root");
});

test("resolvePath survives a corrupt cycle instead of hanging", () => {
  // A hand-edited row could point a parent back at its own child; a render must
  // still finish.
  const cyclic: FolderNode[] = [
    node("x", "X", "y"),
    node("y", "Y", "x"),
  ];
  const path = resolvePath(cyclic, "x");
  assert.equal(path.length, 2, "the walk stops when it repeats");
  assert.deepEqual(new Set(path.map((each) => each.id)), new Set(["x", "y"]));
});

test("descendantIds collects the subtree and itself", () => {
  assert.deepEqual(
    [...descendantIds(TREE, "a")].sort(),
    ["a", "b", "c"],
  );
  assert.deepEqual([...descendantIds(TREE, "d")], ["d"], "a leaf is just itself");
});

test("heightOf counts levels, a leaf being one", () => {
  assert.equal(heightOf(TREE, "c"), 1);
  assert.equal(heightOf(TREE, "b"), 2);
  assert.equal(heightOf(TREE, "a"), 3);
});

test("canMoveFolder refuses a folder inside itself or its own subtree", () => {
  assert.equal(canMoveFolder(TREE, "a", "a"), "INTO_ITSELF");
  assert.equal(canMoveFolder(TREE, "a", "b"), "INTO_DESCENDANT");
  assert.equal(canMoveFolder(TREE, "a", "c"), "INTO_DESCENDANT");
  // B already sits in A, so that move is a no-op rather than a cycle.
  assert.equal(canMoveFolder(TREE, "b", "a"), "SAME_PLACE");
});

test("canMoveFolder allows a real move, including to the root", () => {
  assert.equal(canMoveFolder(TREE, "c", null), null, "out to the root");
  assert.equal(canMoveFolder(TREE, "d", "a"), null, "beside a sibling branch");
  assert.equal(canMoveFolder(TREE, "d", "c"), null, "into a nested folder");
});

test("canMoveFolder refuses a move that would exceed the depth cap", () => {
  // A chain exactly at the cap, and a two-level branch to drop into it.
  const deep: FolderNode[] = [];
  for (let depth = 0; depth < FOLDER_DEPTH_MAX; depth += 1) {
    deep.push(node(`f${depth}`, `F${depth}`, depth === 0 ? null : `f${depth - 1}`));
  }
  const bottom = `f${FOLDER_DEPTH_MAX - 1}`;
  const moving: FolderNode[] = [
    ...deep,
    node("m", "M"),
    node("m2", "M2", "m"),
  ];
  // One more level under the deepest folder would be 11.
  assert.equal(canMoveFolder(moving, "m", bottom), "TOO_DEEP");
  // The same branch fits where there is room.
  assert.equal(canMoveFolder(moving, "m", "f0"), null);
  assert.equal(
    MOVE_REFUSAL_TEXT.TOO_DEEP,
    `Folders can nest ${FOLDER_DEPTH_MAX} levels deep.`,
  );
});

test("depthOf is the breadcrumb length", () => {
  assert.equal(depthOf(TREE, null), 0);
  assert.equal(depthOf(TREE, "a"), 1);
  assert.equal(depthOf(TREE, "c"), 3);
});

test("sanitiseFolderName drops separators, dots and control characters", () => {
  assert.equal(sanitiseFolderName("  Physics Notes  "), "Physics Notes");
  assert.equal(sanitiseFolderName("a/b\\c:d*e?f\"g<h>i|j"), "a b c d e f g h i j");
  assert.equal(sanitiseFolderName(".."), "New folder", "dots-only has no name");
  assert.equal(sanitiseFolderName("...hidden"), "hidden");
  assert.equal(sanitiseFolderName("\u202Etxt\u200B"), "txt", "bidi/zero-width gone");
  assert.equal(sanitiseFolderName(""), "New folder");
  assert.equal(sanitiseFolderName("x".repeat(200)).length, 80, "capped");
});

test("sameFolderName is case-insensitive", () => {
  assert.equal(sameFolderName("Notes", "notes"), true);
  assert.equal(sameFolderName(" Notes ", "notes"), true);
  assert.equal(sameFolderName("Notes", "Notes 2"), false);
});

test("freeFolderName suffixes instead of failing on a duplicate", () => {
  assert.equal(freeFolderName([], "Notes"), "Notes");
  assert.equal(freeFolderName(["Notes"], "Notes"), "Notes (2)");
  // Casing of what the user typed is preserved; only the suffix is added.
  assert.equal(freeFolderName(["Notes", "Notes (2)"], "notes"), "notes (3)");
  // The suffix respects the length cap.
  const long = "y".repeat(80);
  assert.ok(freeFolderName([long], long).length <= 80);
});

test("freeFolderName sanitises what the user typed", () => {
  assert.equal(freeFolderName([], "a/b"), "a b");
  assert.equal(freeFolderName([], "   "), "New folder");
});
