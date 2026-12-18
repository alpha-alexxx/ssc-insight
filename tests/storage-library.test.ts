import assert from "node:assert/strict";
import { test } from "node:test";
import { listingFilter } from "../src/features/storage/list-query";
import { folderTotals } from "../src/features/storage/folders-core";
import { mergeFilePages } from "../src/features/storage/file-view";

test("subtree totals preserve direct counts and skip unrelated and missing groups", () => {
  const tree = [
    { id: "a", name: "A", parentId: null },
    { id: "b", name: "B", parentId: "a" },
    { id: "c", name: "C", parentId: "b" },
    { id: "d", name: "D", parentId: null },
  ];
  const rows = folderTotals(tree, [
    { folderId: "a", files: 1, bytes: 20 },
    { folderId: "c", files: 2, bytes: 40 },
    { folderId: null, files: 3, bytes: 50 },
    { folderId: "gone", files: 5, bytes: 100 },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.fileCount, r.folderCount, r.totalFiles, r.totalBytes]),
    [
      [1, 1, 3, 60],
      [0, 1, 2, 40],
      [2, 0, 2, 40],
      [0, 0, 0, 0],
    ],
  );
});
test("third page retains the second and ignores overlapping ids", () => {
  const page = (...ids: string[]) => ({ files: ids.map((id) => ({ id })) });
  assert.deepEqual(
    mergeFilePages([page("a"), page("a", "b"), page("c"), undefined]),
    page("a", "b", "c").files,
  );
});

test("combined filters keep inclusion and exclusion on the same field", () => {
  assert.deepEqual(listingFilter(["library", "chat"], ["chat"]), {
    in: ["library", "chat"],
    notIn: ["chat"],
  });
  assert.deepEqual(listingFilter(null, ["pdf"]), { notIn: ["pdf"] });
  assert.equal(listingFilter([], []), undefined);
});
