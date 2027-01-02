"use client";

import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { StudyContextControl } from "@/app/(workspace)/_shell/study-context-control";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { useSlowFlag } from "@/components/ui/hooks/use-slow-flag";
import { ScoreMetrics } from "./score-metrics";
import { FindingsPanel } from "./findings-panel";
import { TrendPanel } from "./trend-panel";
import { RadarPanel } from "./radar-panel";
import { AttemptBreakdownPanel } from "./attempt-breakdown-panel";
import { DistributionPanel } from "./distribution-panel";
import { SubjectDeepDive } from "./subject-deep-dive";
import { Swap } from "@/components/ui/motion-swap";
import type { DashboardScope, Filters } from "@/features/attempts/domain";
import { findings, isSingleResult } from "@/platform/performance-metrics";
import type { Analytics } from "@/platform/analytics";
import { cn } from "@/components/ui/class-names";

/**
 * `/performance` — the dedicated analytical workspace.
 *
 * The dashboard answers "what should I do today"; this page answers "how am I
 * improving, where am I weak". The scope tabs and filters that used to sit on
 * the dashboard live here, so the two surfaces no longer compete for the same
 * first screen.
 *
 * Order is deliberate: the KPI band states where you are, the findings name
 * what the numbers show, and the charts below are the evidence a reader can
 * check them against — trend, subject shape, outcome mix, distribution, then
 * the per-subject drill-down. Every figure reads the one analytics payload
 * the shell already holds; the shared derivations live in
 * `@/platform/performance-metrics` so a number shown here and on the dashboard
 * preview cannot diverge.
 */

function SectionDivider({
  icon,
  title,
  subtitle,
}: {
  icon: Parameters<typeof PlainIcon>[0]["name"];
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 pt-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <PlainIcon name={icon} size={13} tone="primary" />
        <span>{title}</span>
      </span>
      <span className="h-px flex-1 bg-border/80" aria-hidden="true" />
      {subtitle && (
        <span className="hidden text-xs text-muted-foreground/80 sm:inline">{subtitle}</span>
      )}
    </div>
  );
}

export function PerformanceView({
  analytics,
  loading,
  isFetching,
  error,
  onRetry,
  controls,
  scope,
  filters,
  onAdd,
}: {
  analytics: Analytics | null;
  loading: boolean;
  /** True while refetching new scope/filter analytics (including under keepPreviousData). */
  isFetching?: boolean;
  /** Present when the analytics query failed. */
  error?: string;
  onRetry?: () => void;
  /** The scope + filter control row, owned by the shell's workspace state. */
  controls: ReactNode;
  /** The view the analytics were projected for — echoed to the focused AI
   * insight so the coach expands the exact numbers on screen. */
  scope: DashboardScope;
  filters: Filters;
  onAdd: () => void;
}) {
  const empty = !!analytics && analytics.pointCount === 0;
  const singleResult = !!analytics && isSingleResult(analytics);
  const isRefreshing = useSlowFlag(Boolean((isFetching ?? loading) && analytics));

  return (
    /* A plain, shrinkable column. The page used to be wrapped in a
       hideScrollbar ScrollArea; its viewport is `overflow: scroll` on both
       axes, so any panel that measured a hair wider than the column made the
       whole page pan sideways and left a blank strip on the right. Every
       panel below is `min-w-0` and sizes from its own container instead. */
    <div className="w-full min-w-0 space-y-4 sm:space-y-5">
      <PageHeader
        title="Performance"
        description="Track your mock results, spot score trends, and isolate weak subjects."
        meta={
          analytics && analytics.pointCount > 0 ? (
            <span className="font-medium tabular-nums text-foreground">
              {analytics.pointCount} mock
              {analytics.pointCount === 1 ? "" : "s"} analyzed
            </span>
          ) : undefined
        }
        actions={
          <>
            <StudyContextControl />
            <Button variant="primary" size="sm" onClick={onAdd} className="gap-1.5 shadow-2xs">
              <PlainIcon name="plus" size={14} tone="current" />
              <span>Add mock</span>
            </Button>
          </>
        }
      />

      {/* ── Scope & Filter Toolbar Surface ── */}
      <section
        aria-label="Analytics filters"
        className="relative overflow-hidden rounded-2xl bg-card px-3.5 py-3 text-card-foreground shadow-[inset_0_0_0_1px_var(--border)] sm:px-5 sm:py-3.5"
      >
        {controls}

        {/* Non-shifting refresh status pill when re-evaluating scope/filters */}
        {isRefreshing && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2.5 flex items-center gap-2 border-t border-border/70 pt-2 text-xs font-medium text-muted-foreground sm:mt-0 sm:border-t-0 sm:pt-0 sm:absolute sm:right-4 sm:top-3"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/95 px-2.5 py-0.5 shadow-2xs backdrop-blur-xs">
              <Spinner size="xs" />
              <span>Updating results…</span>
            </span>
          </div>
        )}
      </section>

      {/* ── Main Analytical Workspace ── */}
      {error && analytics ? (
        <Alert
          tone="warning"
          title="Could not refresh performance results"
          action={
            onRetry ? (
              <Button size="sm" variant="outline" onClick={onRetry}>
                Try again
              </Button>
            ) : undefined
          }
        >
          <p>{error}</p>
        </Alert>
      ) : null}
      <div
        className={cn(
          "transition-opacity duration-150 motion-reduce:transition-none",
          isRefreshing && "pointer-events-none opacity-60",
        )}
      >
        <Swap swapKey={analytics?.scope ?? (error ? "error" : "none")}>
          {error && !analytics ? (
            <section className="min-w-0 rounded-2xl bg-card p-6 text-card-foreground shadow-[inset_0_0_0_1px_var(--border)] sm:p-10">
              <EmptyState
                scene="offline"
                title="Performance analytics could not be loaded"
                description={error || "Check your connection, then try again."}
                action={
                  onRetry
                    ? {
                        label: "Try again",
                        icon: <PlainIcon name="refresh" size={14} />,
                        onAction: onRetry,
                      }
                    : undefined
                }
              />
            </section>
          ) : empty ? (
            <section className="min-w-0 rounded-2xl bg-card p-6 text-card-foreground shadow-[inset_0_0_0_1px_var(--border)] sm:p-10">
              <EmptyState
                scene="chart"
                title="No saved result matches this view"
                description="Log a new mock attempt or widen the exam and date filters above to see your performance breakdown."
                action={{
                  label: "Log a mock",
                  icon: <PlainIcon name="plus" size={14} />,
                  onAction: onAdd,
                }}
              />
            </section>
          ) : analytics ? (
            <div className="min-w-0 space-y-4 sm:space-y-5">
              {/* 1. KPI Band & Automated Findings */}
              <ScoreMetrics analytics={analytics} />

              <FindingsPanel findings={findings(analytics)} scope={scope} filters={filters} />

              {/* Single-result notice — explains why multi-mock curves need a 2nd data point */}
              {singleResult && (
                <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-accent/30 p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3">
                  <div className="flex items-start gap-3 sm:items-center">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl border border-border bg-background text-foreground shadow-2xs sm:mt-0">
                      <PlainIcon name="sparkles" size={15} tone="primary" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold leading-snug text-foreground">
                        Baseline established with 1 mock result
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                        The summary above is exact, but trend lines, score distributions, and pace
                        comparisons unlock more honest signals once you log a second attempt.
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end">
                    <Button variant="outline" size="sm" onClick={onAdd} className="gap-1.5">
                      <PlainIcon name="plus" size={13} />
                      <span>Log second mock</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* 2. Score Trajectory & Subject Balance */}
              <SectionDivider
                icon="chart"
                title="Trajectory & subject shape"
                subtitle="Progress over time and balance across sections"
              />

              <TrendPanel analytics={analytics} />

              {/* Shape and outcome mix share a row at xl and stretch to the
                  same height, so neither leaves a hollow under it. */}
              <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 xl:grid-cols-2">
                <RadarPanel analytics={analytics} />
                <AttemptBreakdownPanel analytics={analytics} />
              </div>

              {/* 3. Score Spread */}
              <SectionDivider
                icon="compare"
                title="Score distribution"
                subtitle="How results cluster across the ten score bands"
              />

              <DistributionPanel analytics={analytics} />

              {/* 4. Per-Subject Granular Drill-Down */}
              <SectionDivider
                icon="layers"
                title="Subject deep dive"
                subtitle="Section-by-section accuracy, marks, and trends"
              />

              <SubjectDeepDive analytics={analytics} />
            </div>
          ) : (
            <section
              role="status"
              aria-label="Loading performance analytics"
              className="min-w-0 space-y-5"
            >
              <span className="sr-only">Loading performance analytics…</span>
              <div className="grid grid-cols-2 gap-grouped lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <Skeleton key={index} className="min-h-40 rounded-2xl" />
                ))}
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <Skeleton className="h-5 w-40" />
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-[4.5rem] rounded-xl" />
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="mt-4 h-64" />
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <Skeleton className="h-72 rounded-2xl" />
                <Skeleton className="h-72 rounded-2xl" />
              </div>
              <Skeleton className="h-72 rounded-2xl" />
            </section>
          )}
        </Swap>
      </div>
    </div>
  );
}
