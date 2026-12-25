"use client";

import * as React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DateRangePicker, type DateRange } from "@/components/ui/date-range-picker";
import { Icon } from "@/components/ui/icon";
import { TextMorph } from "@/components/ui/text-morph";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/components/ui/class-names";
import {
  calendarDateToIso,
  isoToCalendarDate,
  PLANNING_DATE_PRESETS,
  type TodoWindow,
} from "@/features/tasks/client/ai-composer";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

/** A calendar day is displayed as a day, never shifted through a timestamp. */
function dateLabel(date: Date | undefined, includeYear = true) {
  if (!date) return "Not set";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
  }).format(date);
}

function DraftDate({
  icon,
  label,
  date,
}: {
  icon: "calendar" | "calendarCheck";
  label: string;
  date: Date | undefined;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-background px-2.5 py-2">
      <Icon name={icon} size={16} className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-xs font-medium tabular-nums text-foreground">
          <TextMorph>{dateLabel(date)}</TextMorph>
        </p>
      </div>
    </div>
  );
}

/**
 * Plan Todo's scheduling control. The range belongs to the unsubmitted prompt,
 * exactly like its text; Apply only confirms that range for a later generate.
 * Reminders stay account-wide in Settings. There is no per-task alarm,
 * scheduled generation or silent write hidden behind this control.
 */
export function TodoSchedulePicker({
  value,
  onValueChange,
  disabled = false,
}: {
  value: TodoWindow;
  onValueChange: (value: TodoWindow) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = React.useMemo<DateRange | null>(() => {
    const start = isoToCalendarDate(value.date);
    return start ? { start, end: isoToCalendarDate(value.endDate) ?? start } : null;
  }, [value.date, value.endDate]);
  const triggerLabel = selected
    ? selected.start.getTime() === selected.end.getTime()
      ? dateLabel(selected.start, false)
      : `${dateLabel(selected.start, false)} – ${dateLabel(selected.end, false)}`
    : null;
  const rangeLabel = triggerLabel ? `Change task schedule, ${triggerLabel}` : "Schedule task";

  return (
    <Tooltip content="Schedule">
      <div data-todo-schedule>
        <DateRangePicker
          value={selected}
          onValueChange={(next) =>
            onValueChange({
              date: calendarDateToIso(next.start),
              endDate: calendarDateToIso(next.end),
            })
          }
          open={open}
          onOpenChange={setOpen}
          panelLabel="Schedule task"
          trigger={
            <button
              type="button"
              aria-label={rangeLabel}
              title={triggerLabel ? `Schedule: ${triggerLabel}` : "Schedule"}
              disabled={disabled}
              className={cn(
                "flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-secondary px-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45",
                !triggerLabel &&
                  "after:absolute after:inset-0 after:content-[''] pointer-coarse:after:-inset-2",
                triggerLabel ? "relative h-8 pointer-coarse:h-11" : "relative pointer-coarse:mx-2",
                FOCUS,
                triggerLabel ? "max-w-40 min-w-0" : "size-7 px-0",
              )}
            >
              <Icon name="calendar" size={14} className="size-3.5 shrink-0" />
              {triggerLabel ? (
                <>
                  <span className="truncate text-xs font-medium tabular-nums text-foreground">
                    <TextMorph>{triggerLabel}</TextMorph>
                  </span>
                  <Icon
                    name="chevronDown"
                    size={12}
                    className={cn("size-3 shrink-0 transition-transform", open && "rotate-180")}
                  />
                </>
              ) : null}
            </button>
          }
          presets={PLANNING_DATE_PRESETS}
          locales="en-IN"
          placeholder="Plan dates"
          disabled={disabled}
          portal
          className="min-w-0 max-w-full"
          footer={
            <div className="border-t border-border px-3 py-2">
              <Link
                href="/settings?section=reminders"
                className={cn(
                  "group flex min-h-8 items-center gap-2 rounded-[var(--radius-control)] text-xs pointer-coarse:min-h-11",
                  FOCUS,
                )}
              >
                <Icon name="bell" size={14} className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                    Reminders
                    <Badge tone="primary" size="sm">
                      Optional
                    </Badge>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    In-app only; no push or scheduled runs.
                  </span>
                </span>
                <Icon
                  name="chevronRight"
                  size={14}
                  className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                />
              </Link>
            </div>
          }
          renderPanel={({ draft, close }) => (
            <div className="px-3 pt-3">
              <div className="flex items-start gap-3">
                <Icon
                  name="calendar"
                  size={18}
                  className="mt-0.5 size-4.5 shrink-0 text-foreground"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-sm font-semibold text-foreground">
                    Schedule task
                  </h2>
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    Choose this draft&apos;s start and due dates.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close schedule"
                  onClick={close}
                  className={cn(
                    "-mr-1 -mt-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground pointer-coarse:size-11",
                    FOCUS,
                  )}
                >
                  <Icon name="close" size={14} className="size-3.5" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Unconfirmed task dates">
                <DraftDate icon="calendar" label="Start date" date={draft?.start} />
                <DraftDate icon="calendarCheck" label="Due date" date={draft?.end} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Apply keeps these dates with your prompt; it does not generate or save tasks.
              </p>
            </div>
          )}
        />
      </div>
    </Tooltip>
  );
}
