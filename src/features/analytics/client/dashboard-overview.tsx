"use client";
import { type IconName } from "@/components/ui/icon";
import { MetricBand, MetricCell, MetricStripSkeleton } from "@/components/ui/metric-strip";
import type { Analytics } from "@/platform/analytics";
import { formatNumber as n } from "@/features/attempts/domain";
import { headlineMetrics } from "@/platform/performance-metrics";
import { shortDate } from "@/platform/format";
import { planProgressStats, type PlanPayload } from "@/features/study-plan/view-model";

const SCOPE_LABEL: Record<string, string> = {
  all: "All mocks",
  full: "Full mocks",
  subject: "Subject wise",
  sectional: "Sectional wise",
};

/**
 * The current-view strip: three divided cells that answer "where am I?" for
 * the scope on screen — plan completion, personal overdue, and the latest
 * result in that scope.
 *
 * It deliberately does not repeat today's figures: the lead block owns the
 * day. Each cell is itself the link to the surface that acts on it, and a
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
      <MetricStripSkeleton
        label="Loading overview"
        count={3}
        className="md:grid-cols-3 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1"
      />
    );
  }

  const stats = plan ? planProgressStats(plan.days) : null;
  /* The headline figures come from the shared engine, not from a second
     derivation over trend.points. This cell and the performance page's
     "Latest" must describe the same result with the same arithmetic. */
  const headline = analytics ? headlineMetrics(analytics) : null;
  const latest = headline?.latest ?? null;
  const deltaPts = headline?.delta ?? null;
  const latestDelta =
    deltaPts == null
      ? null
      : deltaPts > 0
        ? { tone: "is-up", label: `+${n(deltaPts)} pts` }
        : deltaPts < 0
          ? { tone: "is-down", label: `−${n(Math.abs(deltaPts))} pts` }
          : { tone: "is-flat", label: "±0 pts" };
  const scopeName = scopeLabel ? (SCOPE_LABEL[scopeLabel] ?? null) : null;

  const metrics: {
    key: string;
    label: string;
    icon: IconName;
    value: string;
    hint: string;
    pct: number | null;
    tone?: "danger";
    delta?: { tone: string; label: string } | null;
    href?: string;
    onClick?: () => void;
    roll?: {
      value: number;
      suffix?: string;
      format?: Intl.NumberFormatOptions;
      locales?: string | string[];
    } | null;
  }[] = [
    {
      key: "plan",
      label: "Plan completed",
      icon: "success",
      value: stats ? `${stats.completionPct}%` : "—",
      roll: stats ? { value: stats.completionPct, suffix: "%" } : null,
      hint: stats
        ? `${stats.completedAssignments} of ${stats.totalAssignments} assignments`
        : "Plan unavailable",
      pct: stats ? stats.completionPct / 100 : 0,
      href: "/calendar",
    },
    {
      key: "overdue",
      label: "Personal overdue",
      icon: "clock",
      value: personalOverdue == null ? "—" : n(personalOverdue),
      roll: personalOverdue == null ? null : { value: personalOverdue },
      hint:
        personalOverdue == null
          ? "Personal tasks unavailable"
          : personalOverdue
            ? "Personal tasks past due"
            : "Nothing overdue in My Tasks",
      pct: null,
      tone: personalOverdue ? "danger" : undefined,
      href: "/my-tasks",
    },
    {
      key: "latest",
      label: "Latest result",
      icon: "trend",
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
    },
  ];

  return (
    /* Three cells: the last one takes the full row on a two-column phone grid
       so the strip never ends on an orphan half-cell. */
    <MetricBand className="md:grid-cols-3 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {metrics.map(({ key, ...metric }) => (
        <MetricCell key={key} {...metric} />
      ))}
    </MetricBand>
  );
}
