"use client";

import { PlainIcon, type IconName } from "@/components/icon";
import { NumberRoll } from "@/components/number-roll";
import { ProgressRing } from "./progress-ring";
import { bandColor, progressFraction } from "@/lib/band-color";
import type { TodoStats } from "@/lib/queries/todos";

/**
 * The page's headline figures: today's weighted progress with its ring, the
 * overdue count, the 7-day completion rate, and the completion streak. One
 * divided metric strip in the dashboard idiom (label, serif figure, quiet
 * hint) — 2×2 under a 680px container. Today and Overdue jump somewhere;
 * rate and streak are read-only figures.
 */
export function KpiStrip({
  stats,
  loading,
  onOpenToday,
  onOpenOverdue,
}: {
  stats: TodoStats | undefined;
  loading: boolean;
  onOpenToday: () => void;
  onOpenOverdue: () => void;
}) {
  const units = stats?.todayUnits;
  const todayProgress = progressFraction(units);
  const todayColor = todayProgress !== null ? bandColor(todayProgress) : undefined;
  const overdue = stats?.rollup.overdue ?? 0;
  const rate = stats?.rate7;
  const ratePct =
    rate && rate.total > 0 ? Math.round((rate.done / rate.total) * 100) : null;
  const streak = stats?.streak ?? 0;
  return (
    <div
      className="grid grid-cols-2 gap-3 @container/kpi sm:grid-cols-4"
      role="group"
      aria-label="Task overview"
      aria-busy={loading}
    >
      <MetricCell
        icon="target"
        label="Today"
        onClick={onOpenToday}
        aria={`${units?.total ? `${units.done} of ${units.total} tasks done today` : "No tasks due today"}. Open today's list.`}
        ring={
          units && units.total > 0 ? (
            <ProgressRing
              progress={todayProgress}
              size={30}
              label={`${units.done} of ${units.total} done today`}
            />
          ) : undefined
        }
        ringColor={todayColor}
        value={units && units.total > 0 ? `${units.done}/${units.total}` : "—"}
        hint={
          units && units.total > 0
            ? "Tasks due today — tap for the day list"
            : "Nothing scheduled today"
        }
      />
      <MetricCell
        icon="warning"
        label="Overdue"
        onClick={onOpenOverdue}
        aria={`${overdue} overdue. Open the board.`}
        value={overdue}
        hint={overdue ? "Past due — rescue on the board" : "Nothing past due"}
        tone={overdue > 0 ? "danger" : undefined}
      />
      <MetricCell
        icon="calendar"
        label="7-day rate"
        value={ratePct === null ? "—" : `${ratePct}%`}
        hint={
          rate && rate.total > 0
            ? `${rate.done} of ${rate.total} done this week`
            : "Complete a task to start the measure"
        }
      />
      <MetricCell
        icon="success"
        label="Streak"
        value={streak}
        hint={
          streak > 0
            ? streak === 1
              ? "1 day in a row — keep it going"
              : `${streak} days in a row`
            : "Finish a task today to start it"
        }
      />
    </div>
  );
}

/** One cell of the strip: label, serif figure (rolling), quiet hint — and for
 * the Today cell, the day's ring in the band color. Cells are buttons when
 * they navigate. */
function MetricCell({
  label,
  icon,
  value,
  hint,
  tone,
  onClick,
  aria,
  ring,
  ringColor,
}: {
  label: string;
  icon: IconName;
  /** Number or short string; numbers roll on change. */
  value: number | string;
  hint: string;
  tone?: "danger";
  onClick?: () => void;
  aria?: string;
  ring?: React.ReactNode;
  ringColor?: string;
}) {
  const inner = (
    <>
      <span className="flex items-center gap-1.5">
        <PlainIcon name={icon} size={13} className="shrink-0 text-primary" />
        <span className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </span>
        {onClick && (
          <PlainIcon
            name="chevronRight"
            size={13}
            className="ml-auto shrink-0 text-muted-foreground"
          />
        )}
      </span>
      <span className="mt-1 flex min-h-7 items-center gap-2">
        <span
          className="font-serif text-xl tabular-nums leading-none text-foreground"
          style={ringColor ? { color: ringColor } : undefined}
        >
          <span className={tone === "danger" ? "text-destructive" : undefined}>
            {typeof value === "number" ? (
              <NumberRoll value={value} from={0} duration={600} />
            ) : (
              value
            )}
          </span>
        </span>
        {ring}
      </span>
      <span className="mt-1 block truncate text-[12px] text-muted-foreground">
        {hint}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-2xl bg-card p-3 text-left shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
        aria-label={aria ?? `${label}: ${value}. ${hint}`}
      >
        {inner}
      </button>
    );
  }
  return (
    <div
      className="cursor-default rounded-2xl bg-card p-3 shadow-[inset_0_0_0_1px_var(--border)]"
      aria-label={aria ?? `${label}: ${value}. ${hint}`}
    >
      {inner}
    </div>
  );
}
