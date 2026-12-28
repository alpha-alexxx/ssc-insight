"use client";

import * as React from "react";
import { DateRangePicker, type DateRange } from "@/components/ui/date-range-picker";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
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
    <div className="flex min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-background px-2 py-1.5">
      <Icon name={icon} size={14} className="size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 truncate text-xs font-medium tabular-nums text-foreground">
        <span className="font-normal text-muted-foreground">{label}</span>
        <span className="sr-only">: </span>
        <span aria-hidden="true" className="mx-1.5 text-border">
          /
        </span>
        <TextMorph>{dateLabel(date)}</TextMorph>
      </div>
    </div>
  );
}

/** A concise, pure calendar-day label; no timestamp conversion. */
function rangeLabel(value: TodoWindow): string {
  const start = isoToCalendarDate(value.date);
  if (!start) return "Plan dates";
  const end = isoToCalendarDate(value.endDate) ?? start;
  return dateLabel(start, false) === dateLabel(end, false)
    ? dateLabel(start)
    : `${dateLabel(start, false)} – ${dateLabel(end, false)}`;
}

/** The same range set closed so the capsule trigger keeps its width on phones. */
function compactRangeLabel(value: TodoWindow): string {
  return rangeLabel(value).replace(/ – /g, "–");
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
  open: openProp,
  onOpenChange,
}: {
  value: TodoWindow;
  onValueChange: (value: TodoWindow) => void;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [localOpen, setLocalOpen] = React.useState(false);
  const isControlled = openProp !== undefined && onOpenChange !== undefined;
  const open = isControlled ? openProp : localOpen;
  const handleOpenChange = (nextOpen: boolean) => {
    if (isControlled) onOpenChange(nextOpen);
    else setLocalOpen(nextOpen);
  };
  const selected = React.useMemo<DateRange | null>(() => {
    const start = isoToCalendarDate(value.date);
    return start ? { start, end: isoToCalendarDate(value.endDate) ?? start } : null;
  }, [value.date, value.endDate]);
  const triggerLabel = rangeLabel(value);
  const compactLabel = compactRangeLabel(value);
  const rangeLabelText = `Change task schedule, ${triggerLabel}`;

  return (
    <Tooltip content="Schedule">
      <DateRangePicker
        value={selected}
        onValueChange={(next) =>
          onValueChange({
            date: calendarDateToIso(next.start),
            endDate: calendarDateToIso(next.end),
          })
        }
        open={isControlled ? open : undefined}
        defaultOpen={open}
        onOpenChange={handleOpenChange}
        panelLabel="Schedule task"
        trigger={
          <IconDriveButton
            type="button"
            aria-label={rangeLabelText}
            title={`Schedule: ${triggerLabel}`}
            disabled={disabled}
            className={cn(
              "relative flex h-7 min-w-0 max-w-37 cursor-pointer items-center justify-center gap-1 rounded-full pr-1 pl-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45",
              "after:absolute after:inset-0 after:content-[''] pointer-coarse:after:-inset-2",
              FOCUS,
            )}
          >
            <Icon name="calendar" size={12} className="size-3 shrink-0" />
            <span className="truncate text-xs font-medium tabular-nums text-foreground">
              <TextMorph>{compactLabel}</TextMorph>
            </span>
            <Icon
              name="chevronDown"
              size={12}
              className={cn("size-3 shrink-0 transition-transform", open && "rotate-180")}
            />
          </IconDriveButton>
        }
        presets={PLANNING_DATE_PRESETS}
        locales="en-IN"
        placeholder="Plan dates"
        disabled={disabled}
        portal
        className="h-7 min-w-0 shrink-0"
        renderPanel={({ draft, close }) => (
          <div className="px-3 pt-3">
            <div className="flex items-start gap-3">
              <Icon
                name="calendar"
                size={18}
                className="mt-0.5 size-4.5 shrink-0 text-foreground"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-sm font-semibold text-foreground">Schedule task</h2>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Choose this draft&apos;s start and due dates.
                </p>
              </div>
              <IconDriveButton
                type="button"
                aria-label="Close schedule"
                onClick={close}
                className={cn(
                  "-mr-1 -mt-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground pointer-coarse:size-11",
                  FOCUS,
                )}
              >
                <Icon name="close" size={14} className="size-3.5" />
              </IconDriveButton>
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
    </Tooltip>
  );
}
