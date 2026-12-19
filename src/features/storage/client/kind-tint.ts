import {
  BUCKET_META,
  bucketForKind,
  isBucket,
  type CloudBucket,
} from "@/features/storage/kind-buckets";
import type { CloudFileKind } from "@/features/storage/keys-core";

/**
 * The one tint recipe for a file kind or a category bucket.
 *
 * The screenshot's tiles lean on five fixed pastels. A fixed colour cannot
 * survive six palettes and a dark theme, so each hue is mixed with the LIVE
 * surface token instead: `--chart-N` at 14 % over `--card`. In light that is a
 * pale wash, in dark a tinted near-black, and switching palette re-hues the
 * whole row without touching a component. The ink is the chart hue itself,
 * which is the palette's global identity for that measure, never remapped.
 *
 * `solid` is for the stacked usage bar, where a 14 % wash would disappear.
 */
export type KindTint = {
  /** A pale surface for a glyph tile. */
  wash: string;
  /** One step stronger, for a hover or an active tile. */
  strong: string;
  /** The chart hue, for the glyph. */
  ink: string;
  /** The chart hue at full strength, for a bar segment. */
  solid: string;
};

export function kindTint(value: CloudBucket | CloudFileKind): KindTint {
  const bucket = isBucket(value) ? value : (bucketForKind(value) ?? "others");
  const hue = BUCKET_META[bucket].hue;
  return {
    wash: `color-mix(in oklab, var(--chart-${hue}) 14%, var(--card))`,
    strong: `color-mix(in oklab, var(--chart-${hue}) 24%, var(--card))`,
    ink: `var(--chart-${hue})`,
    solid: `var(--chart-${hue})`,
  };
}

/** The folder accent, deliberately not a chart hue: a folder is a place, not a type. */
export const FOLDER_TINT = {
  wash: "color-mix(in oklab, var(--primary) 10%, var(--card))",
  ink: "var(--primary)",
} as const;
