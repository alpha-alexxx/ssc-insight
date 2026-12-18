"use client";

import { memo, useMemo } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PlainIcon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBars } from "@/components/ui/status-bars";
import { StatusHistorySkeleton } from "./status-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { probeKindCounts, API_SURFACES } from "@/features/status/api-catalog";
import type {
  StatusHistoryPayload,
  SweepCheckStatus,
  SweepReport,
  SweepResult,
} from "@/features/status/contracts";
import { StatusTable } from "./status-table";
import { buildStatusRows, STATE_TONE } from "./status-view-model";

/**
 * The `/status` surface.
 *
 * Plain DOM order at every breakpoint (no `order` utilities): overall verdict →
 * counted totals → dependencies → ninety-day bars → the risk-ranked table.
 * Colour is never the only signal: every state is also a word.
 */

const OVERALL_LABEL: Record<SweepReport["status"], string> = {
  ok: "All routes answering",
  degraded: "Some routes need attention",
  unhealthy: "Something is failing",
};

const OVERALL_TONE: Record<SweepReport["status"], BadgeTone> = {
  ok: "success",
  degraded: "warning",
  unhealthy: "danger",
};

const DEPENDENCY_LABEL: Record<SweepCheckStatus, string> = {
  ok: "Reachable",
  degraded: "Degraded",
  failed: "Unreachable",
  timeout: "Timed out",
  skipped: "Not configured",
};

function stat(value: number | undefined, pending: boolean): string {
  if (value !== undefined) return value.toLocaleString("en-IN");
  return pending ? "…" : "—";
}

export interface StatusViewProps {
  history: StatusHistoryPayload | undefined;
  historyLoading: boolean;
  historyError: Error | null;
  onRetryHistory: () => void;
  report: SweepResult | undefined;
  sweepRunning: boolean;
  sweepError: Error | null;
  onCheck: () => void;
}

export const StatusView = memo(function StatusView({
  history,
  historyLoading,
  historyError,
  onRetryHistory,
  report,
  sweepRunning,
  sweepError,
  onCheck,
}: StatusViewProps) {
  const rows = useMemo(() => buildStatusRows(report?.routes), [report]);
  const counts = useMemo(() => probeKindCounts(), []);
  const summary = report?.summary;

  /**
   * One "surface ok/total" token per lane, in `API_SURFACE_ORDER`. This is the
   * only place the panel summarises a whole surface, and it exists because a
   * route buried in a risk-ranked table is easy to conclude is absent.
   */
  const surfaceLines = useMemo(() => {
    const byId = new Map(rows.map((row) => [row.key, row.state]));
    return API_SURFACES.map((group) => ({
      id: group.surface,
      name: group.label,
      total: group.routes.length,
      ok: group.routes.filter((spec) => byId.get(spec.key) === "ok").length,
    }));
  }, [rows]);

  const totals = [
    {
      label: "Routes",
      value: summary ? summary.total : undefined,
      tone: "text-foreground",
    },
    { label: "Healthy", value: summary?.ok, tone: "text-success" },
    { label: "Failing", value: summary ? summary.failed : undefined, tone: "text-destructive" },
    { label: "Not checked", value: summary?.skipped, tone: "text-muted-foreground" },
  ];

  const lastChecked = history?.lastCheckedAt ?? null;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="API status"
        description="Live checks and recorded availability for this account."
        meta={
          <>
            <Badge
              tone={report ? OVERALL_TONE[report.status] : "neutral"}
              dot={report && report.status !== "ok" ? "pulse" : undefined}
              size="sm"
            >
              {report ? OVERALL_LABEL[report.status] : "Not checked yet"}
            </Badge>
            {report ? (
              <span>
                {report.summary.total} routes in {Math.round(report.latencyMs / 100) / 10}s
                {report.partial ? " · finished at the deadline, some rows timed out" : ""}
              </span>
            ) : null}
          </>
        }
        actions={
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onCheck}
            disabled={sweepRunning}
            className="min-h-9 [@media(pointer:coarse)]:min-h-11"
          >
            <PlainIcon name="refresh" size={14} aria-hidden="true" />
            {sweepRunning ? "Checking…" : "Check now"}
          </Button>
        }
      />

      <section aria-label="Live check" aria-busy={sweepRunning || undefined}>
        <h2 className="mb-3 text-[14px] font-semibold text-foreground">Live check</h2>
        <dl className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
          {totals.map((cell) => (
            <div key={cell.label} className="min-w-0 px-3 py-3 first:pl-0 sm:px-5">
              <dt className="text-[12px] font-medium text-muted-foreground">{cell.label}</dt>
              <dd className={`mt-1 font-serif text-2xl font-semibold tabular-nums ${cell.tone}`}>
                {cell.value === undefined && sweepRunning ? (
                  <Skeleton width={44} height={29} />
                ) : (
                  stat(cell.value, sweepRunning)
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          {report ? (
            <>
              <span>{report.tokensSpent} read tokens spent on this sweep.</span>
              <span>·</span>
              <span>Checks never write or spend an AI token.</span>
            </>
          ) : (
            <span>Run a check to see the live state of each route.</span>
          )}
        </p>
        {report ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">By surface:</span>
            {surfaceLines.map((line) => (
              <span key={line.id} className="tabular-nums">
                {line.name} {line.ok}/{line.total}
              </span>
            ))}
          </p>
        ) : null}
      </section>

      {sweepError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
        >
          <span className="mr-auto">The sweep couldn’t run: {sweepError.message}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCheck}
            className="min-h-9 text-destructive hover:bg-destructive/10 [@media(pointer:coarse)]:min-h-11"
          >
            Try again
          </Button>
        </div>
      ) : null}

      {report ? (
        <section aria-label="Dependencies" className="min-w-0">
          <h2 className="text-[14px] font-semibold text-foreground">Dependencies</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 @3xl:grid-cols-3">
            {report.dependencies.map((dependency) => (
              <li
                key={dependency.name}
                className="flex min-w-0 items-center gap-2 rounded-[var(--radius-panel)] border border-border px-3 py-2"
              >
                <Badge
                  tone={STATE_TONE[dependency.status]}
                  dot={dependency.critical ? "pulse" : false}
                  size="sm"
                >
                  {DEPENDENCY_LABEL[dependency.status]}
                </Badge>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                  {dependency.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {dependency.latencyMs} ms
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            A “Not configured” dependency is optional on this deployment — it is never counted as an
            outage.
          </p>
        </section>
      ) : null}

      <section aria-label="Ninety-day history" className="min-w-0">
        {historyError && !history ? (
          <div className="rounded-[var(--radius-panel)] border border-border bg-card px-4 py-6 text-center">
            <p className="text-[13px] font-medium text-foreground">
              The uptime history couldn’t be read
            </p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[13px] leading-relaxed text-muted-foreground">
              The live check above still works. History is stored separately and will fill in as
              checks run.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetryHistory}
              className="mt-4 min-h-9 [@media(pointer:coarse)]:min-h-11"
            >
              Try again
            </Button>
          </div>
        ) : historyLoading && !history ? (
          <StatusHistorySkeleton />
        ) : history && history.services.length > 0 ? (
          <StatusBars
            title="Recorded availability"
            showSummary={false}
            services={history.services}
            incidents={history.incidents}
            updatedAt={lastChecked ?? undefined}
          />
        ) : (
          <EmptyState
            scene="inbox"
            title="No history yet"
            description="Each sweep stores one aggregate per route per day, so these bars fill in as checks run. Today's check is the first."
          />
        )}
      </section>

      <section aria-label="All API routes" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-[14px] font-semibold text-foreground">Route diagnostics</h2>
          <p className="text-[12px] text-muted-foreground">
            Highest risk first · open a route for details
          </p>
        </div>
        <StatusTable rows={rows} />
      </section>

      <details className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-md font-medium text-foreground underline decoration-border underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          About checks and recorded history
        </summary>
        <div className="mt-3 max-w-[80ch] space-y-2">
          <p>
            {counts.live} read routes are called live, {counts.method} write routes are
            method-checked with 405 before their handler runs, and {counts["auth-gate"]} routes are
            checked only for their auth gate.
          </p>
          <p>
            Routes are ranked by risk: destructive writes score highest, followed by mutating
            routes, billable AI calls, primary reads, secret-gated jobs and routes depending on a
            third service. Open a row for its factors.
          </p>
          <p>
            One aggregate row per route per day is kept for {history?.windowDays ?? 90} days and
            pruned by the sweep. An unconfigured optional feature reads “Not checked”, never
            “Healthy”.
          </p>
          {history && history.unrecordedRoutes > 0 ? (
            <p>
              {history.unrecordedRoutes} route{history.unrecordedRoutes === 1 ? " has" : "s have"}{" "}
              no recorded days yet.
            </p>
          ) : null}
        </div>
      </details>
    </div>
  );
});

export default StatusView;
