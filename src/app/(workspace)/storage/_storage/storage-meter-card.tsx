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
 * `@hairline/storage`) — the rolling numbers, the split bar by kind and the
 * Clean-up action — with the animated stage switched OFF. The block ships a
 * raccoon and a suitcase to make "nearly full" feel like something; here the
 * card sits between the filter band and the files, where a picture of a
 * raccoon would push the actual library down the page to say something the
 * numbers already say. `showStage={false}` is a local adaptation on the block
 * (documented in its props), not a crop or a CSS hack.
 *
 *  - **It speaks this library's language.** `used`/`limit` are the real quota,
 *    `kinds` are the five buckets the page filters by, coloured with the same
 *    `--chart-N` hues the ledger and the category tiles already use, so the
 *    card re-hues with the palette instead of pinning five pastels.
 *  - **It is a strip, not a panel.** The heading, the used-of-limit reading,
 *    the split bar and the legend are the whole card; the block's 28 px radius
 *    is flattened to the listing's 12 px, and its 380 px column is kept so the
 *    strip reads as a strip rather than stretching across the page.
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
      {/* `showStage={false}` is the whole difference from the registry block:
          the same rolling figures, split bar, legend and Clean-up action, in a
          strip that does not push the library down the page. With no scene to
          frame, the block's 380 px column is not needed either — a meter strip
          spans the listing it measures — and `max-w-none!` is the trailing
          important Tailwind v4 requires to beat the block's own arbitrary
          `max-w-[380px]`. Its 28 px radius is flattened to the listing's 12 px. */}
      <Storage
        used={usage.usedBytes}
        limit={usage.quotaBytes}
        kinds={kinds.map(({ id, label, bytes, color, share }) => ({
          id,
          label: `${label} · ${share}%`,
          bytes,
          color,
        }))}
        showStage={false}
        className="max-w-none! rounded-xl"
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
