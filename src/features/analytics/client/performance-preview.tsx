"use client";
import Link from "next/link";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkline } from "@/components/ui/sparkline";
import { EmptyState } from "@/components/ui/empty-state";
import { headlineMetrics, sparklinePoints } from "@/platform/performance-metrics";
import { formatNumber as n } from "@/features/attempts/domain";
import { shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";
import type { Analytics } from "@/platform/analytics";

/**
 * The dashboard's performance preview: awareness, not analysis.
 *
 * The full workspace lives at `/performance`; this panel exists so the daily
 * desk can say how the last results are moving without becoming a second
 * report. It holds one trend and three quiet readings — average, accuracy and
 * the gap to the target — as a ruled metadata row rather than a second KPI
 * strip. "Latest" deliberately appears only in the current-view strip above,
 * so no figure is stated twice.
 *
 * Every value still comes from `headlineMetrics`/`sparklinePoints`, the same
 * derivations the performance page's score band reads.
 */
export function PerformancePreview({
  analytics,
  loading,
  href = "/performance",
  onAdd,
}: {
  analytics: Analytics | null;
  /** Carried for signature parity with the analytics surfaces; the gap
   * figures below derive from analytics.target inside headlineMetrics. */
  target: number | null;
  loading: boolean;
  /** The performance address, carrying the current scope/filters. */
  href?: string;
  onAdd: () => void;
}) {
  const hasResults = !!analytics && analytics.pointCount > 0;

  return (
    <Panel
      dense
      icon="report"
      title="Performance"
      description="How your recent results are moving. The full analysis lives on its own page."
      descriptionClassName="max-sm:hidden"
      action={
        <Link
          href={href}
          aria-label="View performance"
          className="inline-flex h-9 shrink-0 items-center gap-attached whitespace-nowrap rounded-full px-grouped text-xs font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11"
        >
          <span className="hidden sm:inline">View performance</span>
          <PlainIcon name="arrowRight" size={12} aria-hidden="true" />
        </Link>
      }
    >
      <div className="px-region pb-region">
        {loading && !analytics ? (
          <div
            className="flex flex-col gap-grouped"
            aria-busy="true"
            role="status"
            aria-label="Loading your performance preview"
          >
            <span className="sr-only">Loading your performance preview</span>
            <Skeleton height={96} />
            <Skeleton height={36} />
          </div>
        ) : !hasResults || !analytics ? (
          <EmptyState
            scene="chart"
            title="No saved result yet."
            description="Once you log a mock, this panel shows your recent average, accuracy and the gap to your target."
            action={
              <Button size="sm" onClick={onAdd} icon={<PlainIcon name="plus" size={13} />}>
                Log a mock
              </Button>
            }
          />
        ) : (
          <PreviewBody analytics={analytics} />
        )}
      </div>
    </Panel>
  );
}

/** One trend, one caption, and a ruled row of readings. */
function PreviewBody({ analytics }: { analytics: Analytics }) {
  const { average, accuracy, targetGap } = headlineMetrics(analytics);
  const isFull = analytics.scope === "full";
  const points = sparklinePoints(analytics.trend.points);

  type Reading = {
    key: string;
    label: string;
    value: string;
    hint: string;
    tone?: "success" | "danger";
  };

  const readings: Reading[] = [
    {
      key: "average",
      label: "Average",
      value:
        average.value == null
          ? "—"
          : isFull && average.marks != null
            ? n(average.marks)
            : `${n(average.value)}%`,
      hint: average.hint,
    },
    {
      key: "accuracy",
      label: "Accuracy",
      value: accuracy.value == null ? "—" : `${n(accuracy.value)}%`,
      hint: accuracy.hint,
    },
    {
      key: "target-gap",
      label: "Target gap",
      value:
        targetGap.value == null
          ? "—"
          : `${targetGap.value > 0 ? "+" : ""}${n(targetGap.value)} pts`,
      hint: targetGap.hint,
      tone: targetGap.value == null ? undefined : targetGap.value >= 0 ? "success" : "danger",
    },
  ];

  return (
    <div className="grid items-center gap-region lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <Sparkline
          data={points.map((point) => ({
            value: point.percentage,
            date: shortDate(point.date),
          }))}
          color="text-chart-1"
          variant="area"
          height={96}
          suffix="%"
          format={{ maximumFractionDigits: 1 }}
          label="Recent scores by attempt date"
          className="w-full"
        />
        <p className="mt-attached text-xs leading-relaxed text-muted-foreground">
          {points.length > 1
            ? `Last ${points.length} results, by attempt date.`
            : "One result saved — a trend appears after the second."}
        </p>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-border border-t border-border pt-grouped lg:border-t-0 lg:pt-0">
        {readings.map((reading) => (
          <div key={reading.key} className="min-w-0 px-grouped first:pl-0 last:pr-0">
            <dt className="truncate text-xs text-muted-foreground">{reading.label}</dt>
            <dd
              className={cn(
                "mt-attached font-serif text-[18px] font-semibold leading-none tracking-[-0.02em] tabular-nums",
                reading.tone === "success" && "text-success",
                reading.tone === "danger" && "text-destructive",
              )}
            >
              {reading.value}
            </dd>
            <dd className="mt-attached line-clamp-2 text-xs leading-snug text-muted-foreground">
              {reading.hint}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
