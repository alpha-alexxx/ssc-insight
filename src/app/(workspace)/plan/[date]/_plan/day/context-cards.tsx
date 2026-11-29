"use client";
import Link from "next/link";
import { PlainIcon } from "@/components/icon";
import { ProgressRule } from "@/components/shared/plan/plan-shared";
import { MasonryGrid } from "@/components/shared/masonry-grid";
import { GlowCard } from "./glow-card";
import { linkHost, type PlanTaskView } from "@/lib/plan/view-model";
import { shortDate } from "@/lib/format";

/**
 * The day's context cards.
 *
 * They are rendered once and live in the page grid: at `lg` they form the
 * right-hand rail (one masonry column at that width), and below `lg` they drop
 * into the flow under the work section, where the same masonry instance tiles
 * two or three columns. That is why this is a masonry list and not a stack —
 * the short cards (Next up, Links) and the tall one (Plan context) do not
 * share a height.
 *
 * `Next up` lives here rather than in the masthead: the work tree already
 * answers "what now?" with its outstanding-first order, so a second callout
 * above it would only compete with it.
 */
export type RailLink = {
  id: string;
  label: string;
  url: string;
  kind: "plan" | "todo";
};

export function ContextRail({
  nextUp,
  context,
  nearestToday,
  today,
  links,
}: {
  nextUp: {
    task: PlanTaskView;
    /** Present only when the recommendation is carried over from past days. */
    carriedFrom?: { day: number; date: string };
  } | null;
  context: {
    day: number;
    totalDays: number;
    startLabel: string;
    endLabel: string;
    dayDone: number;
    dayTotal: number;
    phaseName: string;
    phaseDone: number;
    phaseTotal: number;
    phaseFirstDay?: number;
    phaseLastDay?: number;
    planPct: number;
    planDone: number;
    planTotal: number;
    completedDays: number;
  };
  nearestToday?: { date: string } | undefined;
  today: string;
  links: RailLink[];
}) {
  return (
    <MasonryGrid ariaLabel="Day context" minColumnWidthRem={19} gapRem={0.75}>
      {nextUp ? (
        <GlowCard key="next-up" className="p-4">
          <p className="text-[11px] font-medium text-primary">
            {nextUp.carriedFrom ? "Carried over" : "Next up"}
          </p>
          {nextUp.carriedFrom ? (
            <Link
              href={`/plan/${nextUp.carriedFrom.date}`}
              className="mt-2 block break-words font-serif text-[1.0625rem] leading-snug text-foreground underline-offset-4 hover:underline"
            >
              Day {nextUp.carriedFrom.day} · {nextUp.task.name}
            </Link>
          ) : (
            <p className="mt-2 break-words font-serif text-[1.0625rem] leading-snug text-foreground">
              {nextUp.task.name}
            </p>
          )}
          <p className="mt-1.5 text-[11px] tabular-nums text-muted-foreground">
            {nextUp.task.questions} Q · {nextUp.task.marks} marks
            {nextUp.carriedFrom
              ? ` · ${shortDate(nextUp.carriedFrom.date)}`
              : ""}
          </p>
          {nextUp.task.url ? (
            <a
              href={nextUp.task.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-3 inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[12px] font-medium text-primary shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent sm:min-h-8"
            >
              Start
              <PlainIcon name="arrowUpRight" size={12} />
            </a>
          ) : null}
        </GlowCard>
      ) : null}

      <section
        key="plan-context"
        aria-label="Plan context"
        className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
      >
        <h2 className="text-[13px] font-medium text-foreground">Plan context</h2>

        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[12px] text-foreground">
              Day {context.day} of {context.totalDays}
            </p>
            <p className="text-[11px] tabular-nums text-muted-foreground">
              {context.startLabel} – {context.endLabel}
            </p>
          </div>
          <ProgressRule
            done={context.dayDone}
            total={context.dayTotal}
            label={`Day ${context.day}`}
            className="mt-2"
          />
        </div>

        <div className="mt-3.5 border-t border-border pt-3">
          <p className="text-[12px] text-foreground">{context.phaseName}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {context.phaseDone} of {context.phaseTotal} assignments
            {context.phaseFirstDay != null && context.phaseLastDay != null
              ? ` · days ${context.phaseFirstDay}–${context.phaseLastDay}`
              : ""}
          </p>
          <ProgressRule
            done={context.phaseDone}
            total={context.phaseTotal}
            label={context.phaseName}
            className="mt-2"
          />
        </div>

        <div className="mt-3.5 border-t border-border pt-3">
          <p className="text-[12px] text-foreground">
            Whole plan · {context.planPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {context.completedDays} of {context.totalDays} days ·{" "}
            {context.planDone} of {context.planTotal} assignments
          </p>
          <ProgressRule
            done={context.planDone}
            total={context.planTotal}
            label="Whole plan"
            className="mt-2"
          />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {nearestToday && nearestToday.date !== today ? (
            <Link
              href={`/plan/${nearestToday.date}`}
              className="inline-flex min-h-8 items-center rounded-full px-3 text-[12px] font-medium text-primary shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
            >
              Jump to today
            </Link>
          ) : null}
          <Link
            href="/calendar"
            className="inline-flex min-h-8 items-center rounded-full px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Open calendar
          </Link>
        </div>
      </section>

      <section
        key="links"
        aria-label="Links for this day"
        className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
      >
        <h2 className="text-[13px] font-medium text-foreground">
          Links for this day
        </h2>
        {links.length ? (
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {links.map((link) => (
              <li key={link.id} className="min-w-0">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="group/link flex min-h-9 items-start gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent"
                >
                  <PlainIcon
                    name={link.kind === "plan" ? "file" : "clipboard"}
                    size={13}
                    className="mt-0.5 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-foreground group-hover/link:text-primary">
                      {link.label}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {linkHost(link.url)}
                    </span>
                  </span>
                  <PlainIcon
                    name="arrowUpRight"
                    size={11}
                    className="mt-1 shrink-0 text-muted-foreground"
                  />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[12px] text-muted-foreground">
            Nothing scheduled for this day carries a link. Add one to a todo
            and it appears here.
          </p>
        )}
      </section>
    </MasonryGrid>
  );
}

export default ContextRail;
