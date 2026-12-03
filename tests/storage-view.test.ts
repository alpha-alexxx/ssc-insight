import assert from "node:assert/strict";
import { test } from "node:test";
import {
  normaliseKindFilter,
  resolveStorageLocation,
  storageLocationParams,
  type StorageLocation,
} from "../src/lib/storage/view-state";

/**
 * `/storage` has four presentations and one filter token, all encoded in the
 * URL. The Server Component and the client shell both resolve that URL, and a
 * disagreement between them is a page that prefetches one listing and renders
 * another. These cases pin the precedence: a folder is a location, a kind
 * filter implies a listing, and anything unrecognised is the overview.
 */

test("a folder wins over any view and any filter", () => {
  const location = resolveStorageLocation({
    folder: "3f0a4c5e-1b2c-4d5e-8f90-1234567890ab",
    view: "recent",
    kind: "images",
  });
  assert.deepEqual(location, {
    view: "folder",
    folder: "3f0a4c5e-1b2c-4d5e-8f90-1234567890ab",
    kind: "images",
  });
});

test("a kind filter forces the flat listing, because the overview has no list to filter", () => {
  assert.deepEqual(resolveStorageLocation({ kind: "documents" }), {
    view: "all",
    folder: null,
    kind: "documents",
  });
  assert.deepEqual(
    resolveStorageLocation({ view: "overview", kind: "pdf" }),
    { view: "all", folder: null, kind: "pdf" },
  );
});

test("a recognised view without a filter resolves as itself", () => {
  assert.deepEqual(resolveStorageLocation({ view: "recent" }), {
    view: "recent",
    folder: null,
    kind: "all",
  });
  assert.deepEqual(resolveStorageLocation({ view: "all" }), {
    view: "all",
    folder: null,
    kind: "all",
  });
});

test("an unknown or retired view falls back to the overview", () => {
  for (const view of [null, undefined, "", "day", "agenda", "folder", "ALL"]) {
    assert.deepEqual(resolveStorageLocation({ view }), {
      view: "overview",
      folder: null,
      kind: "all",
    });
  }
});

test("an empty folder string is not a folder", () => {
  assert.deepEqual(resolveStorageLocation({ folder: "", view: "recent" }), {
    view: "recent",
    folder: null,
    kind: "all",
  });
});

test("normaliseKindFilter canonicalises case and rejects junk", () => {
  assert.equal(normaliseKindFilter(null), "all");
  assert.equal(normaliseKindFilter("  "), "all");
  assert.equal(normaliseKindFilter(" ALL "), "all");
  assert.equal(normaliseKindFilter("Documents"), "documents");
  assert.equal(normaliseKindFilter(" PDF "), "pdf");
  assert.equal(normaliseKindFilter("nonsense"), "all");
});

test("the URL carries the minimum: defaults are omitted, a folder drops the view key", () => {
  assert.deepEqual(
    storageLocationParams({ view: "overview", folder: null, kind: "all" }),
    {},
  );
  assert.deepEqual(
    storageLocationParams({ view: "all", folder: null, kind: "all" }),
    { view: "all" },
  );
  assert.deepEqual(
    storageLocationParams({ view: "recent", folder: null, kind: "images" }),
    { view: "recent", kind: "images" },
  );
  assert.deepEqual(
    storageLocationParams({ view: "folder", folder: "abc", kind: "pdf" }),
    { folder: "abc", kind: "pdf" },
  );
});

test("a location round-trips through its own query params", () => {
  const cases: StorageLocation[] = [
    { view: "overview", folder: null, kind: "all" },
    { view: "all", folder: null, kind: "documents" },
    { view: "recent", folder: null, kind: "all" },
    { view: "folder", folder: "abc", kind: "all" },
    { view: "folder", folder: "abc", kind: "images" },
  ];
  for (const location of cases) {
    const params = storageLocationParams(location);
    const resolved = resolveStorageLocation({
      folder: params.folder ?? null,
      view: params.view ?? null,
      kind: params.kind ?? null,
    });
    assert.deepEqual(resolved, location);
  }
});
