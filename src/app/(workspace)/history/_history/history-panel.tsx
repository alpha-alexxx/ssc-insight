"use client";
import { memo, useMemo, useState, type ReactNode } from "react";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { DataTable, type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import { AttemptPagination } from "@/features/attempts/client/attempt-pagination";
import { AttemptCard, AttemptCardSkeleton } from "@/features/attempts/client/attempt-card";
import { MasonryGrid } from "@/components/ui/masonry-grid";
import { useSlowFlag } from "@/components/ui/hooks/use-slow-flag";
import { MetricCard, MetricGrid, type MetricPeriod } from "@/components/ui/metric-card";
import { accuracyTone, scoreBarTone, typeChip } from "@/features/attempts/client/attempt-display";
import {
  totals,
  formatNumber as n,
  formatTime,
  type Attempt,
  type AttemptStats,
  type PagedAttempts,
  type PageSize,
  type SortKey,
} from "@/features/attempts/domain";
import { mockTypeLabel, monthDate, shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";
import EmptyState from "@/components/ui/empty-state";

/**
 * Mock history — a server-paged record list in the unboxed hairline grammar.
 *
 * The route owns the KPI cards (`HistoryStats`, the shared `MetricCard`
 * family) and this panel: a plain list header (Results + sort summary, refresh status,
 * sort/view controls), a hairline above the masonry cards or desktop table,
 * `AttemptPagination`, and the three honest empty states. The default view is
 * a responsive `AttemptCard` masonry; the dense `DataTable` stays a desktop
 * affordance driven by the same server sort. Every state distinguishes
 * "nothing saved yet" (`accountTotal`) from "nothing matches these filters".
 */

type HistoryView = "cards" | "table";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "date", label: "Attempt date" },
  { value: "score", label: "Score" },
  { value: "accuracy", label: "Accuracy" },
  { value: "percentile", label: "Percentile" },
  { value: "time", label: "Time taken" },
  { value: "name", label: "Mock name" },
  { value: "platform", label: "Platform" },
  { value: "type", label: "Type" },
];

/** Memoized: the shell re-renders per chat token/keystroke; rows don't need to. */
export const HistoryPanel = memo(function HistoryPanel({
  data,
  isFetching,
  error,
  onRetry,
  onResetFilters,
  sort,
  onSort,
  onPageChange,
  onPageSizeChange,
  onOpen,
  onAdd,
  onCompare,
  accountTotal,
  band,
}: {
  /** The current server-paged page; undefined during first load. */
  data: PagedAttempts | undefined;
  isFetching: boolean;
  /** Present only when the list failed to load. */
  error?: Error | null;
  onRetry?: () => void;
  /** The filtered-empty state's "Reset filters": clears the band and search. */
  onResetFilters: () => void;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (key: SortKey) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: PageSize) => void;
  onOpen: (attempt: Attempt) => void;
  onAdd: () => void;
  /** Sends one result to the compare page. */
  onCompare: (attempt: Attempt) => void;
  /** Every saved result in the account, ignoring filters. Distinguishes
   * "nothing saved" from "nothing matches". */
  accountTotal: number;
  /** The route's Hairline filter band (FilterBar + search + Clear all). */
  band?: ReactNode;
}) {
  const items = data?.items ?? [];
  const firstLoad = data === undefined && !error;
  const stats = data?.stats;
  const [view, setView] = useState<HistoryView>("cards");
  // The dim and the "Updating…" pill wait for a genuinely slow fetch: a fast
  // refetch must not flash the whole list dim and back.
  const refreshing = useSlowFlag(isFetching && !firstLoad);

  const columns = useMemo<DataTableColumn<Attempt>[]>(
    () => [
      {
        key: "name",
        header: "Mock",
        width: "minmax(0,1.7fr)",
        card: "title",
        sortable: true,
        searchable: true,
        value: (a) => a.name,
        cell: (a) => (
          <span className="flex items-center gap-2.5" title={`Open ${a.name}`}>
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-card)]",
                typeChip(a.type),
              )}
              aria-hidden="true"
            >
              <PlainIcon name="file" size={15} />
            </span>
            <span className="min-w-0">
              <span className="block max-w-56 truncate text-[13px] font-medium">{a.name}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {mockTypeLabel(a.type)}
              </span>
            </span>
          </span>
        ),
      },
      {
        key: "platform",
        header: "Platform",
        sortable: true,
        searchable: true,
        card: "subtitle",
        value: (a) => a.platform,
        cell: (a) => (
          <span className="rounded-[var(--radius-control)] bg-muted px-2 py-1 text-xs text-muted-foreground">
            {a.platform}
          </span>
        ),
      },
      {
        key: "date",
        header: "Attempt date",
        sortable: true,
        card: "subtitle",
        value: (a) => a.completedAt,
        cell: (a) => (
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {shortDate(a.completedAt)}
          </span>
        ),
      },
      {
        key: "score",
        header: "Score",
        sortable: true,
        card: "trailing",
        value: (a) => {
          const t = totals(a);
          return t.maxScore ? t.score / t.maxScore : 0;
        },
        cell: (a) => {
          const t = totals(a);
          const pct = t.maxScore ? (t.score / t.maxScore) * 100 : 0;
          return (
            <span className="inline-flex min-w-32 flex-col items-end">
              <span className="text-[13px] font-medium tabular-nums text-foreground">
                {n(t.score)}
                <span className="text-xs font-normal text-muted-foreground"> / {t.maxScore}</span>
              </span>
              <span className="mt-1 block h-1 w-24 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn("block h-full rounded-full", scoreBarTone(pct))}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </span>
            </span>
          );
        },
      },
      {
        key: "accuracy",
        header: "Accuracy",
        sortable: true,
        card: "trailing",
        value: (a) => totals(a).accuracy ?? null,
        cell: (a) => {
          const t = totals(a);
          return (
            <span
              className={cn(
                "rounded-[var(--radius-control)] px-2 py-1 text-[12px] tabular-nums",
                accuracyTone(t.accuracy),
              )}
            >
              {t.accuracy == null ? "—" : `${n(t.accuracy)}%`}
            </span>
          );
        },
      },
      {
        key: "percentile",
        header: "Percentile",
        sortable: true,
        card: "hidden",
        value: (a) => a.percentile ?? null,
        cell: (a) => (
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {a.percentile == null ? "—" : `${n(a.percentile)}%`}
          </span>
        ),
      },
      {
        key: "time",
        header: "Time",
        sortable: true,
        card: "hidden",
        value: (a) => totals(a).timeSeconds ?? null,
        cell: (a) => (
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {formatTime(totals(a).timeSeconds)}
          </span>
        ),
      },
      {
        key: "actions",
        header: "",
        sortable: false,
        searchable: false,
        width: "6rem",
        card: "trailing",
        value: () => null,
        cell: (a) => (
          <span className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
              aria-label={`Compare ${a.name}`}
              onClick={() => onCompare(a)}
            >
              <PlainIcon name="compare" size={14} />
            </button>
            <button
              type="button"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
              aria-label={`Open ${a.name}`}
              onClick={() => onOpen(a)}
            >
              <PlainIcon name="arrowRight" size={14} />
            </button>
          </span>
        ),
      },
    ],
    [onOpen, onCompare],
  );

  const controlledSort: DataTableSort = { key: sort.key, dir: sort.dir };

  // The list header's controls: sorting is reachable from the card view
  // through the same `onSort` the table headers call; the dense table stays a
  // desktop-only affordance.
  const controls = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {view === "cards" && (
        <>
          <Select
            label="Sort results by"
            hideLabel
            size="sm"
            className="min-w-0 flex-1 sm:w-40 sm:flex-none"
            value={sort.key}
            onValueChange={(value) => {
              if (value !== sort.key) onSort(value as SortKey);
            }}
            options={SORT_OPTIONS.map((o) => ({
              value: o.value,
              label: o.label,
            }))}
          />
          <button
            type="button"
            onClick={() => onSort(sort.key)}
            aria-label={`Sorted ${sort.dir === "asc" ? "ascending" : "descending"}. Reverse the order`}
            title={sort.dir === "asc" ? "Ascending" : "Descending"}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)] outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <PlainIcon
              name="arrowRight"
              size={13}
              className={cn(
                "transition-transform duration-200",
                sort.dir === "asc" ? "-rotate-90" : "rotate-90",
              )}
            />
          </button>
        </>
      )}
      {/* The dense table is a desktop affordance; below md there is only the card view. */}
      <span className="hidden md:block">
        <SegmentedControl
          label="Result layout"
          size="sm"
          value={view}
          onValueChange={(value) => setView(value as HistoryView)}
          options={[
            { value: "cards", label: "Cards" },
            { value: "table", label: "Table" },
          ]}
        />
      </span>
    </div>
  );

  return (
    <div className="min-w-0">
      {stats && (
        <div className="pb-region">
          <HistoryStats stats={stats} />
        </div>
      )}
      {band ? <div className="border-y border-border py-grouped">{band}</div> : null}

      <section aria-label="Saved mock results" className="mt-region">
        <div className="flex flex-wrap items-center justify-between gap-x-related gap-y-2 pb-grouped">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-attached">
            <h2 className="text-[13px] font-medium text-foreground">Results</h2>
            {refreshing ? (
              <p
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted-foreground"
              >
                <Spinner size="xs" label="Updating your results" />
                Updating…
              </p>
            ) : (
              <p className="whitespace-nowrap text-xs text-muted-foreground">
                Sorted by {sortLabel(sort.key)}
                {sort.dir === "asc" ? " · ascending" : " · descending"}
              </p>
            )}
          </div>
          {controls}
        </div>

        {error ? (
          <div className="border-t border-border">
            <EmptyState
              scene="offline"
              title="Your results could not be loaded."
              description={error.message || "Check your connection, then try again."}
              action={
                onRetry ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onRetry}
                    icon={<PlainIcon name="refresh" size={13} />}
                  >
                    Try again
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : firstLoad ? (
          <div
            className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-related border-t border-border pt-grouped"
            role="status"
            aria-label="Loading results"
          >
            <span className="sr-only">Loading results</span>
            {Array.from({ length: 6 }, (_, i) => (
              <AttemptCardSkeleton key={i} />
            ))}
          </div>
        ) : items.length ? (
          <div
            className={cn(
              "border-t border-border pt-grouped transition-opacity duration-150 motion-reduce:transition-none",
              refreshing && "opacity-60",
            )}
          >
            {view === "cards" ? (
              <MasonryGrid ariaLabel="Saved mock results">
                {items.map((attempt) => (
                  <AttemptCard
                    key={attempt.id}
                    attempt={attempt}
                    onOpen={onOpen}
                    onCompare={onCompare}
                    className="w-full"
                  />
                ))}
              </MasonryGrid>
            ) : (
              <DataTable
                columns={columns}
                rows={items}
                getRowId={(a) => a.id}
                rowLabel={(a) => a.name}
                noun={["mock", "mocks"]}
                label="Saved mock results, sortable by column"
                searchable={false}
                selectable={false}
                sort={controlledSort}
                onSortChange={(next) => {
                  // The direction is the pager's canonical rule, not the
                  // table's local guess: same key flips, new key starts asc
                  // for text and desc for numbers.
                  if (next) onSort(next.key as SortKey);
                }}
                pageSize={data?.pageSize ?? 10}
                viewMode="table"
              />
            )}
          </div>
        ) : accountTotal > 0 ? (
          <div className="border-t border-border">
            <EmptyState
              scene="search"
              title="No results match these filters."
              description={`You have ${n(accountTotal)} saved result${
                accountTotal === 1 ? "" : "s"
              }. Widen the platform, subject or date range — or clear the search — to see them.`}
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onResetFilters}
                  icon={<PlainIcon name="refresh" size={13} />}
                >
                  Reset filters
                </Button>
              }
            />
          </div>
        ) : (
          <div className="border-t border-border">
            <EmptyState
              scene="inbox"
              title="Your next chapter starts with one mock."
              description="Add your first result to start building your track record."
              action={
                <Button size="sm" onClick={onAdd} icon={<PlainIcon name="plus" size={14} />}>
                  Log your first mock
                </Button>
              }
            />
          </div>
        )}
      </section>

      {data && data.total > 0 && (
        <AttemptPagination
          page={data.page}
          pageCount={data.pageCount}
          total={data.total}
          pageSize={data.pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          className="mt-region px-0"
        />
      )}
    </div>
  );
});

function sortLabel(key: SortKey): string {
  const labels: Record<SortKey, string> = {
    name: "mock name",
    type: "type",
    platform: "platform",
    date: "attempt date",
    score: "score",
    accuracy: "accuracy",
    percentile: "percentile",
    time: "time taken",
  };
  return labels[key];
}

const HISTORY_MONTH_PERIODS = [
  { value: "all", label: "All", take: Number.POSITIVE_INFINITY },
  { value: "12m", label: "12M", take: 12 },
  { value: "6m", label: "6M", take: 6 },
] as const;

/** Month buckets for one figure, sliced into the All / 12M / 6M periods. */
function historyPeriods(
  buckets: AttemptStats["series"],
  pick: (bucket: AttemptStats["series"][number]) => number | null,
): MetricPeriod[] {
  return HISTORY_MONTH_PERIODS.map((entry) => ({
    value: entry.value,
    label: entry.label,
    series: [
      {
        key: "value",
        points: (entry.take === Number.POSITIVE_INFINITY
          ? buckets
          : buckets.slice(-entry.take)
        ).map((bucket) => ({ date: `${bucket.month}-01`, value: pick(bucket) })),
      },
    ],
  }));
}

/** Signed percentage-point change for the score and accuracy readings. */
function ppLabel(delta: number | null): { tone: "up" | "down" | "flat"; label: string } | null {
  if (delta == null) return null;
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return { tone: "flat", label: "0 pp vs earlier" };
  return {
    tone: rounded > 0 ? "up" : "down",
    label: `${rounded > 0 ? "+" : "−"}${n(Math.abs(rounded))} pp vs earlier`,
  };
}

/**
 * The four KPI cards on /history — the same global `MetricCard` every route
 * uses. Total mocks and average score carry an IST-month series (with an
 * All / 12M / 6M period picker once there are more than six months), accuracy
 * and time follow the same rule. A figure with no history in its payload
 * still reads as a card, just without a chart.
 */
function HistoryStats({ stats }: { stats: AttemptStats }) {
  const monthCount = stats.series.length;
  const withPeriods = monthCount > 6;
  const periods = (pick: (bucket: AttemptStats["series"][number]) => number | null) =>
    withPeriods ? historyPeriods(stats.series, pick) : undefined;
  const single = (pick: (bucket: AttemptStats["series"][number]) => number | null) =>
    withPeriods
      ? undefined
      : stats.series.length > 0
        ? [
            {
              key: "value",
              points: stats.series.map((bucket) => ({
                date: `${bucket.month}-01`,
                value: pick(bucket),
              })),
            },
          ]
        : undefined;

  const totalDelta = stats.newThisMonth
    ? { tone: "up" as const, label: `+${n(stats.newThisMonth)} this month` }
    : { tone: "flat" as const, label: "None this month" };
  const timeDelta =
    stats.timeDelta == null
      ? null
      : Math.round(stats.timeDelta * 100) === 0
        ? { tone: "flat" as const, label: "0% vs earlier" }
        : {
            tone: stats.timeDelta < 0 ? ("up" as const) : ("down" as const),
            label: `${stats.timeDelta > 0 ? "+" : "−"}${Math.abs(Math.round(stats.timeDelta * 100))}% vs earlier`,
          };

  return (
    <div role="group" aria-label="Mock history readings">
      <MetricGrid cols={4}>
        <MetricCard
          icon="history"
          label="Total mocks"
          accent="chart-2"
          value={n(stats.totalMocks)}
          roll={{ value: stats.totalMocks, format: { maximumFractionDigits: 0 }, locales: "en-IN" }}
          delta={totalDelta}
          hint="Saved in this selection"
          periods={periods((bucket) => bucket.totalMocks)}
          series={single((bucket) => bucket.totalMocks)}
          valueFormat={{ maximumFractionDigits: 0 }}
          dateFormat={monthDate}
          emptyChartText="No monthly history yet"
        />
        <MetricCard
          icon="target"
          label="Average score"
          accent="chart-1"
          value={stats.avgScore != null ? n(Math.round(stats.avgScore * 100) / 100) : "—"}
          roll={
            stats.avgScore != null
              ? {
                  value: Math.round(stats.avgScore * 100) / 100,
                  format: { maximumFractionDigits: 1 },
                  locales: "en-IN",
                }
              : null
          }
          delta={ppLabel(stats.scoreDelta)}
          hint={
            stats.avgScoreMax != null
              ? `out of ${stats.avgScoreMax} · ${n(stats.avgScorePct)}%`
              : stats.avgScorePct != null
                ? `${n(stats.avgScorePct)}% average across mixed papers`
                : "No scored results yet"
          }
          periods={periods((bucket) => bucket.avgScorePct)}
          series={single((bucket) => bucket.avgScorePct)}
          valueFormat={{ maximumFractionDigits: 1 }}
          suffix="%"
          dateFormat={monthDate}
          emptyChartText="No scored months yet"
        />
        <MetricCard
          icon="success"
          label="Average accuracy"
          accent="success"
          value={stats.avgAccuracy != null ? `${n(stats.avgAccuracy)}%` : "—"}
          roll={
            stats.avgAccuracy != null
              ? {
                  value: stats.avgAccuracy,
                  suffix: "%",
                  format: { maximumFractionDigits: 1 },
                  locales: "en-IN",
                }
              : null
          }
          delta={ppLabel(stats.accuracyDelta)}
          hint="Correct over attempted"
          periods={periods((bucket) => bucket.avgAccuracy)}
          series={single((bucket) => bucket.avgAccuracy)}
          valueFormat={{ maximumFractionDigits: 1 }}
          suffix="%"
          dateFormat={monthDate}
          emptyChartText="No accuracy history yet"
        />
        <MetricCard
          icon="clock"
          label="Average time"
          accent="chart-4"
          value={stats.avgTime != null ? formatTime(stats.avgTime) : "—"}
          delta={timeDelta}
          hint="Per saved result"
          periods={periods((bucket) => bucket.avgTime)}
          series={single((bucket) => bucket.avgTime)}
          formatValue={formatTime}
          dateFormat={monthDate}
          emptyChartText="No timed months yet"
        />
      </MetricGrid>
    </div>
  );
}
