"use client";
import type { ReactNode } from "react";
import { Icon, PlainIcon, type IconName } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";

export function EmptyChart({
  children = "Your progress will appear after your first mock.",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span
        className="mb-grouped grid size-11 place-items-center rounded-2xl bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <Icon name="activity" size={20} tone="muted" />
      </span>
      <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}

/**
 * A workspace panel: one plain card with a heading row (optional glyph,
 * eyebrow, title, description) and an optional action. The dashboard, the
 * history list and several other workspace routes share it so their headers
 * cannot drift apart.
 *
 * The icon is a plain muted glyph beside the title, not a tinted tile: colour
 * belongs to the data and the one primary action, never to panel chrome.
 */
export function Panel({
  title,
  description,
  action,
  icon,
  children,
  className = "",
  dense = false,
  eyebrow,
  descriptionClassName,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Optional glyph shown inline before the title. */
  icon?: IconName;
  children: ReactNode;
  className?: string;
  /** Compact dashboard header/body spacing. */
  dense?: boolean;
  /** Small-caps label above the title (the mockup's "THIS WEEK"). */
  eyebrow?: string;
  /** Extra classes for the description line (e.g. hiding it at one width). */
  descriptionClassName?: string;
}) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-2xl bg-card text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-start justify-between gap-grouped",
          dense
            ? "px-region pb-related pt-grouped"
            : "px-region pb-grouped pt-region sm:px-5 sm:pb-grouped sm:pt-5",
        )}
      >
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {eyebrow}
            </p>
          )}
          <h2
            className={cn(
              "flex items-center gap-related font-semibold tracking-[-0.01em] text-foreground",
              dense
                ? "text-[15px] leading-snug"
                : cn("text-base leading-snug", eyebrow && "mt-attached"),
            )}
          >
            {icon && (
              <PlainIcon
                name={icon}
                size={dense ? 15 : 16}
                tone="muted"
                className="shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 truncate">{title}</span>
          </h2>
          {description && (
            <p
              className={cn(
                "text-[13px] leading-relaxed text-muted-foreground",
                dense ? "mt-attached text-[12px]" : "mt-attached",
                descriptionClassName,
              )}
            >
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}
