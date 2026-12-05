"use client";

import * as React from "react";
import { Badge } from "@/components/badge";
import { Button, type ActionStatus } from "@/components/button";
import { Icon } from "@/components/icon";
import { NumberRoll } from "@/components/number-roll";
import { ProgressRing } from "@/components/progress-ring";
import {
  formatBytes,
  type CloudKindSummary,
  type CloudTrashView,
  type CloudUsageView,
} from "@/lib/storage/file-view";
import { bucketTotals, BUCKET_META, CLOUD_BUCKETS } from "@/lib/storage/kind-buckets";
import { cn } from "@/lib/utils";

/**
 * The library's storage meter, behind the header's info button.
 *
 *     (cloud) Storage                    ( 68% )
 *             170.2 GB of 250 GB used
 *             142 of 500 files
 *     [ ████████████████░░░ ]        ← categories, then the space left
 *     ● Documents            62.4 GB   34%
 *     ● Images               48.1 GB   19%
 *     ○ Free                 79.8 GB
 *     ( ── Empty Trash · 12.4 MB ── )
 *
 * **It paints no surface.** The one host is `Popover` in the masthead
 * (`storage-view.tsx`), and that panel already carries the surface a card
 * needs — `bg-popover`, a 16 px radius, a 1 px border ring and the padding.
 * Drawing a second card inside the panel would nest two borders around the
 * same content, so this component is the content itself. It reads as the
 * reference card because its host *is* the card.
 *
 *  - **It speaks this library's language.** `used`/`limit` are the real quota,
 *    `kinds` are the five buckets the page filters by, painted in the same
 *    `--chart-N` hues their tiles and legend already wear, so the card re-hues
 *    with the palette instead of pinning five pastels.
 *  - **The ring is the quota reading; the bar is its split.** Both are measured
 *    against the quota, so they can never disagree: at a third full the ring
 *    draws a third and the segments fill a third of the track, with the track's
 *    own remainder showing the space left. Drawing the segments against what is
 *    *stored* would fill the bar completely at any usage and read as "full"
 *    beside a ring saying 3 %.
 *  - **The legend carries the bytes**, and each bucket's share of what is
 *    stored beside them: "what is filling it" is asked in both units at once,
 *    and the bar's widths are no substitute for a number.
 *  - **It has no Upgrade.** There is no bigger plan to buy in this app — the
 *    quota is the deployment's. The one pill is the one real action: Empty
 *    Trash through the endpoint the Trash page uses, then a refresh, so the
 *    figures, the ledger and the count all move together. With nothing in
 *    Trash the pill is *absent* rather than disabled, because a button that
 *    promises space it cannot free is worse than no button. It stays mounted
 *    through its own success beat and retires when the refreshed figures say
 *    Trash is empty.
 *
 * **Small numbers stay visible.** Every file here is kilobytes against a 1 GB
 * quota, so a bar drawn strictly to scale would be a sub-pixel sliver. Each
 * segment that holds anything gets a 2 px floor, the same honesty the manager's
 * compact bar applies to its whole fill.
 */

const EASE = "var(--ease-out-soft, cubic-bezier(0.22,1,0.36,1))";

/** A chart slot as a CSS value — the palette's global identity for that hue. */
const hueVar = (hue: number) => `var(--chart-${hue})`;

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
  const [status, setStatus] = React.useState<ActionStatus>("idle");

  const totals = bucketTotals(summary);
  const stored = summary.reduce((sum, each) => sum + each.bytes, 0);
  const present = CLOUD_BUCKETS.filter((bucket) => totals[bucket].bytes > 0);

  const ratio =
    usage.quotaBytes > 0
      ? Math.min(1, usage.usedBytes / usage.quotaBytes)
      : 0;
  const percent = Math.round(ratio * 100);
  /* The arc follows the rounded percentage, never the raw fraction: at 23 KB
     against 1 GB a hairline arc still paints its round cap, which reads as a
     stray dot above a centre that says 0 %. The gauge and its number agree. */
  const arc = percent / 100;
  const remaining = Math.max(0, usage.quotaBytes - usage.usedBytes);

  // The same 75/90 thresholds the ledger uses, so the two surfaces never
  // disagree about whether the library is comfortable.
  const tone =
    percent >= 90
      ? "var(--destructive)"
      : percent >= 75
        ? "var(--warning)"
        : "var(--primary)";

  const runCleanUp = async () => {
    if (!onCleanUp) return;
    setStatus("pending");
    try {
      await onCleanUp();
      setStatus("success");
    } catch {
      // The route already raised a toast with the server's own sentence; the
      // button only needs to stop pretending it worked.
      setStatus("error");
    }
  };

  // Shown while there is something to reclaim, and for the beat its own
  // success takes — the refresh has already emptied Trash by then.
  const showCleanUp =
    Boolean(onCleanUp) && (trash.files > 0 || status !== "idle");

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      {/* ── the heading, the readings, the ring ─────────── */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.01em] text-foreground">
            <Icon name="cloud" size={17} className="text-primary" />
            Storage
          </h2>
          <p className="mt-1 text-[12px] tabular-nums text-muted-foreground">
            {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)}{" "}
            used
          </p>
          <p className="mt-0.5 text-[11.5px] tabular-nums text-muted-foreground">
            {usage.usedFiles} of {usage.quotaFiles} files
            {trash.files > 0 ? (
              <span className="text-muted-foreground/75">
                {" · "}
                {formatBytes(trash.bytes)} in Trash
              </span>
            ) : null}
          </p>
          {percent >= 75 ? (
            <Badge
              tone={percent >= 90 ? "danger" : "warning"}
              size="sm"
              className="mt-1.5"
            >
              {percent >= 90 ? "Nearly full" : "Getting full"}
            </Badge>
          ) : null}
        </div>

        {/* The one meter: a real percentage with a readable value, its number
            already said in bytes beside it. */}
        <span
          role="meter"
          aria-label="Cloud storage used"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% used — ${formatBytes(usage.usedBytes)} of ${formatBytes(usage.quotaBytes)}`}
          className="relative grid size-[62px] shrink-0 place-items-center"
        >
          <ProgressRing progress={arc} size={62} color={tone} />
          <span
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center"
          >
            <NumberRoll
              value={percent}
              suffix="%"
              className="text-[13px] font-semibold tabular-nums text-foreground"
            />
          </span>
        </span>
      </div>

      {/* ── what is filling it: one segment per category, quota-relative ── */}
      <div
        aria-hidden="true"
        className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-muted"
      >
        {present.map((bucket) => {
          const share =
            usage.quotaBytes > 0
              ? (totals[bucket].bytes / usage.quotaBytes) * 100
              : 0;
          return (
            <span
              key={bucket}
              className="h-full min-w-[2px] shrink-0 first:rounded-l-full last:rounded-r-full motion-reduce:transition-none"
              style={{
                width: `${share}%`,
                backgroundColor: hueVar(BUCKET_META[bucket].hue),
                transition: `width 600ms ${EASE}`,
              }}
            />
          );
        })}
      </div>

      {/* ── the split, in bytes, and the space left ────── */}
      {present.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {present.map((bucket) => {
            const { bytes } = totals[bucket];
            const share = stored > 0 ? Math.round((bytes / stored) * 100) : 0;
            return (
              <li key={bucket} className="flex items-center gap-2 text-[12.5px]">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: hueVar(BUCKET_META[bucket].hue) }}
                />
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {BUCKET_META[bucket].label}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  <span className="text-foreground">
                    {formatBytes(bytes)}
                  </span>
                  <span className="ml-2 text-[11px] text-muted-foreground">
                    {share}%
                  </span>
                </span>
              </li>
            );
          })}
          <li className="flex items-center gap-2 text-[12.5px]">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-foreground/15"
            />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              Free
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">
              {formatBytes(remaining)}
            </span>
          </li>
        </ul>
      ) : (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Nothing stored yet — upload something and the split appears here.
        </p>
      )}

      {/* ── the one action, and only when it can actually free space ── */}
      {showCleanUp ? (
        <Button
          type="button"
          variant="primary"
          size="md"
          status={status}
          statusLabels={{
            idle: `Empty Trash · ${formatBytes(trash.bytes)}`,
            pending: "Emptying Trash",
            success: "Trash emptied",
            error: "Try again",
          }}
          disabled={status === "pending"}
          onReset={() => setStatus("idle")}
          onClick={() => void runCleanUp()}
          className="w-full"
        />
      ) : trash.files === 0 ? (
        /* The pill is absent because there is nothing to reclaim; say so, or a
           missing button reads as a broken one. */
        <p className="text-[11.5px] text-muted-foreground">
          Trash is empty — nothing to reclaim.
        </p>
      ) : null}
    </div>
  );
}

export default StorageMeterCard;
