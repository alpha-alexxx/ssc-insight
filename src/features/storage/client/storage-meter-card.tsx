"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button, type ActionStatus } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { NumberRoll } from "@/components/ui/number-roll";
import { ProgressRing } from "@/components/ui/progress-ring";
import {
  formatBytes,
  type CloudKindSummary,
  type CloudTrashView,
  type CloudUsageView,
} from "@/features/storage/file-view";
import { bucketTotals, BUCKET_META, CLOUD_BUCKETS } from "@/features/storage/kind-buckets";
import { cn } from "@/components/ui/class-names";

/**
 * The library's storage meter, behind the header's info button.
 *
 * **It paints no surface.** `StorageUsageDialog` supplies the host for both the
 * Storage page and the account menu. Drawing another bordered card inside that
 * dialog would nest two frames around the same content, so this component is
 * the content itself.
 *
 *  - **It speaks this library's language.** `used`/`limit` are the real quota,
 *    `kinds` are the five buckets the page filters by, painted in the same
 *    `--chart-N` hues their tiles and legend already wear.
 *  - **The ring is the quota reading; the bar is its split.** Both are measured
 *    against the quota, so they can never disagree.
 *  - **The legend carries the bytes**, and each bucket's share of what is
 *    stored beside them.
 *  - **It has no Upgrade.** There is no bigger plan to buy in this app — the
 *    quota is the deployment's. The one pill is the one real action: Empty
 *    Trash.
 *
 * **Small numbers stay visible.** Every file here is kilobytes against a 1 GB
 * quota, so a bar drawn strictly to scale would be a sub-pixel sliver. Each
 * segment that holds anything gets a 2 px floor.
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
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const totals = bucketTotals(summary);
  const stored = summary.reduce((sum, each) => sum + each.bytes, 0);
  const present = CLOUD_BUCKETS.filter((bucket) => totals[bucket].bytes > 0);

  const ratio = usage.quotaBytes > 0 ? Math.min(1, usage.usedBytes / usage.quotaBytes) : 0;
  const percent = Math.round(ratio * 100);
  /* The arc follows the rounded percentage, never the raw fraction: at 23 KB
     against 1 GB a hairline arc still paints its round cap, which reads as a
     stray dot above a centre that says 0 %. The gauge and its number agree. */
  const arc = percent / 100;
  const remaining = Math.max(0, usage.quotaBytes - usage.usedBytes);

  // The same 75/90 thresholds the ledger uses, so the two surfaces never
  // disagree about whether the library is comfortable.
  const tone =
    percent >= 90 ? "var(--destructive)" : percent >= 75 ? "var(--warning)" : "var(--primary)";

  const runCleanUp = async () => {
    if (!onCleanUp) return;
    setStatus("pending");
    try {
      await onCleanUp();
      setStatus("success");
      setConfirmOpen(false);
    } catch {
      // The route already raised a toast with the server's own sentence; the
      // button only needs to stop pretending it worked.
      setStatus("error");
    }
  };

  // Shown while there is something to reclaim, and for the beat its own
  // success takes — the refresh has already emptied Trash by then.
  const showCleanUp = Boolean(onCleanUp) && (trash.files > 0 || status !== "idle");

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      {/* ── the heading, the readings, the ring ─────────── */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.01em] text-foreground">
            <Icon name="cloud" size={17} className="text-primary" />
            Storage
          </h2>
          <p className="mt-1.5 text-[12px] tabular-nums text-muted-foreground">
            {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)} used
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {usage.usedFiles} of {usage.quotaFiles} files
            {trash.files > 0 ? (
              <span className="text-muted-foreground/75">
                {" · "}
                {formatBytes(trash.bytes)} in Trash
              </span>
            ) : null}
          </p>
          {percent >= 75 ? (
            <Badge tone={percent >= 90 ? "danger" : "warning"} size="sm" className="mt-2">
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
          <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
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
          const share = usage.quotaBytes > 0 ? (totals[bucket].bytes / usage.quotaBytes) * 100 : 0;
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
        <ul className="flex flex-col gap-2.5">
          {present.map((bucket) => {
            const { bytes } = totals[bucket];
            const share = stored > 0 ? Math.round((bytes / stored) * 100) : 0;
            return (
              <li key={bucket} className="flex items-center gap-2.5 text-[12.5px]">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: hueVar(BUCKET_META[bucket].hue) }}
                />
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {BUCKET_META[bucket].label}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  <span className="text-foreground">{formatBytes(bytes)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{share}%</span>
                </span>
              </li>
            );
          })}
          <li className="flex items-center gap-2.5 text-[12.5px]">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-foreground/15" />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">Free</span>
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
          variant="destructive"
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
          onClick={() => setConfirmOpen(true)}
          className="w-full"
        />
      ) : trash.files === 0 ? (
        /* The pill is absent because there is nothing to reclaim; say so, or a
           missing button reads as a broken one. */
        <p className="text-xs text-muted-foreground">Trash is empty — nothing to reclaim.</p>
      ) : null}

      <Dialog
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!next && status !== "pending") setConfirmOpen(false);
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Empty entire Trash?</DialogTitle>
            <DialogDescription>
              Every record currently in Trash will be erased immediately. Export a backup first if
              you might need any of them.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="overflow-hidden rounded-xl border border-border/80 bg-accent/40 shadow-2xs">
              <div className="flex items-center gap-2.5 p-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-xl border border-border bg-background text-foreground shadow-2xs"
                >
                  <Icon name="trash" size={15} className="text-destructive" />
                </span>
                <div className="grid min-w-0 flex-1 text-left">
                  <span className="truncate text-xs font-semibold leading-tight text-foreground">
                    {trash.files} trashed {trash.files === 1 ? "file" : "files"} (
                    {formatBytes(trash.bytes)}) &amp; all other Trash
                  </span>
                  <span className="mt-0.5 text-xs leading-tight text-muted-foreground">
                    Mocks, tasks, custom exams, groups, cloud files, journal entries, and letters
                  </span>
                </div>
                <span className="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-xs font-semibold tracking-tight text-warning">
                  Irreversible
                </span>
              </div>
              <div className="h-px w-full bg-border/70" aria-hidden="true" />
              <div className="flex items-center gap-2 bg-background/50 px-2.5 py-2 text-xs text-muted-foreground">
                <Icon name="clock" size={14} className="shrink-0" />
                <span>This action is immediate and cannot be undone.</span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={status === "pending"}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              loading={status === "pending"}
              disabled={status === "pending"}
              onClick={() => void runCleanUp()}
            >
              Empty Trash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default StorageMeterCard;
