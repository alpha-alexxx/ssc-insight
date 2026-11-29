"use client";
import { cn } from "@/lib/utils";

/**
 * Personal-task status mark — adapted from the Hyperblur `micro-status-mark`
 * registry component (kept unimported at
 * `src/components/hyperblur/micro-status-mark.tsx`).
 *
 * The original draws one outline that morphs between a circle, a triangle and
 * a squircle as the status changes, with a glyph settling inside. That
 * behaviour is kept; its hardcoded palette (`#8f8f8f`, `#2f7bff`, `#34d27b`,
 * `#f5b83d`, `#ff5468`) is replaced by the four semantic tokens, and its
 * "loading" spin is dropped: a workspace task in progress is not a spinner,
 * and a mark that never stops moving in a list of twelve rows is noise.
 *
 * The status is never announced twice — this mark is `aria-hidden` and the
 * row's own control carries the state.
 */

export type DayStatus = "todo" | "in_progress" | "completed" | "overdue";

const TONE: Record<DayStatus, string> = {
  todo: "text-muted-foreground",
  in_progress: "text-primary",
  completed: "text-success",
  overdue: "text-destructive",
};

/** Phosphor-free hand-drawn outline: roughly a circle for todo, a squircle
 * for in progress, a triangle for overdue — the shape alone reads even
 * before the colour does. */
function outline(status: DayStatus): string {
  if (status === "overdue") return "M12 3.5 21 19.5H3Z";
  if (status === "in_progress") return "M12 3a9 9 0 1 1-.01 18A9 9 0 0 1 12 3Z";
  return "M12 4.2a7.8 7.8 0 1 1 0 15.6 7.8 7.8 0 0 1 0-15.6Z";
}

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
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path
          d={outline(status)}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          fill={
            status === "completed"
              ? "color-mix(in oklab, currentColor 16%, transparent)"
              : "none"
          }
          opacity={status === "todo" ? 0.75 : 1}
          style={{
            transition:
              "d 300ms var(--ease-out-soft, cubic-bezier(.22,1,.36,1)), opacity 200ms",
          }}
        />
        {status === "in_progress" ? (
          <circle cx="12" cy="12" r="2.1" fill="currentColor" />
        ) : null}
        {status === "completed" ? (
          <path
            d="M7.6 12.3 10.8 15.5 16.5 9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {status === "overdue" ? (
          <>
            <path
              d="M12 10v4.4"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="12" cy="17" r="1.05" fill="currentColor" />
          </>
        ) : null}
      </svg>
    </span>
  );
}

export default StatusMark;
