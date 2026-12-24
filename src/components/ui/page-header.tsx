import * as React from "react";
import { cn } from "@/components/ui/class-names";
import { Icon } from "@/components/ui/icon";
import { WorkspaceAskSidebarContext } from "@/components/ui/workspace-ask-sidebar";

/**
 * Compact workspace page header. One title, one line of context, primary
 * actions — deliberately smaller than the landing-page display typography.
 *
 * The default density is a **one-column / two-column grid**: on phones
 * everything stacks (title block, then the actions as a full-width row with
 * its buttons sharing the line evenly), and from `md` the actions sit in
 * their own right-hand column at the title's top edge. The old flex-wrap
 * version let long titles and action clusters negotiate for one line, which
 * wrapped arbitrarily mid-title on phones. The compact density (/ask) keeps
 * title and description inline, with the actions at the far right.
 */
export function PageHeader({
  title,
  description,
  meta,
  actions,
  leadingActions,
  icon,
  density = "default",
  className,
}: {
  title: string;
  description?: React.ReactNode;
  /** Optional contextual line (date, plan day, result count). */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** Ask-only actions beside the collapsed sidebar trigger. */
  leadingActions?: React.ReactNode;
  /** Optional tile rendered before the title block. */
  icon?: React.ReactNode;
  /** Compact is opt-in for task surfaces such as the full-height /ask route. */
  density?: "default" | "compact" | "ask";
  className?: string;
}) {
  const compact = density === "compact";
  const ask = density === "ask";
  const sidebar = React.useContext(WorkspaceAskSidebarContext);
  return (
    <header
      className={cn(
        "border-b border-border",
        ask
          ? "flex h-14 shrink-0 flex-nowrap items-center gap-1 px-2 sm:px-3"
          : compact
            ? "flex min-h-10 flex-nowrap items-center gap-2 pb-1"
            : "mb-5 grid grid-cols-1 gap-y-3 pb-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4",
        className,
      )}
    >
      {ask && sidebar.toggle ? (
        <button
          type="button"
          aria-label="Open chat sidebar"
          title="Open chat sidebar"
          onClick={sidebar.toggle}
          className={cn(
            "focus-ring grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:size-11",
            sidebar.open && "lg:hidden",
          )}
        >
          <Icon name="panelLeft" size={16} />
        </button>
      ) : null}
      {ask && leadingActions ? (
        <div className="flex shrink-0 items-center gap-1">{leadingActions}</div>
      ) : null}
      <div
        className={cn(
          "flex min-w-0",
          ask
            ? "flex-1 items-center justify-center gap-1"
            : compact
              ? "flex-1 items-center gap-2"
              : "items-start gap-3",
        )}
      >
        {icon && <div className="shrink-0 pt-0.5">{icon}</div>}
        <div className={cn("min-w-0", (ask || compact) && "flex min-w-0 items-baseline gap-2")}>
          <h1
            title={ask || compact ? title : undefined}
            className={cn(
              "font-semibold tracking-tight text-foreground",
              ask
                ? title === "New chat"
                  ? "sr-only"
                  : "min-w-0 truncate text-ask leading-5"
                : compact
                  ? "min-w-0 truncate text-base leading-6"
                  : "text-lg",
            )}
          >
            {title}
          </h1>
          {description && (
            <p
              className={cn(
                "max-w-3xl leading-relaxed text-muted-foreground",
                ask
                  ? "sr-only"
                  : compact
                    ? "shrink-0 whitespace-nowrap text-xs"
                    : "mt-1.5 text-xs sm:text-ask",
              )}
            >
              {description}
            </p>
          )}
          {meta && (
            <div
              className={cn(
                "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground",
                ask || compact ? "mt-0.5 leading-4" : "mt-1.5",
              )}
            >
              {meta}
            </div>
          )}
        </div>
      </div>
      {actions && (
        <div
          className={cn(
            ask
              ? "ml-auto flex shrink-0 items-center gap-1"
              : compact
                ? "ml-auto flex shrink-0 items-center gap-1"
                : "flex items-center gap-2 [&>*]:flex-1 md:flex-wrap md:justify-end md:[&>*]:flex-none",
          )}
        >
          {actions}
        </div>
      )}
    </header>
  );
}
