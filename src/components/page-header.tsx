import { cn } from "@/lib/utils";

/**
 * Compact workspace page header. One title, one line of context, primary
 * actions — deliberately smaller than the landing-page display typography.
 *
 * The default density is a **one-column / two-column grid**: on phones
 * everything stacks (title block, then the actions as a full-width row with
 * its buttons sharing the line evenly), and from `md` the actions sit in
 * their own right-hand column at the title's top edge. The old flex-wrap
 * version let long titles and action clusters negotiate for one line, which
 * wrapped arbitrarily mid-title on phones. The compact density (/ask) stays
 * a single centered row.
 */
export function PageHeader({
  title,
  description,
  meta,
  actions,
  icon,
  density = "default",
  className,
}: {
  title: string;
  description?: React.ReactNode;
  /** Optional contextual line (date, plan day, result count). */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** Optional tile rendered before the title block. */
  icon?: React.ReactNode;
  /** Compact is opt-in for task surfaces such as the full-height /ask route. */
  density?: "default" | "compact";
  className?: string;
}) {
  const compact = density === "compact";
  return (
    <header
      className={cn(
        "border-b border-border",
        compact
          ? "flex flex-nowrap items-center gap-2 pb-2"
          : "mb-5 grid grid-cols-1 gap-y-3 pb-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4",
        className,
      )}
    >
      <div className={cn("flex min-w-0 items-start", compact ? "gap-2" : "gap-3")}>
        {icon && <div className="shrink-0 pt-0.5">{icon}</div>}
        <div className="min-w-0">
          <h1
            className={cn(
              "font-semibold tracking-tight text-foreground",
              compact ? "truncate text-[1.1875rem] leading-7" : "text-xl",
            )}
          >
            {title}
          </h1>
          {description && (
            <p
              className={cn(
                "max-w-3xl leading-relaxed text-muted-foreground",
                compact ? "hidden text-xs sm:mt-0.5 sm:block" : "mt-1.5 text-xs sm:text-[13px]",
              )}
            >
              {description}
            </p>
          )}
          {meta && (
            <p
              className={cn(
                "flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground",
                compact ? "mt-0.5 leading-4" : "mt-1.5",
              )}
            >
              {meta}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div
          className={cn(
            compact
              ? "flex shrink-0 items-center gap-1"
              : "flex items-center gap-2 [&>*]:flex-1 md:flex-wrap md:justify-end md:[&>*]:flex-none",
          )}
        >
          {actions}
        </div>
      )}
    </header>
  );
}
