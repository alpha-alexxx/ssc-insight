import type { CloudFileKind } from "@/features/storage/keys-core";
import type { CloudKindSummary } from "@/features/storage/file-view";

/**
 * The five buckets the storage page talks about.
 *
 * The database stores nine kinds, because the icon, the thumbnail and the
 * "what can this deployment accept" question all need the real type. A person
 * looking at their library thinks in five: documents, images, videos, audio,
 * and everything else. The screenshot's category row is that model, and the
 * counts it shows have to agree with the list a tile opens — so the mapping
 * lives here, in one place, and both the tile and the server filter read it.
 *
 * Deliberately client-safe: this module has no `node:` import, so the tiles,
 * the toolbar and the route can all ask it the same question. `keys-core.ts`
 * is NOT safe to import at runtime (it hashes with `node:crypto`), which is
 * why the kind list below is written out rather than derived from it; the
 * test asserts the two lists are exhaustive and disjoint.
 */

export const CLOUD_BUCKETS = ["documents", "images", "videos", "audio", "others"] as const;

export type CloudBucket = (typeof CLOUD_BUCKETS)[number];

/**
 * Every kind belongs to exactly one bucket.
 *
 * `sheet` and `text` sit with documents because that is where a person looks
 * for a spreadsheet or a notes file; `archive` is "others" because it is a
 * container, not a document this app can open.
 */
export const BUCKET_KINDS = {
  documents: ["pdf", "doc", "sheet", "text"],
  images: ["image"],
  videos: ["video"],
  audio: ["audio"],
  others: ["archive", "other"],
} as const satisfies Record<CloudBucket, readonly CloudFileKind[]>;

/**
 * Presentation for one bucket.
 *
 * `hue` is a chart slot, not an ink: the UI mixes it with the surface so the
 * tint follows the active palette and the theme. The icon name is a literal
 * union that happens to be assignable to `IconName`, so this module never
 * imports a component.
 */
export type CloudBucketMeta = {
  label: string;
  icon: "fileText" | "image" | "play" | "mic" | "layers";
  hue: 1 | 2 | 3 | 4 | 5;
};

export const BUCKET_META: Record<CloudBucket, CloudBucketMeta> = {
  documents: { label: "Documents", icon: "fileText", hue: 2 },
  images: { label: "Images", icon: "image", hue: 1 },
  videos: { label: "Videos", icon: "play", hue: 3 },
  audio: { label: "Audio", icon: "mic", hue: 4 },
  others: { label: "Others", icon: "layers", hue: 5 },
};

/** Every kind, in bucket order — the completeness the test pins. */
export const BUCKETED_KINDS: readonly CloudFileKind[] = CLOUD_BUCKETS.flatMap(
  (bucket) => BUCKET_KINDS[bucket],
);

const KIND_TO_BUCKET = new Map<string, CloudBucket>(
  CLOUD_BUCKETS.flatMap((bucket) => BUCKET_KINDS[bucket].map((kind) => [kind, bucket] as const)),
);

const KIND_SET = new Set<string>(BUCKETED_KINDS);
const BUCKET_SET = new Set<string>(CLOUD_BUCKETS);

export function isBucket(value: unknown): value is CloudBucket {
  return typeof value === "string" && BUCKET_SET.has(value);
}

export function isKind(value: unknown): value is CloudFileKind {
  return typeof value === "string" && KIND_SET.has(value);
}

/** Which bucket a stored kind belongs to; null for a value this app does not write. */
export function bucketForKind(kind: string): CloudBucket | null {
  return KIND_TO_BUCKET.get(kind) ?? null;
}

/**
 * A URL/persisted filter value → the kinds a listing should include.
 *
 * `null` means "no kind filter at all". A bucket expands to its kinds; a bare
 * kind narrows to itself; `all`, an empty value or junk means everything. One
 * function answers this for the route, the page and the tests, so a bucket id
 * can never mean two different things on its two paths.
 */
export function kindFilterKinds(value: string | null | undefined): CloudFileKind[] | null {
  if (value === null || value === undefined) return null;
  const normalised = value.trim().toLowerCase();
  if (!normalised || normalised === "all") return null;
  if (isBucket(normalised)) return [...BUCKET_KINDS[normalised]];
  if (isKind(normalised)) return [normalised];
  return null;
}

/**
 * Several filter tokens at once, deduplicated, in canonical order.
 *
 * A chip can name a category and an exact type ("Documents, PDF"), and the two
 * overlap: `documents` already stands for `pdf`. The union is computed here so
 * the database gets a set of kinds, never a token it would have to interpret.
 * Unknown tokens are dropped rather than guessed — the same policy as
 * `kindFilterKinds`, so a stale bookmark can never widen a filter by accident.
 */
export function kindsForTokens(tokens: readonly string[]): CloudFileKind[] | null {
  if (!tokens.length) return null;
  const included = new Set<CloudFileKind>();
  for (const token of tokens) {
    const kinds = kindFilterKinds(token);
    if (kinds) for (const kind of kinds) included.add(kind);
  }
  return included.size ? BUCKETED_KINDS.filter((kind) => included.has(kind)) : null;
}

export type BucketTotals = Record<CloudBucket, { count: number; bytes: number }>;

/** Zero-filled totals per bucket, so a tile never has to branch on a missing row. */
export function bucketTotals(summary: readonly CloudKindSummary[]): BucketTotals {
  const out = Object.fromEntries(
    CLOUD_BUCKETS.map((bucket) => [bucket, { count: 0, bytes: 0 }]),
  ) as BucketTotals;
  for (const row of summary) {
    const bucket = bucketForKind(row.kind);
    if (!bucket) continue;
    out[bucket].count += row.count;
    out[bucket].bytes += row.bytes;
  }
  return out;
}

/**
 * The server's `groupBy` rows → the contract's summary.
 *
 * Unknown kinds are dropped rather than guessed into "others": this app writes
 * only the nine, and a row it cannot name is a row it cannot honestly count.
 * Duplicate kind rows are summed, so the mapper is safe even if a caller hands
 * it a concatenation of two queries.
 */
export function summariseKinds(
  rows: readonly { kind: string; count: number; bytes: number }[],
): CloudKindSummary[] {
  const merged = new Map<CloudFileKind, { count: number; bytes: number }>();
  for (const row of rows) {
    if (!isKind(row.kind)) continue;
    const current = merged.get(row.kind);
    if (current) {
      current.count += row.count;
      current.bytes += row.bytes;
    } else {
      merged.set(row.kind, { count: row.count, bytes: row.bytes });
    }
  }
  return [...merged].map(([kind, totals]) => ({ kind, ...totals }));
}
