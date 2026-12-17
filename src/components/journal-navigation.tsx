"use client";

import Link from "next/link";
import { useId } from "react";
import { journalSectionHref, type JournalView } from "@/lib/journal/location";
import { cn } from "@/lib/utils";
import { PlainIcon } from "./icon";
import { Popover } from "./popover";
import type { JournalNavigation } from "./workspace-presentation";

const sections = [
  ["overview", "Overview", "dashboard"],
  ["today", "Today", "notebookPen"],
  ["timeline", "Timeline", "history"],
  ["insights", "Insights", "chart"],
  ["letters", "Letters", "mail"],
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
  const row = mobile ? "h-11 text-sm" : "h-9 text-sm";
  const childRow = mobile ? "h-11 text-sm" : "h-8 text-xs";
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
        className={
          expanded
            ? "ml-grouped mt-attached space-y-attached border-l border-sidebar-border pl-related"
            : "space-y-attached"
        }
      >
        {sections.map(([view, label, icon]) => {
          const current = active && view === (navigation?.selection.view ?? "overview");
          return (
            <li key={view}>
              <Link
                {...link(view, close)}
                aria-current={current ? "page" : undefined}
                data-liquid-nav={expanded ? "journal-" + view : undefined}
                className={cn(
                  "focus-ring flex items-center gap-related rounded-[var(--radius-control)] px-grouped font-medium",
                  childRow,
                  current
                    ? expanded
                      ? "text-foreground"
                      : "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <PlainIcon name={icon} size={16} tone="current" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }
  if (!expanded)
    return (
      <div className="flex justify-center">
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
                "focus-ring grid size-10 place-items-center rounded-[var(--radius-control)]",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <PlainIcon name="book" size={16} tone="current" />
            </button>
          }
        >
          {({ close }) => children(close)}
        </Popover>
      </div>
    );
  return (
    <>
      <div
        className={cn(
          "flex items-center font-medium",
          "rounded-[var(--radius-control)]",
          row,
          active && !open
            ? "text-foreground"
            : active
              ? "text-foreground"
              : "text-muted-foreground",
        )}
        data-liquid-nav="journal"
      >
        <Link
          {...link("overview")}
          aria-current={active && !open ? "page" : undefined}
          className="focus-ring flex h-full flex-1 items-center gap-related rounded-[var(--radius-control)] px-grouped transition-colors hover:bg-accent/60"
        >
          <PlainIcon name="book" size={16} tone="current" />
          Journal
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={open ? "Collapse Journal" : "Expand Journal"}
          className="focus-ring grid h-full aspect-square place-items-center rounded-[var(--radius-control)] hover:bg-accent/60"
          onClick={toggle}
        >
          <PlainIcon name={open ? "chevronDown" : "chevronRight"} size={16} tone="current" />
        </button>
      </div>
      {open && children()}
    </>
  );
}
