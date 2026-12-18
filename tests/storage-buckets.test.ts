import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOUD_FILE_KINDS } from "../src/features/storage/keys-core";
import {
  BUCKETED_KINDS,
  BUCKET_KINDS,
  BUCKET_META,
  CLOUD_BUCKETS,
  bucketForKind,
  bucketTotals,
  isBucket,
  isKind,
  kindFilterKinds,
  summariseKinds,
} from "../src/features/storage/kind-buckets";

/**
 * The bucket map is a contract between a tile's count and the list it opens.
 *
 * The kinds live in `keys-core.ts` (which imports `node:crypto` at the top, so
 * it cannot be imported into a client bundle) and the buckets live in a
 * client-safe module. The first test is the one that keeps those two lists
 * honest: a kind added to the database without a bucket would silently vanish
 * from every category count and every "documents" filter.
 */

test("every stored kind belongs to exactly one bucket", () => {
  const seen = new Set<string>();
  for (const kind of BUCKETED_KINDS) {
    assert.equal(seen.has(kind), false, `${kind} appears in two buckets`);
    seen.add(kind);
  }
  assert.deepEqual([...seen].sort(), [...CLOUD_FILE_KINDS].sort());
  assert.equal(BUCKETED_KINDS.length, CLOUD_FILE_KINDS.length);
});

test("bucketForKind maps every kind and refuses anything else", () => {
  assert.equal(bucketForKind("pdf"), "documents");
  assert.equal(bucketForKind("sheet"), "documents");
  assert.equal(bucketForKind("image"), "images");
  assert.equal(bucketForKind("video"), "videos");
  assert.equal(bucketForKind("audio"), "audio");
  assert.equal(bucketForKind("archive"), "others");
  assert.equal(bucketForKind("other"), "others");
  assert.equal(bucketForKind("mystery"), null);
  assert.equal(bucketForKind(""), null);
});

test("isBucket and isKind are narrow and case-sensitive", () => {
  assert.equal(isBucket("documents"), true);
  assert.equal(isBucket("Documents"), false);
  assert.equal(isBucket("pdf"), false);
  assert.equal(isBucket(null), false);
  assert.equal(isKind("pdf"), true);
  assert.equal(isKind("documents"), false);
  assert.equal(isKind(undefined), false);
});

test("kindFilterKinds expands a bucket, narrows a kind, and treats all/junk as no filter", () => {
  assert.equal(kindFilterKinds(null), null);
  assert.equal(kindFilterKinds(undefined), null);
  assert.equal(kindFilterKinds(""), null);
  assert.equal(kindFilterKinds("all"), null);
  assert.equal(kindFilterKinds("  ALL  "), null);
  assert.equal(kindFilterKinds("nonsense"), null);

  assert.deepEqual(kindFilterKinds("documents"), [...BUCKET_KINDS.documents]);
  assert.deepEqual(kindFilterKinds("Documents"), [...BUCKET_KINDS.documents]);
  assert.deepEqual(kindFilterKinds("image"), ["image"]);
  assert.deepEqual(kindFilterKinds(" pdf "), ["pdf"]);
});

test("the metadata carries a distinct chart hue and a usable label for every bucket", () => {
  const hues = new Set<number>();
  for (const bucket of CLOUD_BUCKETS) {
    const meta = BUCKET_META[bucket];
    assert.ok(meta.label.length > 0);
    assert.ok(meta.icon.length > 0);
    assert.equal(hues.has(meta.hue), false, `${bucket} reuses hue ${meta.hue}`);
    hues.add(meta.hue);
  }
  assert.equal(hues.size, CLOUD_BUCKETS.length);
});

test("bucketTotals is zero-filled and sums the summary rows", () => {
  const empty = bucketTotals([]);
  for (const bucket of CLOUD_BUCKETS) {
    assert.deepEqual(empty[bucket], { count: 0, bytes: 0 });
  }

  const totals = bucketTotals([
    { kind: "pdf", count: 2, bytes: 400 },
    { kind: "sheet", count: 1, bytes: 100 },
    { kind: "image", count: 3, bytes: 9_000 },
    { kind: "other", count: 1, bytes: 5 },
  ]);
  assert.deepEqual(totals.documents, { count: 3, bytes: 500 });
  assert.deepEqual(totals.images, { count: 3, bytes: 9_000 });
  assert.deepEqual(totals.videos, { count: 0, bytes: 0 });
  assert.deepEqual(totals.others, { count: 1, bytes: 5 });
});

test("summariseKinds drops unknown kinds and merges duplicate rows", () => {
  const summary = summariseKinds([
    { kind: "pdf", count: 1, bytes: 10 },
    { kind: "pdf", count: 2, bytes: 20 },
    { kind: "image", count: 1, bytes: 0 },
    { kind: "mystery", count: 9, bytes: 9 },
  ]);
  assert.deepEqual(summary, [
    { kind: "pdf", count: 3, bytes: 30 },
    { kind: "image", count: 1, bytes: 0 },
  ]);
});
