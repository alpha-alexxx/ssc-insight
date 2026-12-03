"use client";

import * as React from "react";
import Link from "next/link";
import { Badge } from "@/components/badge";
import { NumberRoll } from "@/components/number-roll";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import {
  formatBytes,
  type CloudKindSummary,
  type CloudTrashView,
  type CloudUsageView,
} from "@/lib/storage/file-view";
import {
  bucketTotals,
  BUCKET_META,
  CLOUD_BUCKETS,
} from "@/lib/storage/kind-buckets";
import { StorageStatusPill } from "./storage-status";

/**
 * How full the library is, and what is filling it.
 *
 * The screenshot puts a storage card in a side rail. A rail would nest inside
 * this app's sidebar, so the meter becomes the page's hero instead: one gauge,
 * the absolute readings, the split by category, and the live state of the
 * bucket. Everything here is measured — no plan narrative, no upgrade, and no
 * invented "you are running out" until usage actually crosses the threshold.
 *
 * The ring is a gauge for a real percentage, not decoration: it carries
 * `role="meter"` and a readable value, and the figures beside it say the same
 * thing in bytes so the number never floats without context.
 */

const EASE = "var(--ease-out-soft, cubic-bezier(0.22,1,0.36,1))";

/** A chart slot as a CSS value — the palette's global identity for that hue. */
const hueVar = (hue: number) => `var(--chart-${hue})`;

function Reading({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5">
        <span className="text-[15px] font-medium tabular-nums text-foreground">
          {value}
        </span>
        <span className="min-w-0 truncate text-[11px] text-muted-foreground">
          {hint}
        </span>
      </dd>
    </div>
  );
}

function StorageRing({ percent, tone }: { percent: number; tone: string }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <span className="relative grid size-[84px] shrink-0 place-items-center">
      <svg viewBox="0 0 88 88" className="size-full -rotate-90" aria-hidden="true">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="7"
          className="stroke-muted"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          stroke={tone}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{
            transition: `stroke-dashoffset 700ms ${EASE}, stroke 300ms ${EASE}`,
          }}
        />
      </svg>
      <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
        <NumberRoll
          value={Math.round(clamped)}
          suffix="%"
          className="text-[17px] font-semibold tabular-nums text-foreground"
        />
      </span>
    </span>
  );
}

export function StorageLedger({
  usage,
  summary,
  trash,
  enabled,
  className,
}: {
  usage: CloudUsageView;
  summary: CloudKindSummary[];
  trash: CloudTrashView;
  /** False only on an unconfigured deployment, which never reaches this card. */
  enabled: boolean;
  className?: string;
}) {
  const percent =
    usage.quotaBytes > 0 ? (usage.usedBytes / usage.quotaBytes) * 100 : 0;
  const rounded = Math.round(percent);
  const nearlyFull = rounded >= 90;
  const gettingFull = !nearlyFull && rounded >= 75;

  const tone = nearlyFull
    ? "var(--destructive)"
    : gettingFull
      ? "var(--warning)"
      : "var(--primary)";

  const totals = bucketTotals(summary);
  const present = CLOUD_BUCKETS.filter(
    (bucket) => totals[bucket].bytes > 0 || totals[bucket].count > 0,
  );
  const remaining = Math.max(0, usage.quotaBytes - usage.usedBytes);
  const fileShare =
    usage.quotaFiles > 0
      ? Math.min(100, (usage.usedFiles / usage.quotaFiles) * 100)
      : 0;

  return (
    <section
      aria-label="Storage usage"
      className={cn(
        "rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
    >
      <div className="grid lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        {/* ── the gauge and the absolute figure ─────────── */}
        <div className="flex items-center gap-4 border-b border-border p-4 sm:p-5 lg:border-b-0 lg:border-r">
          <div
            role="meter"
            aria-label="Cloud storage used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rounded}
            aria-valuetext={`${rounded}% used — ${formatBytes(usage.usedBytes)} of ${formatBytes(usage.quotaBytes)}`}
            className="flex items-center gap-4"
          >
            <StorageRing percent={percent} tone={tone} />
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-foreground">
                {nearlyFull
                  ? "Nearly full"
                  : gettingFull
                    ? "Getting full"
                    : "Plenty of room"}
              </p>
              <p className="mt-0.5 text-[12px] tabular-nums text-muted-foreground">
                {formatBytes(usage.usedBytes)} of{" "}
                {formatBytes(usage.quotaBytes)}
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                {remaining > 0
                  ? `${formatBytes(remaining)} free`
                  : "No space left"}
              </p>
              {nearlyFull || gettingFull ? (
                <Badge
                  tone={nearlyFull ? "danger" : "warning"}
                  size="sm"
                  className="mt-2"
                >
                  {nearlyFull ? "Clean up soon" : "Watch the next upload"}
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        {/* ── the readings and the split ────────────────── */}
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Reading
              label="Used"
              value={formatBytes(usage.usedBytes)}
              hint={`of ${formatBytes(usage.quotaBytes)}`}
            />
            <div className="min-w-0">
              <dt className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Files
              </dt>
              <dd className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                <span className="text-[15px] font-medium tabular-nums text-foreground">
                  {usage.usedFiles}
                </span>
                <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                  of {usage.quotaFiles}
                </span>
              </dd>
              {/* The file-count cap is a second, quieter meter: a library can
                  be full on count while the bytes look comfortable. It lives
                  inside its own reading rather than as a second full-width bar
                  under the figures, where it read as a stray rule. */}
              <div
                aria-hidden="true"
                className="mt-1.5 h-1 w-full max-w-[84px] overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-foreground/25"
                  style={{
                    width: `${Math.max(fileShare, usage.usedFiles > 0 ? 2 : 0)}%`,
                    transition: `width 600ms ${EASE}`,
                  }}
                />
              </div>
            </div>
            <Reading
              label="In Trash"
              value={trash.files > 0 ? formatBytes(trash.bytes) : "Empty"}
              hint={
                trash.files > 0
                  ? `${trash.files} ${trash.files === 1 ? "file" : "files"} · 15-day window`
                  : "nothing to reclaim"
              }
            />
          </dl>

          <div>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
              aria-hidden="true"
            >
              {present.map((bucket) => {
                // Share of the QUOTA, not of the used bytes: the bar then
                // agrees with the ring above it (a third full, a third drawn)
                // instead of filling the whole track and reading as "full".
                const share =
                  usage.quotaBytes > 0
                    ? (totals[bucket].bytes / usage.quotaBytes) * 100
                    : 0;
                if (share <= 0) return null;
                return (
                  <span
                    key={bucket}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    style={{
                      width: `${share}%`,
                      backgroundColor: hueVar(BUCKET_META[bucket].hue),
                    }}
                  />
                );
              })}
            </div>
            <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
              {present.map((bucket) => (
                <li
                  key={bucket}
                  className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: hueVar(BUCKET_META[bucket].hue),
                    }}
                  />
                  <span className="font-medium text-foreground">
                    {BUCKET_META[bucket].label}
                  </span>
                  <span className="tabular-nums">
                    {formatBytes(totals[bucket].bytes)}
                  </span>
                </li>
              ))}
              {present.length === 0 ? (
                <li className="text-[11.5px] text-muted-foreground">
                  Nothing stored yet — upload something and the split appears
                  here.
                </li>
              ) : null}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3">
            <StorageStatusPill enabled={enabled} detail />
            <Link
              href="/trash"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {trash.files > 0 ? "Free up space" : "Open Trash"}
              <Icon name="arrowRight" size={11} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
