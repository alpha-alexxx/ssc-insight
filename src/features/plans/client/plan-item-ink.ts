import { planKindHue, type PlanItemView } from "@/features/plans/domain";

/**
 * The calendar's schedule-row ink, shared by the calendar's month/week views
 * and the row component mounted on `/plan/<date>` and the dashboard.
 *
 * A schedule row is written in pencil: a **dashed** 0.125rem left rule on the paper
 * surface, no body wash. Form carries the layer; the subject hue (the global
 * chart identity) carries the colour. Keeping these helpers in the plans
 * feature lets every surface that renders a `PlanItemRow` use the same grammar
 * without importing route-private calendar code.
 */

export type PlanItemInk = Pick<PlanItemView, "kind" | "subject" | "completed">;

const SUBJECT_RULE: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "border-l-chart-1",
  2: "border-l-chart-2",
  3: "border-l-chart-3",
  4: "border-l-chart-4",
  5: "border-l-chart-5",
};

const SUBJECT_TICK: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

const SUBJECT_TEXT: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "text-chart-1",
  2: "text-chart-2",
  3: "text-chart-3",
  4: "text-chart-4",
  5: "text-chart-5",
};

/**
 * The ledger/week row for a user-plan item: a **dashed** left rule on the paper
 * surface. The dash is what separates "my schedules" from the printed study
 * plan at a glance, so a schedule row never borrows the built-in plan's tinted
 * body.
 */
export function planItemRowClass(item: PlanItemInk): string {
  if (item.completed) return "border-l-2 border-dashed border-l-success text-muted-foreground";
  const hue = planKindHue(item);
  if (hue) return `border-l-2 border-dashed ${SUBJECT_RULE[hue]} text-foreground`;
  if (item.kind === "mock" || item.kind === "class")
    return "border-l-2 border-dashed border-l-primary text-foreground";
  return "border-l-2 border-dashed border-l-border text-foreground";
}

/** The solid bar drawn inside a month cell, matching the row's hue. */
export function planItemTickClass(item: PlanItemInk): string {
  if (item.completed) return "bg-success";
  const hue = planKindHue(item);
  if (hue) return SUBJECT_TICK[hue];
  if (item.kind === "mock" || item.kind === "class") return "bg-primary/70";
  return "bg-border";
}

/** The month-grid pill: paper with a dashed rule, not a tinted wash. */
export function planItemPillClass(item: PlanItemInk): string {
  if (item.completed) return "text-muted-foreground";
  const hue = planKindHue(item);
  if (hue) return SUBJECT_TEXT[hue];
  return "text-foreground";
}
