"use client";
import type { HTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { NumberRoll } from "@/components/ui/number-roll";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/class-names";

/**
 * One cell of a metric band — the Hairline stats-band grammar (label, one
 * figure, one quiet hint line, a 2px progress rule) with the links and
 * references this app's strips carry: a cell is a link, a button, or plain
 * content depending on whether it has a destination — static cells suppress
 * the chevron and the hover fill.
 *
 * The figure rolls (NumberRoll) whenever the value is a number — with
 * `roll` supplying format/locale control — and the value string always stays
 * the accessible text and the fallback. An optional `ring` slot carries a
 * circular gauge beside the figure (the task-day ring). Shared by the
 * dashboard overview, the dashboard preview, Today's Plan, the history KPIs,
 * the calendar strip, the tasks overview, /performance and the /compare
 * heads so every KPI on every surface is literally the same component.
 */

export interface MetricRoll {
  value: number;
  prefix?: string;
  suffix?: string;
  /** Intl.NumberFormat options, e.g. { maximumFractionDigits: 1 }. */
  format?: Intl.NumberFormatOptions;
  locales?: string | string[];
}

const DELTA_TONE: Record<string, string> = {
  "is-up": "text-success",
  "is-down": "text-destructive",
  "is-flat": "text-muted-foreground",
};

export function MetricCell({
  label,
  icon,
  value,
  hint,
  pct,
  tone,
  delta,
  onClick,
  href,
  roll,
  ring,
  aria,
  className,
  variant = "band",
}: {
  label: string;
  icon: IconName;
  value: number | string;
  hint: string;
  /** 0–1 progress for the rule; null renders a decorative empty rule. */
  pct: number | null;
  /** Semantic tone for the figure itself (danger when work is overdue,
   * success when a target gap reads ahead). */
  tone?: "danger" | "success";
  delta?: { tone: string; label: string } | null;
  onClick?: () => void;
  href?: string;
  /** Renders the figure as a formatted rolling number instead of the default. */
  roll?: MetricRoll | null;
  /** Optional circular gauge rendered beside the figure. */
  ring?: ReactNode;
  /** Overrides the default "${label}: ${value}. ${hint}" accessible name. */
  aria?: string;
  /** Extra classes on the cell (column spans for custom band plans). */
  className?: string;
  /** `ruled` drops the card, icon, chevron, gauge and empty track so a strip
   * reads as quiet readings between hairlines; the full band stays the
   * default for surfaces that keep the card grammar. */
  variant?: "band" | "ruled";
}) {
  const interactive = !!(href || onClick);
  const ruled = variant === "ruled";
  const figure = roll ? (
    <NumberRoll
      value={roll.value}
      format={roll.format}
      locales={roll.locales}
      prefix={roll.prefix}
      suffix={roll.suffix}
    />
  ) : typeof value === "number" ? (
    <NumberRoll value={value} from={0} duration={600} />
  ) : (
    value
  );
  const accessibleValue =
    aria ?? `${label}: ${typeof value === "number" ? String(value) : value}. ${hint}`;
  const inner = ruled ? (
    <>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-related gap-y-attached">
        <span
          className={cn(
            "font-serif text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground",
            tone === "danger" && "text-destructive",
            tone === "success" && "text-success",
          )}
        >
          {figure}
        </span>
        {delta && (
          <span
            className={cn(
              "text-xs font-medium tabular-nums",
              DELTA_TONE[delta.tone] ?? "text-muted-foreground",
            )}
          >
            {delta.label}
          </span>
        )}
      </span>
      <span className="truncate text-xs leading-snug text-muted-foreground">{hint}</span>
      {pct != null && (
        <span
          className="mt-attached block h-0.5 w-full bg-muted"
          role="progressbar"
          aria-label={`${label} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct * 100)}
        >
          <span
            className="block h-full bg-primary transition-[width] duration-300"
            style={{ width: `${Math.round(pct * 100)}%` }}
          />
        </span>
      )}
    </>
  ) : (
    <>
      <span className="flex min-w-0 items-center gap-attached">
        <PlainIcon name={icon} size={13} tone="muted" className="shrink-0" aria-hidden="true" />
        <span className="truncate text-[12px] text-muted-foreground">{label}</span>
        {interactive && (
          <PlainIcon name="chevronRight" size={12} tone="muted" className="ml-auto shrink-0" />
        )}
      </span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-related gap-y-attached">
        <span
          className={cn(
            "font-serif text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground",
            tone === "danger" && "text-destructive",
            tone === "success" && "text-success",
          )}
        >
          {figure}
        </span>
        {delta && (
          <span
            className={cn(
              "text-[12px] font-medium tabular-nums",
              DELTA_TONE[delta.tone] ?? "text-muted-foreground",
            )}
          >
            {delta.label}
          </span>
        )}
        {ring && <span className="ml-auto shrink-0 self-center">{ring}</span>}
      </span>
      <span className="truncate text-[12px] leading-relaxed text-muted-foreground">{hint}</span>
      <span
        className="mt-attached block h-0.5 w-full bg-muted"
        role={pct != null ? "progressbar" : undefined}
        aria-label={pct != null ? `${label} progress` : undefined}
        aria-valuemin={pct != null ? 0 : undefined}
        aria-valuemax={pct != null ? 100 : undefined}
        aria-valuenow={pct != null ? Math.round(pct * 100) : undefined}
        aria-hidden={pct == null ? true : undefined}
      >
        <span
          className={cn(
            "block h-full transition-[width] duration-300",
            pct != null ? "bg-primary" : "bg-transparent",
          )}
          style={{ width: `${Math.round((pct ?? 0) * 100)}%` }}
        />
      </span>
    </>
  );
  const cellClassName = ruled
    ? cn(
        "flex min-w-0 flex-col gap-attached bg-background px-region py-grouped text-left",
        "odd:pl-0 md:pl-region md:first:pl-0 md:last:pr-0",
        interactive
          ? "cursor-pointer transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          : "cursor-default",
        className,
      )
    : cn(
        "flex min-w-0 flex-col gap-attached bg-card px-region py-region text-left",
        interactive
          ? "cursor-pointer transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:px-5 sm:py-5"
          : "cursor-default",
        className,
      );
  if (href) {
    return (
      <Link href={href} className={cellClassName} aria-label={accessibleValue}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cellClassName}
        aria-label={accessibleValue}
      >
        {inner}
      </button>
    );
  }
  return <div className={cellClassName}>{inner}</div>;
}

/**
 * The divided strip several metric cells sit in: a card with a 1px hairline
 * grid inside, two cells wide on phones, four from md. The gap-px trick draws
 * every interior divider at any column count without per-cell border math.
 */
export function MetricBand({
  children,
  className,
  variant = "band",
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: "band" | "ruled" }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden bg-border",
        variant === "ruled"
          ? "border-y border-border"
          : "rounded-2xl shadow-[inset_0_0_0_1px_var(--border)] md:grid-cols-4",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/** Loading placeholder matching the real strip's cell rhythm. `ring` stubs
 * the circular gauge the live first cell carries; `count` and `className`
 * mirror a strip with a different plan (the dashboard's three cells). */
export function MetricStripSkeleton({
  label,
  ring = false,
  count = 4,
  className,
  variant = "band",
}: {
  label: string;
  ring?: boolean;
  count?: number;
  className?: string;
  variant?: "band" | "ruled";
}) {
  const ruled = variant === "ruled";
  return (
    <div aria-busy="true" aria-label={label}>
      <MetricBand className={className} variant={variant}>
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className={
              ruled
                ? "flex flex-col gap-attached bg-background px-region py-grouped odd:pl-0 md:pl-region md:first:pl-0 md:last:pr-0"
                : "flex flex-col gap-related bg-card px-region py-region sm:px-5 sm:py-5"
            }
          >
            <Skeleton width={80} height={12} />
            <div className="flex items-center justify-between gap-related">
              <Skeleton width={80} height={ruled ? 24 : 28} />
              {!ruled && index === 0 && ring && <Skeleton shape="circle" width={30} />}
            </div>
            <Skeleton width={96} height={12} />
            {!ruled && <Skeleton height={2} className="mt-attached" />}
          </div>
        ))}
      </MetricBand>
    </div>
  );
}
