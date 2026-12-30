"use client";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";

/**
 * Personal-task status mark — an animated Hugeicon per state, tinted by the
 * semantic tone tokens. The mark is decorative (`aria-hidden`); the row's own
 * control carries the accessible state.
 */

export type DayStatus = "todo" | "in_progress" | "completed" | "overdue";

const TONE: Record<DayStatus, string> = {
  todo: "text-muted-foreground",
  in_progress: "text-primary",
  completed: "text-success",
  overdue: "text-destructive",
};

const STATUS_ICON: Record<DayStatus, IconName> = {
  todo: "clock",
  in_progress: "timer",
  completed: "success",
  overdue: "warning",
};

export function StatusMark({
  status,
  size = 16,
  className,
}: {
  status: DayStatus;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-status={status}
      className={cn("inline-flex shrink-0 items-center", TONE[status], className)}
    >
      <PlainIcon name={STATUS_ICON[status]} size={size} />
    </span>
  );
}

export default StatusMark;
