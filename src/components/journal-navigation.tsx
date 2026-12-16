"use client";

import Link from "next/link";
import { useId } from "react";
import { journalSectionHref, type JournalView } from "@/lib/journal/location";
import { cn } from "@/lib/utils";
import controlSize from "./control-size.module.css";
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
  onNavigate,
}: {
  navigation: JournalNavigation | null;
  active: boolean;
  expanded: boolean;
  open: boolean;
  toggle: () => void;
  onNavigate: () => void;
}) {
  const id = useId();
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
          expanded ? "ml-3 mt-0.5 space-y-0.5 border-l border-sidebar-border pl-2" : "space-y-1"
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
                  "flex items-center rounded-lg font-medium focus-visible:ring-2 focus-visible:ring-ring outline-none",
                  controlSize.sm,
                  controlSize.row,
                  current
                    ? expanded
                      ? "text-primary-foreground"
                      : "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span className={controlSize.icon}>
                  <PlainIcon name={icon} size={14} tone="current" />
                </span>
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
                "grid place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
                controlSize.sm,
                controlSize.square,
                active ? "text-primary-foreground" : "hover:bg-accent text-muted-foreground",
              )}
            >
              <span className={controlSize.icon}>
                <PlainIcon name="book" size={15} tone="current" />
              </span>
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
          "flex items-center rounded-lg font-medium",
          controlSize.sm,
          controlSize.row,
          active && !open
            ? "text-primary-foreground"
            : active
              ? "text-foreground"
              : "text-muted-foreground",
        )}
        data-liquid-nav="journal"
      >
        <Link
          {...link("overview")}
          aria-current={active && !open ? "page" : undefined}
          className="flex h-full flex-1 items-center gap-2 rounded-lg px-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={controlSize.icon}>
            <PlainIcon name="book" size={14} tone="current" />
          </span>
          Journal
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={open ? "Collapse Journal" : "Expand Journal"}
          className="grid h-full aspect-square place-items-center rounded-lg outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
          onClick={toggle}
        >
          <span className={controlSize.icon}>
            <PlainIcon name={open ? "chevronDown" : "chevronRight"} size={14} tone="current" />
          </span>
        </button>
      </div>
      {open && children()}
    </>
  );
}
