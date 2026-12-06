"use client";

import * as React from "react";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { formatBytes, type CloudKindSummary } from "@/lib/storage/file-view";
import {
  bucketTotals,
  BUCKET_META,
  CLOUD_BUCKETS,
  type CloudBucket,
} from "@/lib/storage/kind-buckets";
import { kindTint } from "@/components/shared/files/kind-tint";

/**
 * The five categories, as one filter band.
 *
 * Counts and bytes come from the server's library-wide summary, and clicking a
 * tile opens exactly that set — which is why the filter is a server query and
 * not a client-side hide. The wash is the bucket's chart hue mixed with the
 * live surface, so the row re-hues with the palette and follows dark mode
 * instead of pinning five pastels that only work on a white page.
 *
 * A pressed tile is a toggle: clicking the active category returns to
 * everything, which is the only way back that does not require hunting for a
 * "clear" control.
 */

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

export function StorageCategories({
  summary,
  kind,
  onPick,
  className,
}: {
  summary: CloudKindSummary[];
  /** The canonical filter token currently applied. */
  kind: string;
  onPick: (bucket: CloudBucket) => void;
  className?: string;
}) {
  const totals = bucketTotals(summary);

  return (
    <section aria-label="Browse the library by category" className={className}>
      {/*
        items-stretch + h-full on the button: every tile in a row shares the
        row's height, so a longer count line can never leave one tile shorter
        than its neighbours. gap-3 matches the recent-files grid, so the whole
        page reads on one gutter.
      */}
      <ul className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CLOUD_BUCKETS.map((bucket) => {
          const meta = BUCKET_META[bucket];
          const tint = kindTint(bucket);
          const active = kind === bucket;
          const { count, bytes } = totals[bucket];

          return (
            <li key={bucket} className="min-w-0">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onPick(bucket)}
                className={cn(
                  "flex h-full w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl bg-card p-3.5 text-left",
                  "ring-1 ring-inset ring-border/70 transition-[transform,box-shadow,background-color] duration-150 ease-out motion-reduce:transition-none",
                  "hover:-translate-y-px hover:ring-border",
                  active && "bg-primary/[0.04] ring-primary/50",
                  FOCUS,
                )}
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-lg"
                  style={{ backgroundColor: tint.wash }}
                >
                  <Icon
                    name={meta.icon}
                    size={16}
                    style={{ color: tint.ink }}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-medium leading-snug text-foreground">
                    {meta.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] tabular-nums leading-snug text-muted-foreground">
                    {count === 0
                      ? "Empty"
                      : `${count} ${count === 1 ? "file" : "files"} · ${formatBytes(bytes)}`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
