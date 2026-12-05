"use client";

import * as React from "react";
import { Storage } from "@/components/storage";
import type { CloudKindSummary, CloudTrashView, CloudUsageView } from "@/lib/storage/file-view";
import { bucketTotals, BUCKET_META, CLOUD_BUCKETS } from "@/lib/storage/kind-buckets";
import { cn } from "@/lib/utils";

/**
 * The library's storage meter, inside the file-manager view.
 *
 * Built on Hairline's `storage` block (`components/storage.tsx`, installed from
 * `@hairline/storage`): Pack the raccoon leans on a suitcase that bulges at
 * 90 %, the numbers roll, and the split bar says what the space is used by.
 * What this wrapper owns is everything that block cannot know:
 *
 *  - **It speaks this library's language.** `used`/`limit` are the real quota,
 *    `kinds` are the five buckets the page filters by, coloured with the same
 *    `--chart-N` hues the ledger and the category tiles already use, so the
 *    card re-hues with the palette instead of pinning five pastels.
 *  - **It is the meter for a listing, next to the files.** The page's overview
 *    keeps its ledger (ring, file cap, Trash). Here the card is deliberately
 *    compact: the whole block is capped at half the width so the stage reads
 *    as a scene rather than a hero image, its 28 px card is flattened to the
 *    listing's 12 px sections, and `!max-w-none` beats the block's own
 *    arbitrary `max-w-[380px]` (which equal specificity would tie with).
 *  - **The stage is painted in both themes.** The block's stage is a solid
 *    `--primary` band. On this app's ink palette that is white, and the art's
 *    keyed background came from a light render, so the scene would float in
 *    a white rectangle. The stage therefore takes the same `bg-[image:…]`
 *    linear-gradient pair `components/icon-drive.tsx` uses — white in light,
 *    near-black in dark — with the carousel slats kept in light.
 *  - **It has no Upgrade.** There is no bigger plan to buy in this app — the
 *    quota is the deployment's. `onUpgrade` is never passed, which is what
 *    removes the button (and with it the "roomy trunk" state), rather than
 *    styling a control that would have nowhere to go.
 *  - **Clean up is real.** Its one action empties Trash through the same
 *    endpoint the Trash page uses, then refreshes the listing so the figures,
 *    the ledger and the count all move together. With nothing in Trash the
 *    action is simply absent, because a button that promises space it cannot
 *    free is worse than no button.
 *
 * **The split is a share, not a speck.** Every file in this library is a few
 * kilobytes against a 1 GB quota, so a bar drawn against the quota would be
 * invisible. The block's bar is the QUOTA meter; the legend underneath is
 * where the composition shows, as percentages of what is stored — which is
 * the question "what is filling it" actually asks.
 */

/**
 * The stage's colour is the block's own.
 *
 * It is a solid `--primary` band written as an inline style, which in this app
 * means ink in the light theme and a pale stage in the dark one. That inversion
 * is deliberate in the block (a lit stage, a dark scene) and an inline style
 * cannot be beaten by a utility without `!important` gymnastics — so it is left
 * exactly as shipped rather than half-overridden.
 */

export function StorageMeterCard({
  usage,
  summary,
  trash,
  onCleanUp,
  className,
}: {
  usage: CloudUsageView;
  summary: CloudKindSummary[];
  trash: CloudTrashView;
  /** Empty Trash, then refresh. Absent when Trash already is. */
  onCleanUp?: () => Promise<unknown>;
  className?: string;
}) {
  const totals = bucketTotals(summary);
  const stored = summary.reduce((sum, each) => sum + each.bytes, 0);

  const kinds = CLOUD_BUCKETS.filter((bucket) => totals[bucket].bytes > 0).map(
    (bucket) => ({
      id: bucket,
      label: BUCKET_META[bucket].label,
      bytes: totals[bucket].bytes,
      // The bucket's own hue, the one its tile and legend already wear.
      color: `var(--chart-${BUCKET_META[bucket].hue})`,
      /* The block owns the label markup, so its share of what is stored is
         appended to the label rather than drawn as a second element. */
      share: stored > 0 ? Math.round((totals[bucket].bytes / stored) * 100) : 0,
    }),
  );

  const cleanUpProps =
    onCleanUp && trash.files > 0
      ? {
          onCleanUp,
          cleanUpLabel: `Empty Trash · ${formatShort(trash.bytes)}`,
        }
      : {};

  return (
    <div className={cn("min-w-0", className)}>
      {/* The block sizes and paints itself: one compact card, its own 380 px
          column, at the listing's flatter radius. Stretching it to the full
          listing width is what turned the stage into a hero image — the shrink
          is the "compact version", not a crop of the artwork. Its stage colour
          follows `--primary`, which is ink here in light and a pale stage in
          dark: that inversion is the block's own design, so it is left alone. */}
      <Storage
        used={usage.usedBytes}
        limit={usage.quotaBytes}
        kinds={kinds.map(({ id, label, bytes, color, share }) => ({
          id,
          label: `${label} · ${share}%`,
          bytes,
          color,
        }))}
        className="rounded-xl"
        {...cleanUpProps}
      />
    </div>
  );
}

/** Bytes for the button's label, in the compact units this page uses everywhere. */
function formatShort(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export default StorageMeterCard;
