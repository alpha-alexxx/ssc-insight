"use client";
import {
  MetricCard,
  MetricCardSkeleton,
  MetricGrid,
  type MetricCardProps,
} from "@/components/ui/metric-card";
import type { Analytics } from "@/platform/analytics";
import { formatNumber as n } from "@/features/attempts/domain";
import { headlineMetrics } from "@/platform/performance-metrics";
import { shortDate } from "@/platform/format";
import {
  dayAssignmentStats,
  planProgressStats,
  type PlanPayload,
} from "@/features/study-plan/view-model";

/** Running assignment completion across the plan's own days, ascending. */
function cumulativePlanCompletions(days: PlanPayload["days"]) {
  const points = [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce<{ done: number; total: number; points: { date: string; value: number }[] }>(
      (acc, day) => {
        const dayStats = dayAssignmentStats(day);
        const done = acc.done + dayStats.completed;
        const total = acc.total + dayStats.total;
        return {
          done,
          total,
          points: [...acc.points, { date: day.date, value: total ? (done / total) * 100 : 0 }],
        };
      },
      { done: 0, total: 0, points: [] },
    ).points;
  return points.length ? [{ key: "completion", points }] : undefined;
}

const SCOPE_LABEL: Record<string, string> = {
  all: "All mocks",
  full: "Full mocks",
  subject: "Subject wise",
  sectional: "Sectional wise",
};

/**
 * The current-view cards: three global `MetricCard`s that answer "where am
 * I?" for the scope on screen — plan completion (with a cumulative completion
 * curve over the plan's own days), personal overdue, and the latest result in
 * that scope (with the scope's percentage trend).
 *
 * It deliberately does not repeat today's figures: the lead block owns the
 * day. Each card is itself the link to the surface that acts on it, and a
 * missing plan or result renders as a dash rather than a fabricated zero.
 */
export function DashboardOverview({
  plan,
  analytics,
  loading,
  personalOverdue,
  onViewAll,
  scopeLabel,
}: {
  plan: (PlanPayload & { today: string }) | null;
  analytics: Analytics | null;
  loading: boolean;
  /** Count of unfinished personal tasks past their due date; null when unknown. */
  personalOverdue: number | null;
  /** Opens mock history. */
  onViewAll: () => void;
  /** The analytics scope currently shown, named in the latest-result hint. */
  scopeLabel?: string;
}) {
  if (loading && !plan) {
    return (
      <MetricCardSkeleton
        label="Loading overview"
        count={3}
        cols={3}
        className="sm:[&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1"
      />
    );
  }

  const stats = plan ? planProgressStats(plan.days) : null;
  /* The headline figures come from the shared engine, not from a second
     derivation over trend.points. This card and the performance page's
     "Latest" must describe the same result with the same arithmetic. */
  const headline = analytics ? headlineMetrics(analytics) : null;
  const latest = headline?.latest ?? null;
  const deltaPts = headline?.delta ?? null;
  const latestDelta: MetricCardProps["delta"] =
    deltaPts == null
      ? null
      : deltaPts > 0
        ? { tone: "up", label: `+${n(deltaPts)} pts` }
        : deltaPts < 0
          ? { tone: "down", label: `−${n(Math.abs(deltaPts))} pts` }
          : { tone: "flat", label: "±0 pts" };
  const scopeName = scopeLabel ? (SCOPE_LABEL[scopeLabel] ?? null) : null;

  // Cumulative plan completion across the plan's own days, ascending.
  const planSeries = plan ? cumulativePlanCompletions(plan.days) : undefined;

  const latestSeries = analytics
    ? [
        {
          key: "percentage",
          points: analytics.trend.points.map((point) => ({
            date: point.date,
            value: point.percentage,
          })),
        },
      ]
    : undefined;

  const metrics: (Omit<MetricCardProps, "className"> & { key: string })[] = [
    {
      key: "plan",
      label: "Plan completed",
      icon: "success",
      accent: "success",
      value: stats ? `${stats.completionPct}%` : "—",
      roll: stats ? { value: stats.completionPct, suffix: "%" } : null,
      hint: stats
        ? `${stats.completedAssignments} of ${stats.totalAssignments} assignments`
        : "Plan unavailable",
      pct: stats ? stats.completionPct / 100 : 0,
      href: "/calendar",
      series: planSeries,
      valueFormat: { maximumFractionDigits: 0 },
      suffix: "%",
      showStats: false,
    },
    {
      key: "overdue",
      label: "Personal overdue",
      icon: "clock",
      accent: personalOverdue ? "destructive" : "chart-4",
      value: personalOverdue == null ? "—" : n(personalOverdue),
      roll: personalOverdue == null ? null : { value: personalOverdue },
      hint:
        personalOverdue == null
          ? "Personal tasks unavailable"
          : personalOverdue
            ? "Personal tasks past due"
            : "Nothing overdue in My Tasks",
      tone: personalOverdue ? "danger" : undefined,
      href: "/my-tasks",
    },
    {
      key: "latest",
      label: "Latest result",
      icon: "trend",
      accent: "chart-2",
      value: latest ? `${n(latest.percentage)}%` : "—",
      roll: latest
        ? {
            value: latest.percentage,
            suffix: "%",
            format: { maximumFractionDigits: 1 },
            locales: "en-IN",
          }
        : null,
      hint: latest
        ? `${scopeName ? `${scopeName} · ` : ""}${shortDate(latest.date)} · ${n(latest.score)}/${latest.maxScore}`
        : analytics
          ? "No saved result in this scope"
          : "Results unavailable",
      pct: latest ? latest.percentage / 100 : 0,
      delta: latestDelta,
      onClick: onViewAll,
      series: latestSeries,
      valueFormat: { maximumFractionDigits: 1 },
      suffix: "%",
    },
  ];

  return (
    /* Three cards: the last one takes the full row on a two-column phone grid
       so the strip never ends on an orphan half-card. */
    <MetricGrid cols={3} className="sm:[&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {metrics.map(({ key, ...metric }) => (
        <MetricCard key={key} {...metric} />
      ))}
    </MetricGrid>
  );
}
