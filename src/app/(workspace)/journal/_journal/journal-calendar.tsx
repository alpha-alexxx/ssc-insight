import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { calendarWeekdayShort, monthDate, shortDate } from "@/platform/format";
import { shiftDay, shiftMonth, week } from "@/features/journal/dates";
import { useJournal } from "./use-journal-workspace";
import { Tool } from "./journal-controls";

/**
 * Month grid backed by the Journal activity summary.
 *
 * Each day reports both its entry count and the currently selected date so
 * keyboard focus, hover, and assistive technology expose the same state.
 */
export function Calendar() {
  const { date, select, counts, month, setMonth, today, activity } = useJournal();
  const days = Array.from(
    { length: new Date(shiftDay(shiftMonth(month, 1), -1)).getUTCDate() },
    (_, index) => shiftDay(month, index),
  );
  const [hover, report] = useState("");
  const count = days.filter((day) => counts.has(day)).length;
  return (
    <section className="paper calendar">
      <div className="section-head">
        <div className="month-controls">
          <Tool
            icon="chevronLeft"
            label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
          />
          <b>{monthDate(month)}</b>
          <Tool
            icon="chevronRight"
            label="Next month"
            disabled={shiftMonth(month, 1) > today}
            onClick={() => setMonth(shiftMonth(month, 1))}
          />
        </div>
      </div>
      <div className="dates" onMouseLeave={() => report("")}>
        {week(month).map((day) => (
          <small key={day}>{calendarWeekdayShort(day)}</small>
        ))}
        {days.map((day, index) => {
          const total = counts.get(day) ?? 0;
          const label = `${shortDate(day)} · ${total} ${total === 1 ? "entry" : "entries"}`;
          return (
            <button
              key={day}
              className={index === 0 ? "first-day" : ""}
              style={{ "--offset": week(month).indexOf(month) + 1 } as CSSProperties}
              data-count={Math.min(total, 2)}
              disabled={day > today}
              aria-label={label}
              aria-pressed={day === date}
              title={label}
              onFocus={() => report(label)}
              onBlur={() => report("")}
              onMouseEnter={() => report(label)}
              onClick={() => select(day)}
            >
              <span>{index + 1}</span>
            </button>
          );
        })}
      </div>

      <div className="calendar-caption">
        {activity.isError ? (
          <Button variant="ghost" onClick={() => void activity.refetch()}>
            Retry activity
          </Button>
        ) : (
          <small>
            {activity.isPending
              ? "Loading activity…"
              : hover || count + " writing " + (count === 1 ? "day" : "days")}
          </small>
        )}
        <Button variant="ghost" size="sm" onClick={() => select(today)}>
          Today
        </Button>
      </div>
    </section>
  );
}
