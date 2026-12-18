"use client";

import Link from "next/link";
import { useId } from "react";
import { journalSectionHref, type JournalView } from "@/features/journal/location";
import { cn } from "@/components/ui/class-names";
import { Collapsible } from "@/components/ui/collapsible";
import { PlainIcon } from "@/components/ui/icon";
import { Popover } from "@/components/ui/popover";
import { SIDEBAR_NAVIGATION } from "./sidebar-navigation-layout";
import type { JournalNavigation } from "@/features/workspace/client/workspace-presentation";

const sections = [
  ["overview", "Overview", "dashboard", "text-chart-4"],
  ["today", "Today", "notebookPen", "text-warning"],
  ["timeline", "Timeline", "history", "text-chart-2"],
  ["insights", "Insights", "chart", "text-chart-3"],
  ["letters", "Letters", "mail", "text-primary"],
] as const;

export function JournalNavigationRow({
  navigation,
  active,
  expanded,
  open,
  toggle,
  mobile,
  onNavigate,
}: {
  navigation: JournalNavigation | null;
  active: boolean;
  expanded: boolean;
  open: boolean;
  toggle: () => void;
  mobile: boolean;
  onNavigate: () => void;
}) {
  const id = useId();
  const childRow = mobile
    ? cn(SIDEBAR_NAVIGATION.mobileRowHeight, SIDEBAR_NAVIGATION.mobileTouchTarget, "text-xs")
    : cn(SIDEBAR_NAVIGATION.desktopRowHeight, "text-xs");
  function link(view: JournalView, close?: () => void) {
    return {
      href: journalSectionHref(view, navigation?.selection, navigation?.today),
      prefetch: false,
      "data-journal-view": view,
      onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          return;
        if (navigation) {
          event.preventDefault();
          if (!navigation.navigate(view)) return;
        }
        close?.();
        onNavigate();
      },
    };
  }
  function children(close?: () => void) {
    return (
      <ul
        id={id}
        aria-label="Journal sections"
        className={cn(
          mobile ? "flex flex-col gap-3" : "space-y-attached",
          expanded && "ml-grouped border-l border-sidebar-border pl-related",
        )}
      >
        {sections.map(([view, label, icon, iconColor]) => {
          const current = active && view === (navigation?.selection.view ?? "overview");
          return (
            <li key={view}>
              <Link
                {...link(view, close)}
                aria-current={current ? "page" : undefined}
                data-liquid-nav={expanded ? "journal-" + view : undefined}
                className={cn(
                  "focus-ring group relative rounded-[var(--radius-control)] font-medium",
                  childRow,
                  SIDEBAR_NAVIGATION.expandedNestedRow,
                  current
                    ? expanded
                      ? "text-foreground"
                      : "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span className={cn(SIDEBAR_NAVIGATION.iconSlot, iconColor)}>
                  <PlainIcon name={icon} size={14} tone="current" />
                </span>
                <span className="min-w-0 flex-1 truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }
  if (!expanded)
    return (
      <div className={SIDEBAR_NAVIGATION.railSlot}>
        <span className={SIDEBAR_NAVIGATION.railCell}>
          <Popover
            side="right"
            width={180}
            label="Journal"
            className="p-2"
            trigger={
              <button
                type="button"
                aria-label="Journal"
                title="Journal"
                data-liquid-nav="journal"
                className={cn(
                  "focus-ring grid place-items-center rounded-[var(--radius-control)]",
                  mobile
                    ? cn(
                        SIDEBAR_NAVIGATION.mobileRowHeight,
                        "w-8",
                        SIDEBAR_NAVIGATION.mobileTouchTarget,
                      )
                    : SIDEBAR_NAVIGATION.collapsedControl,
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <PlainIcon name="book" size={14} tone="current" className="text-chart-1" />
              </button>
            }
          >
            {({ close }) => children(close)}
          </Popover>
        </span>
      </div>
    );
  return (
    <Collapsible
      open={open}
      onOpenChange={toggle}
      labels={{ closed: "Journal", open: "Journal" }}
      placement="top"
      size="sm"
      className={mobile ? "gap-3" : undefined}
      leading={
        <span className={cn(SIDEBAR_NAVIGATION.iconSlot, "text-chart-1")}>
          <PlainIcon name="book" size={14} tone="current" />
        </span>
      }
      buttonClassName={cn(
        SIDEBAR_NAVIGATION.expandedRow,
        mobile
          ? cn(SIDEBAR_NAVIGATION.mobileRowHeight, SIDEBAR_NAVIGATION.mobileTouchTarget)
          : SIDEBAR_NAVIGATION.desktopRowHeight,
        active
          ? cn("font-semibold text-primary", !open && "bg-primary/[0.08]")
          : "text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground",
      )}
      buttonProps={{
        "data-liquid-nav": "journal",
        "aria-current": active && !open ? "page" : undefined,
      }}
    >
      {children()}
    </Collapsible>
  );
}
