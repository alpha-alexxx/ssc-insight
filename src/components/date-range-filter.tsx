"use client";
import {
  DateRangePicker,
  type DateRange,
} from "@/components/date-range-picker";
import type { Filters } from "@/lib/domain";

/** A "YYYY-MM-DD" key as local midnight; null when it isn't one. */
function parseKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** The local date as a "YYYY-MM-DD" key. Never `toISOString()`: a UTC string of a local-midnight Date lands on the previous day east of Greenwich, and the attempt date is an IST day key. */
function keyOf(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Date-range filter: the analytical row's window onto `DateRangePicker` —
 * presets, the liquid-band month grid and the Apply step — committing the same
 * plain "YYYY-MM-DD" keys the filters/URL layer has always carried. An unset
 * range reads "All time"; Clear (while a range is applied) hands both keys
 * back empty.
 *
 * The picker's range needs both ends, so a lone bound (only `from` set, which
 * the old two-field popover allowed) stands in as that single day for display
 * only — opening the panel never rewrites a stored one-sided filter until the
 * next Apply commits both keys.
 */
export function DateRangeFilter({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (patch: Partial<Pick<Filters, "from" | "to">>) => void;
}) {
  const start = from ? parseKey(from) : null;
  const end = to ? parseKey(to) : null;
  const value: DateRange | null =
    start && end
      ? { start, end }
      : start
        ? { start, end: start }
        : end
          ? { start: end, end }
          : null;

  return (
    <DateRangePicker
      value={value}
      align="end"
      placeholder="All time"
      // The analytical rows sit inside overflow-hidden cards (the /performance
      // filter card clips an inline panel to nothing), so the calendar floats.
      portal
      className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto"
      onValueChange={(range) =>
        onChange({ from: keyOf(range.start), to: keyOf(range.end) })
      }
      onClear={() => onChange({ from: "", to: "" })}
    />
  );
}
