export type DeadlineTone = "warning" | "primary" | "neutral";

export interface DeadlineDescriptor {
  label: string;
  tone: DeadlineTone;
  days: number;
}

const DAY_MS = 86_400_000;

function isoDay(value: string): number {
  return Date.parse(`${value}T00:00:00Z`);
}

/**
 * Turns an ISO due date into direct deadline wording. Callers pass today's
 * Asia/Kolkata calendar key, so midnight changes follow the shared IST date
 * contract instead of the browser's local timezone.
 */
export function describeDeadline(
  dueDate: string | null | undefined,
  today: string,
): DeadlineDescriptor | null {
  if (!dueDate) return null;
  const difference = isoDay(dueDate);
  const current = isoDay(today);
  if (!Number.isFinite(difference) || !Number.isFinite(current)) return null;
  const days = Math.round((difference - current) / DAY_MS);
  if (days < 0) {
    const overdue = Math.abs(days);
    return {
      label: `Overdue by ${overdue} day${overdue === 1 ? "" : "s"}`,
      tone: "warning",
      days,
    };
  }
  if (days === 0) return { label: "Due today", tone: "warning", days };
  if (days === 1) return { label: "Due tomorrow", tone: "warning", days };
  return {
    label: `Due in ${days} days`,
    tone: days <= 3 ? "primary" : "neutral",
    days,
  };
}
