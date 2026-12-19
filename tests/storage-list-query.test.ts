import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_VIEW_QUERY,
  activeFilterCount,
  filterTokens,
  isNarrowed,
  listingScope,
  searchEverywhere,
  normaliseSort,
  resolveViewQuery,
  sameViewQuery,
  sourceTokens,
  viewQueryParams,
  type StorageViewQuery,
} from "../src/features/storage/list-query";
import { resolveStorageUrl } from "../src/features/storage/view-state";

/**
 * The listing's filter and order language.
 *
 * All files now spans the whole library and is paged, so page two has to be
 * the continuation of exactly the listing page one came from. That makes the
 * normaliser load-bearing: the URL, the cache key and the API query must all
 * reduce the same input to the same canonical form, or a "Load more" silently
 * continues a different search.
 */

test("filter tokens keep catalog order, dedupe, and drop junk", () => {
  // Input order is deliberately backwards: the canonical form is the catalog's.
  assert.deepEqual(filterTokens("pdf,documents,pdf,archive"), ["documents", "pdf", "archive"]);
  assert.deepEqual(filterTokens(" Images , images , IMAGE "), ["images", "image"]);
  assert.deepEqual(filterTokens("nonsense,,pdfx"), []);
  assert.deepEqual(filterTokens(null), []);
  assert.deepEqual(filterTokens(undefined), []);
});

test("filter tokens are bounded in count", () => {
  const many = [
    "documents",
    "images",
    "videos",
    "audio",
    "others",
    "pdf",
    "doc",
    "sheet",
    "text",
    "image",
    "video",
    "audio",
    "archive",
    "other",
  ].join(",");
  assert.ok(filterTokens(many).length <= 12);
});

test("source tokens are their own allowlist", () => {
  assert.deepEqual(sourceTokens("schedule,chat,chat,junk"), ["chat", "schedule"]);
  assert.deepEqual(sourceTokens("library"), ["library"]);
  assert.deepEqual(sourceTokens(""), []);
});

test("sort falls back to newest for anything it does not know", () => {
  assert.equal(normaliseSort("largest"), "largest");
  assert.equal(normaliseSort("nameDesc"), "nameDesc");
  assert.equal(normaliseSort("BOGUS"), "newest");
  assert.equal(normaliseSort(null), "newest");
});

test("the search is trimmed, collapsed and bounded", () => {
  const long = `  ${"a".repeat(200)}  `;
  const view = resolveViewQuery({ q: long });
  assert.equal(view.q.length, 120);
  assert.equal(resolveViewQuery({ q: "  two   words " }).q, "two words");
});

test("a repeated URL key resolves to its first value", () => {
  const view = resolveViewQuery({ kind: "pdf,image", sort: "oldest" });
  assert.deepEqual(view.kind, ["pdf", "image"]);
  assert.equal(view.sort, "oldest");
  // The same rule at the page boundary: repeated keys are each a CSV fragment,
  // so `?kind=pdf&kind=image` means both types.
  const fromUrl = resolveStorageUrl({ kind: ["pdf", "image"], sort: ["oldest", "name"] });
  assert.deepEqual(fromUrl.query.kind, ["pdf", "image"]);
  assert.equal(fromUrl.query.sort, "oldest");
  assert.equal(fromUrl.view, "all");
});

test("defaults serialize to nothing", () => {
  assert.deepEqual(viewQueryParams(DEFAULT_VIEW_QUERY), {});
});

test("a full view serializes every non-default key once", () => {
  const params = viewQueryParams({
    q: "mock",
    kind: ["documents", "pdf"],
    kindNot: ["image"],
    source: ["chat"],
    sourceNot: ["schedule"],
    sort: "largest",
  });
  assert.deepEqual(params, {
    q: "mock",
    kind: "documents,pdf",
    kindNot: "image",
    source: "chat",
    sourceNot: "schedule",
    sort: "largest",
  });
});

test("a view round-trips through its own parameters", () => {
  const view: StorageViewQuery = {
    q: "history",
    kind: ["image"],
    kindNot: ["archive", "other"],
    source: ["library"],
    sourceNot: [],
    sort: "oldest",
  };
  const params = viewQueryParams(view);
  const back = resolveViewQuery(params);
  assert.ok(sameViewQuery(view, back));
});

test("narrowing covers every filter axis, not just types", () => {
  assert.equal(isNarrowed(DEFAULT_VIEW_QUERY), false);
  assert.equal(isNarrowed({ ...DEFAULT_VIEW_QUERY, q: "x" }), true);
  assert.equal(isNarrowed({ ...DEFAULT_VIEW_QUERY, kindNot: ["pdf"] }), true);
  assert.equal(isNarrowed({ ...DEFAULT_VIEW_QUERY, source: ["chat"] }), true);
  assert.equal(isNarrowed({ ...DEFAULT_VIEW_QUERY, sourceNot: ["schedule"] }), true);
  // Ordering alone is not a narrowing: the overview can still show itself.
  assert.equal(isNarrowed({ ...DEFAULT_VIEW_QUERY, sort: "largest" }), false);
});

test("the chip count counts each narrowed axis once", () => {
  assert.equal(activeFilterCount(DEFAULT_VIEW_QUERY), 0);
  assert.equal(
    activeFilterCount({
      q: "x",
      kind: ["pdf"],
      kindNot: [],
      source: ["chat"],
      sourceNot: [],
      sort: "newest",
    }),
    3,
  );
});

test("listing scope: All spans the library, a folder lists its own level", () => {
  assert.deepEqual(listingScope({ view: "all", folder: null, kind: "all" }), {
    folder: null,
    everywhere: true,
  });
  assert.deepEqual(listingScope({ view: "recent", folder: null, kind: "all" }), {
    folder: null,
    everywhere: true,
  });
  assert.deepEqual(listingScope({ view: "folder", folder: "f1", kind: "all" }), {
    folder: "f1",
    everywhere: false,
  });
  // The unified root shows every file.
  assert.deepEqual(listingScope({ view: "overview", folder: null, kind: "all" }), {
    folder: null,
    everywhere: true,
  });
});

test("sameViewQuery compares canonical forms only", () => {
  const a = resolveViewQuery({ kind: "pdf,documents" });
  const b = resolveViewQuery({ kind: "documents,pdf" });
  assert.ok(sameViewQuery(a, b));
  assert.equal(sameViewQuery(a, resolveViewQuery({ kind: "documents" })), false);
});

test("folder searches stay scoped and flat searches still span the library", () => {
  assert.equal(searchEverywhere(false, "notes", "folders"), false);
  assert.equal(searchEverywhere(false, "notes"), true);
  assert.equal(searchEverywhere(false, ""), false);
  assert.equal(searchEverywhere(true, "notes", "folders"), true);
});
