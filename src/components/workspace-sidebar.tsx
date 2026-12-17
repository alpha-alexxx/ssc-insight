"use client";

import Link from "next/link";
import { ROUTE_FORWARD } from "@/components/page-transition";
import { usePathname } from "next/navigation";
import { useRef, useState, type RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/dialog";
import { DropdownMenu, type MenuEntry } from "@/components/dropdown-menu";
import { Icon, PlainIcon } from "@/components/icon";
import { useIconDrive } from "./icon-drive";
import { LiquidNav } from "@/components/liquid-nav";
import { Tooltip } from "@/components/tooltip";
import { NumberRoll } from "@/components/number-roll";
import { Progress } from "@/components/progress";
import { Skeleton } from "@/components/skeleton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { authClient } from "@/lib/auth/client";
import { istTodayIso } from "@/lib/plan/view-model";
import { notificationQueryOptions } from "@/lib/queries/notifications";
import { VIEW_HREF, type AppView } from "@/lib/routes";
import { formatBytes } from "@/lib/storage/file-view";
import { cn } from "@/lib/utils";
import type { SidebarSummary } from "@/lib/workspace/sidebar-summary-types";
import { JournalNavigationRow } from "./journal-navigation";
import type { JournalNavigation } from "./workspace-presentation";
import { WorkspaceNotificationCenter } from "./workspace-notification-center";

/**
 * Workspace sidebar — the panel itself.
 *
 * Desktop: a floating <aside> that folds between expanded (16rem) and the icon rail
 * (3rem); the state persists in the `sidebar_state` cookie so the server
 * layout renders the right first paint.
 * Mobile: hosted inside the header's navigation Sheet.
 */

/** Plan-day route for "today" (IST) — computed per render, not at module load. */
export function planHref(dateIso?: string): `/${string}` {
  return `/plan/${dateIso ?? istTodayIso()}`;
}

export const VIEW_META: Record<
  AppView,
  { label: string; icon: Parameters<typeof PlainIcon>[0]["name"] }
> = {
  journal: { label: "Journal", icon: "book" },
  dashboard: { label: "Dashboard", icon: "dashboard" },
  calendar: { label: "Study calendar", icon: "calendar" },
  plans: { label: "Custom schedules", icon: "calendarCheck" },
  tasks: { label: "My tasks", icon: "list" },
  plan: { label: "Today's plan", icon: "todayPlan" },
  history: { label: "Mock history", icon: "history" },
  compare: { label: "Compare mocks", icon: "compare" },
  performance: { label: "Performance", icon: "chart" },
  add: { label: "Log a mock", icon: "add" },
  ask: { label: "AI Coach", icon: "coach" },
  storage: { label: "Storage", icon: "storage" },
  errorLog: { label: "Error log", icon: "warning" },
  status: { label: "API status", icon: "activity" },
  trash: { label: "Trash", icon: "trash" },
  settings: { label: "Settings", icon: "settings" },
};

export const AI_COACH_ITEM = {
  view: "ask",
  label: "AI Coach",
  href: VIEW_HREF.ask,
} as const;

export const PRIMARY_ITEMS = [
  { view: "dashboard", label: "Dashboard", href: VIEW_HREF.dashboard },
  AI_COACH_ITEM,
] as const;

export const NAV_GROUPS: {
  label: string;
  items: {
    view: AppView;
    label: string;
    href: string | (() => string);
    /**
     * Demoted child row: expanded mode renders it as a compact, indented
     * text row beneath the row above it (no icon, smaller type) — the
     * folded rail keeps the plain icon button. "Custom schedules" rides
     * under "Study calendar" this way: same workspace, quieter entry.
     */
    subtle?: boolean;
  }[];
}[] = [
  {
    label: "Study planner",
    items: [
      { view: "calendar", label: "Study calendar", href: VIEW_HREF.calendar },
      {
        view: "plans",
        label: "Custom schedules",
        href: VIEW_HREF.plans,
        subtle: true,
      },
      { view: "plan", label: "Today's plan", href: planHref },
      { view: "tasks", label: "My tasks", href: VIEW_HREF.tasks },
      { view: "journal", label: "Journal", href: VIEW_HREF.journal },
    ],
  },
  {
    label: "Results",
    items: [
      { view: "history", label: "Mock history", href: VIEW_HREF.history },
      { view: "compare", label: "Compare mocks", href: VIEW_HREF.compare },
      {
        view: "performance",
        label: "Performance",
        href: VIEW_HREF.performance,
      },
    ],
  },
  {
    label: "System",
    items: [
      { view: "storage", label: "Storage", href: VIEW_HREF.storage },
      { view: "errorLog", label: "Error log", href: VIEW_HREF.errorLog },
      { view: "status", label: "API status", href: VIEW_HREF.status },
      { view: "trash", label: "Trash", href: VIEW_HREF.trash },
    ],
  },
];

export type SidebarSummaryState = {
  status: "loading" | "ready" | "unavailable";
  data: SidebarSummary | null;
};

const EMPTY_SUMMARY_STATE: SidebarSummaryState = {
  status: "unavailable",
  data: null,
};

function resolveHref(href: string | (() => string)): string {
  return typeof href === "function" ? href() : href;
}

/* ------------------------------------------------------------------ */
/*  Navigation item                                                    */
/* ------------------------------------------------------------------ */

type NavItemView = {
  view: AppView;
  label: string;
  href: string;
  subtle?: boolean;
};

function itemCount(
  view: AppView,
  summary: SidebarSummaryState,
): { value: number; label: string; danger?: boolean } | null {
  if (summary.status !== "ready" || !summary.data) return null;
  if (view === "history") {
    return {
      value: summary.data.attempts,
      label: `${summary.data.attempts} saved ${summary.data.attempts === 1 ? "mock" : "mocks"}`,
    };
  }
  if (view === "tasks") {
    return {
      value: summary.data.openTasks,
      danger: summary.data.overdueTasks > 0,
      label: `${summary.data.openTasks} open ${summary.data.openTasks === 1 ? "task" : "tasks"}${
        summary.data.overdueTasks ? `, ${summary.data.overdueTasks} overdue` : ""
      }`,
    };
  }
  if (view === "plans") {
    return {
      value: summary.data.schedules,
      label: `${summary.data.schedules} custom ${summary.data.schedules === 1 ? "schedule" : "schedules"}`,
    };
  }
  return null;
}

function itemTooltip(item: NavItemView, summary: SidebarSummaryState) {
  const count = itemCount(item.view, summary);
  return count ? `${item.label} · ${count.label}` : item.label;
}

function ItemMeta({ item, summary }: { item: NavItemView; summary: SidebarSummaryState }) {
  const isTodayPlan = item.view === "plan";
  const count = itemCount(item.view, summary);
  const loading =
    summary.status === "loading" &&
    (item.view === "history" || item.view === "tasks" || item.view === "plans");

  if (loading)
    return (
      <span role="status" aria-label="Loading count" className="ml-auto flex shrink-0">
        <Skeleton width={20} height={8} className="rounded-full" />
      </span>
    );
  if (isTodayPlan) {
    return (
      <span className="shrink-0 rounded-full bg-primary/10 px-grouped py-attached text-xs font-semibold text-primary ring-1 ring-primary/15">
        Today
      </span>
    );
  }
  if (count) {
    return (
      <span
        aria-label={count.label}
        data-sidebar-count={count.value}
        data-sidebar-count-label={count.label}
        className={cn(
          "shrink-0 text-xs font-medium tabular-nums",
          count.danger ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {count.value}
      </span>
    );
  }
  return null;
}

function NavItem({
  item,
  active,
  expanded,
  variant,
  summary,
  onNavigate,
}: {
  item: NavItemView;
  active: boolean;
  expanded: boolean;
  variant: "desktop" | "mobile";
  summary: SidebarSummaryState;
  onNavigate: () => void;
}) {
  const { triggers, Scope } = useIconDrive();
  const isSubtleRow = expanded === true && item.subtle === true;
  const onLinkClick = () => {
    triggers.onClick?.();
    onNavigate();
  };

  const link = (
    <Scope>
      <Link
        {...triggers}
        href={item.href}
        transitionTypes={item.view === "plans" ? [ROUTE_FORWARD] : undefined}
        aria-current={active ? "page" : undefined}
        onClick={onLinkClick}
        data-liquid-nav={item.view}
        style={active ? { color: "var(--primary)" } : undefined}
        className={cn(
          "focus-ring group relative flex items-center rounded-[var(--radius-control)] transition-[color,background-color] duration-200 motion-reduce:transition-none",
          isSubtleRow
            ? "h-7 w-full justify-start pl-8 pr-related text-xs"
            : variant === "mobile"
              ? "h-11 w-full justify-start gap-related px-grouped text-sm"
              : expanded
                ? "h-8 w-full justify-start gap-related px-related text-sm"
                : "mx-auto size-8 justify-center px-0",
          active
            ? "font-semibold text-primary"
            : isSubtleRow
              ? "font-normal text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              : "font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground",
        )}
      >
        {(!expanded || !item.subtle) && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
              active ? "text-current" : "text-muted-foreground group-hover:text-foreground",
            )}
          >
            <PlainIcon name={VIEW_META[item.view].icon} size={16} tone="current" />
          </span>
        )}

        {expanded && (
          <>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <ItemMeta item={item} summary={summary} />
          </>
        )}
      </Link>
    </Scope>
  );

  if (expanded) return link;

  return (
    <Tooltip content={itemTooltip(item, summary)} side="right">
      <span className="flex w-full justify-center">{link}</span>
    </Tooltip>
  );
}

function AddMockRow({
  active,
  expanded,
  variant,
  onAddMock,
}: {
  active: boolean;
  expanded: boolean;
  variant: "desktop" | "mobile";
  onAddMock: () => void;
}) {
  const { triggers, Scope } = useIconDrive();
  const button = (
    <Scope>
      <button
        {...triggers}
        type="button"
        onClick={() => {
          triggers.onClick?.();
          onAddMock();
        }}
        aria-current={active ? "page" : undefined}
        data-liquid-nav="add"
        style={active ? { color: "var(--primary)" } : undefined}
        className={cn(
          "focus-ring group relative flex items-center rounded-[var(--radius-control)] font-semibold transition-[color,background-color] duration-200 motion-reduce:transition-none",
          variant === "mobile"
            ? "h-11 w-full justify-start gap-related px-grouped text-sm"
            : expanded
              ? "h-8 w-full justify-start gap-related px-related text-sm"
              : "mx-auto size-8 justify-center px-0",
          active ? "text-primary" : "bg-primary/8 text-primary hover:bg-primary/12",
        )}
      >
        <span className="flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105">
          <Icon name="plus" size={16} tone="primary" />
        </span>
        {expanded && <span className="min-w-0 flex-1 truncate text-left">Log a mock</span>}
      </button>
    </Scope>
  );

  if (expanded) return button;

  return (
    <Tooltip content="Log a mock" side="right">
      <span className="flex w-full justify-center">{button}</span>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/*  Footer summary + account dropdown                                  */
/* ------------------------------------------------------------------ */

function SidebarSummaryOverview({
  name,
  email,
  imageUrl,
  summary,
}: {
  name: string;
  email: string;
  imageUrl: string;
  summary: SidebarSummaryState;
}) {
  const displayName = name || "My workspace";
  const displayEmail = email || "Private account";
  const data = summary.status === "ready" ? summary.data : null;

  return (
    <div
      data-sidebar-summary-overview=""
      data-summary-state={summary.status}
      className="w-[18rem] max-w-[calc(100vw-16px)] border-b border-border bg-popover p-grouped"
    >
      <div className="flex min-w-0 items-center gap-related">
        <Avatar name={displayName} src={imageUrl || undefined} size="sm" status="online" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold leading-tight text-foreground">
            {displayName}
          </span>
          <span className="mt-attached block truncate text-xs leading-tight text-muted-foreground">
            {displayEmail}
          </span>
        </span>
      </div>

      {!data ? (
        <div
          aria-busy={summary.status === "loading" || undefined}
          aria-label={
            summary.status === "loading" ? "Loading study summary" : "Study summary unavailable"
          }
          className="mt-grouped rounded-[var(--radius-card)] border border-border bg-background/55 p-grouped"
        >
          {summary.status === "loading" ? (
            <div className="flex flex-col gap-related">
              <Skeleton width={106} height={12} />
              <Skeleton width={176} height={20} />
              <Skeleton height={4} />
            </div>
          ) : (
            <>
              <p className="text-xs font-semibold text-foreground">Study summary unavailable</p>
              <p className="mt-attached text-xs leading-relaxed text-muted-foreground">
                Plan, storage, and todo figures will return when the workspace can read them.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-grouped grid grid-cols-[minmax(0,0.78fr)_minmax(0,1fr)] items-stretch gap-grouped">
          <div className="flex min-w-0 flex-col rounded-[var(--radius-card)] bg-primary/8 p-grouped">
            <span className="text-xs font-medium text-muted-foreground">Study plan</span>
            <NumberRoll
              value={data.plan.completionPct}
              suffix="%"
              data-summary-plan=""
              className="mt-attached min-w-0 font-serif text-2xl font-semibold leading-none tracking-[-0.04em] text-foreground"
            />
            <Progress
              value={data.plan.completionPct}
              tone="primary"
              showValue={false}
              ariaLabel="Study plan assignments complete"
              className="mt-related [&>div]:h-0.5"
            />
            <p className="mt-related text-xs leading-tight text-muted-foreground">
              {data.plan.completedAssignments} of {data.plan.totalAssignments} assignments complete
            </p>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-related">
            <div>
              <div className="flex items-baseline justify-between gap-related">
                <span className="text-xs font-medium text-muted-foreground">Storage</span>
                {data.storage && data.storage.completionPct !== null ? (
                  <NumberRoll
                    value={data.storage.completionPct}
                    suffix="%"
                    data-summary-storage=""
                    className={cn(
                      "text-xs font-semibold",
                      data.storage.completionPct >= 90 ? "text-warning" : "text-foreground",
                    )}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">Unavailable</span>
                )}
              </div>
              {data.storage && data.storage.completionPct !== null ? (
                <>
                  <Progress
                    value={data.storage.completionPct}
                    tone={data.storage.completionPct >= 90 ? "warning" : "primary"}
                    showValue={false}
                    ariaLabel="Cloud storage used"
                    className="mt-related [&>div]:h-0.5"
                  />
                  <p className="mt-related text-xs leading-tight text-muted-foreground">
                    {formatBytes(data.storage.usedBytes)} of {formatBytes(data.storage.quotaBytes)}{" "}
                    used
                    {data.storage.completionPct >= 90 && (
                      <span className="block font-medium text-warning">Nearly full</span>
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-related text-xs leading-tight text-muted-foreground">
                  Cloud storage is unavailable.
                </p>
              )}
            </div>

            <div className="border-t border-border pt-related">
              <div className="flex items-baseline justify-between gap-related">
                <span className="text-xs font-medium text-muted-foreground">Todos</span>
                <span className="flex items-baseline gap-attached text-xs font-semibold text-foreground">
                  <NumberRoll value={data.openTasks} data-summary-todos="" />
                  <span>open</span>
                </span>
              </div>
              <p
                className={cn(
                  "mt-attached text-xs leading-tight",
                  data.overdueTasks > 0 ? "font-medium text-warning" : "text-muted-foreground",
                )}
              >
                {data.overdueTasks > 0
                  ? `${data.overdueTasks} overdue`
                  : data.openTasks
                    ? "Nothing overdue"
                    : "All clear"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SidebarUserMenu({
  name,
  email,
  imageUrl,
  expanded,
  variant,
  summary,
  unreadActivityCount,
  onOpenNotifications,
  onGoTo,
  onShowHelp,
  triggerRef,
}: {
  name: string;
  email: string;
  imageUrl: string;
  expanded: boolean;
  variant: "desktop" | "mobile";
  summary: SidebarSummaryState;
  unreadActivityCount: number;
  onOpenNotifications: () => void;
  onGoTo: (next: "settings") => void;
  onShowHelp?: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const signOut = () => {
    setSigningOut(true);
    void authClient.signOut({ callbackURL: "/" });
  };

  const displayName = name || "My workspace";
  const displayEmail = email || "Private account";
  const data = summary.status === "ready" ? summary.data : null;
  const planLabel = data ? `study plan ${data.plan.completionPct}% complete` : null;
  const storageLabel = data
    ? data.storage && data.storage.completionPct !== null
      ? `storage ${data.storage.completionPct}% used`
      : "storage unavailable"
    : null;
  const todoLabel = data
    ? `${data.openTasks} open ${data.openTasks === 1 ? "todo" : "todos"}, ${data.overdueTasks} overdue`
    : null;
  const summaryLabel =
    data && planLabel && storageLabel && todoLabel
      ? `${planLabel}, ${storageLabel}, ${todoLabel}`
      : summary.status === "loading"
        ? "study summary loading"
        : "study summary unavailable";
  const unreadLabel = unreadActivityCount
    ? `, ${unreadActivityCount} unread workspace ${unreadActivityCount === 1 ? "update" : "updates"}`
    : "";

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={`Open account menu. ${summaryLabel}${unreadLabel}`}
      aria-busy={summary.status === "loading" || undefined}
      data-sidebar-summary-trigger=""
      className={cn(
        "focus-ring relative rounded-[var(--radius-control)] transition-[color,background-color] hover:bg-accent motion-reduce:transition-none",
        expanded
          ? "grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-related px-related py-related text-left"
          : "mx-auto grid size-8 place-items-center p-0",
        variant === "mobile" && "min-h-14",
        menuOpen && "bg-accent",
      )}
    >
      {expanded && (
        <span className="min-w-0">
          {data ? (
            <>
              <span className="flex items-baseline gap-attached font-serif text-sm font-semibold leading-none tracking-[-0.025em] text-foreground">
                <NumberRoll value={data.plan.completionPct} suffix="%" data-summary-plan="" />
                <span>planned</span>
              </span>
              <span className="mt-attached flex flex-wrap items-center gap-x-related gap-y-attached text-xs leading-tight text-muted-foreground">
                <span>
                  Storage{" "}
                  {data.storage && data.storage.completionPct !== null ? (
                    <>
                      <NumberRoll
                        value={data.storage.completionPct}
                        suffix="%"
                        data-summary-storage=""
                      />
                    </>
                  ) : (
                    "unavailable"
                  )}
                </span>
                <span>
                  <NumberRoll value={data.openTasks} data-summary-todos="" />{" "}
                  {data.openTasks === 1 ? "todo" : "todos"}
                </span>
              </span>
            </>
          ) : summary.status === "loading" ? (
            <span aria-hidden="true" className="flex flex-col gap-attached">
              <Skeleton width={92} height={12} />
              <Skeleton width={150} height={10} />
            </span>
          ) : (
            <>
              <span className="block text-sm font-semibold leading-none text-foreground">
                Summary unavailable
              </span>
              <span className="mt-attached block text-xs leading-tight text-muted-foreground">
                Plan · Storage · Todos
              </span>
            </>
          )}
        </span>
      )}

      <span className="relative">
        <Avatar
          name={displayName}
          src={imageUrl || undefined}
          size="sm"
          status={signingOut ? "away" : "online"}
        />
        {unreadActivityCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-sidebar bg-primary"
          />
        )}
      </span>

      {expanded && (
        <PlainIcon
          name="chevronDown"
          size={14}
          tone="muted"
          className={cn(
            "transition-transform duration-200 motion-reduce:transition-none",
            menuOpen && "rotate-180",
          )}
        />
      )}
    </button>
  );

  const items: MenuEntry[] = [
    {
      id: "notifications",
      label: unreadActivityCount
        ? `Notifications (${unreadActivityCount} unread)`
        : "Notifications",
      icon: <PlainIcon name="bell" size={14} />,
      onSelect: () => {
        setMenuOpen(false);
        onOpenNotifications();
      },
    },
    ...(onShowHelp
      ? [
          {
            id: "shortcuts",
            label: "Shortcuts",
            icon: <PlainIcon name="help" size={14} />,
            onSelect: () => {
              setMenuOpen(false);
              onShowHelp();
            },
          } satisfies MenuEntry,
        ]
      : []),
    {
      id: "settings",
      label: "Settings",
      icon: <PlainIcon name="settings" size={14} />,
      onSelect: () => {
        setMenuOpen(false);
        onGoTo("settings");
      },
    },
    { type: "separator" },
    {
      id: "signout",
      label: "Log out",
      icon: <PlainIcon name="logout" size={14} />,
      destructive: true,
      onSelect: () => {
        setMenuOpen(false);
        setConfirmOpen(true);
      },
    },
  ];

  const menu = (
    <>
      <DropdownMenu
        trigger={triggerButton}
        triggerClassName={expanded ? "w-full" : undefined}
        items={items}
        header={
          <SidebarSummaryOverview
            name={displayName}
            email={displayEmail}
            imageUrl={imageUrl}
            summary={summary}
          />
        }
        side="top"
        align="start"
        label="Account"
        minWidth={288}
        open={menuOpen}
        onOpenChange={setMenuOpen}
      />

      <Dialog
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!signingOut) setConfirmOpen(next);
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Log out of workspace?</DialogTitle>
            <DialogDescription>
              You can sign back in any time to pick up right where you left off.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="overflow-hidden rounded-[var(--radius-panel)] border border-sidebar-border/80 bg-accent/40">
              <div className="flex items-center gap-grouped p-grouped">
                <Avatar name={displayName} src={imageUrl || undefined} size="sm" status="online" />
                <div className="grid min-w-0 flex-1 text-left">
                  <span className="truncate text-xs font-semibold leading-tight text-foreground">
                    {displayName}
                  </span>
                  <span className="mt-attached truncate text-xs leading-tight text-muted-foreground">
                    {displayEmail}
                  </span>
                </div>
                <span className="shrink-0 rounded-[var(--radius-control)] bg-primary/10 px-related py-attached text-xs font-semibold text-primary">
                  Synced
                </span>
              </div>
              <div className="h-px w-full bg-sidebar-border/70" aria-hidden="true" />
              <div className="flex items-center gap-related bg-background/50 px-grouped py-related text-xs text-muted-foreground">
                <PlainIcon name="layers" size={14} tone="primary" />
                <span className="truncate">
                  Your study plan, mock history, and tasks stay saved.
                </span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={signingOut}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={signOut}
              disabled={signingOut}
              className="gap-related"
            >
              <PlainIcon name="logout" size={14} tone="current" />
              <span>{signingOut ? "Signing out…" : "Log out"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (expanded || variant === "mobile") return menu;

  const tooltipSummary = data
    ? `Study plan ${data.plan.completionPct}% complete · ${
        data.storage && data.storage.completionPct !== null
          ? `Storage ${data.storage.completionPct}% used`
          : "Storage unavailable"
      } · ${data.openTasks} open ${data.openTasks === 1 ? "todo" : "todos"}`
    : summary.status === "loading"
      ? "Study summary loading"
      : "Study summary unavailable";

  return (
    <Tooltip content={tooltipSummary} side="right" disabled={menuOpen}>
      <span className="flex justify-center">{menu}</span>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/*  Workspace sidebar body                                             */
/* ------------------------------------------------------------------ */

export interface WorkspaceSidebarProps {
  journalNavigation?: JournalNavigation | null;
  storageSlots?: {
    links: (node: HTMLDivElement | null) => void;
  };
  view: AppView;
  userName: string;
  userEmail: string;
  userImage: string;
  expanded: boolean;
  summary?: SidebarSummaryState;
  onAddMock: () => void;
  onGoTo: (next: "settings") => void;
  onShowHelp?: () => void;
  onNavigate?: () => void;
  /** Desktop only: fold or expand the sidebar rail. */
  onToggleSidebar?: () => void;
  /** Which surface hosts the body: the floating desktop panel or the mobile Sheet. */
  variant?: "desktop" | "mobile";
}

function BrandMark() {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary text-primary-foreground shadow-2xs">
      <PlainIcon name="book" size={16} tone="current" />
    </span>
  );
}

/** The sidebar body — shared by the desktop panel and the mobile Sheet. */
export function WorkspaceSidebarBody(props: WorkspaceSidebarProps) {
  const {
    view,
    userName,
    userEmail,
    userImage,
    expanded,
    summary = EMPTY_SUMMARY_STATE,
    onAddMock,
    onGoTo,
    onShowHelp,
    onNavigate = () => undefined,
    variant = "desktop",
  } = props;

  usePathname();

  const inJournal = view === "journal";
  const [disclosure, setDisclosure] = useState({ inJournal, open: inJournal });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const notifications = useQuery(notificationQueryOptions);
  if (disclosure.inJournal !== inJournal) setDisclosure({ inJournal, open: inJournal });
  const journalOpen = props.journalNavigation !== undefined && expanded && disclosure.open;
  const activeRow =
    inJournal && journalOpen
      ? "journal-" + (props.journalNavigation?.selection.view ?? "overview")
      : view;
  const closeNotifications = () => {
    setNotificationsOpen(false);
    requestAnimationFrame(() => profileButtonRef.current?.focus());
  };

  if (variant === "mobile" && notificationsOpen) {
    return <WorkspaceNotificationCenter variant="mobile" onClose={closeNotifications} />;
  }

  return (
    <>
      <div
        data-sidebar-body={variant}
        className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--radius-2xl)] border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[var(--elev-pop)] select-none"
      >
        <div
          className={cn(
            "flex h-12 shrink-0 items-center",
            expanded ? "justify-between gap-related px-related" : "justify-center px-0",
            expanded && variant === "mobile" && "pr-12",
          )}
        >
          {expanded ? (
            <>
              <Link
                href="/dashboard"
                aria-label="SSC Insight dashboard"
                onClick={onNavigate}
                className="focus-ring group/logo flex min-w-0 flex-1 items-center gap-related rounded-[var(--radius-control)]"
              >
                <BrandMark />
                <span className="min-w-0 truncate font-serif text-base font-semibold leading-none tracking-[-0.035em] text-foreground">
                  ssc<span className="text-primary">insight.</span>
                </span>
              </Link>
              {variant === "desktop" && props.onToggleSidebar && (
                <Tooltip content="Collapse sidebar">
                  <button
                    type="button"
                    onClick={props.onToggleSidebar}
                    aria-label="Collapse sidebar"
                    className="focus-ring grid size-8 shrink-0 place-items-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground motion-reduce:transition-none"
                  >
                    <PlainIcon name="panelLeft" size={16} tone="current" />
                  </button>
                </Tooltip>
              )}
            </>
          ) : props.onToggleSidebar ? (
            <Tooltip content="Expand sidebar">
              <button
                type="button"
                onClick={props.onToggleSidebar}
                aria-label="Expand sidebar"
                className="focus-ring grid size-9 place-items-center rounded-[var(--radius-control)] transition-colors hover:bg-accent motion-reduce:transition-none"
              >
                <BrandMark />
              </button>
            </Tooltip>
          ) : (
            <Link href="/dashboard" aria-label="SSC Insight dashboard" onClick={onNavigate}>
              <BrandMark />
            </Link>
          )}
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <nav aria-label="Workspace" className="pb-related pt-related">
            <LiquidNav
              active={activeRow}
              color="color-mix(in oklch, var(--primary) 12%, var(--sidebar))"
              className={expanded ? "px-related" : "px-related"}
              contentClassName={expanded ? "space-y-grouped" : "space-y-related"}
            >
              <ul className="space-y-attached">
                {PRIMARY_ITEMS.map((item) => (
                  <li key={item.view}>
                    <NavItem
                      item={{ ...item, href: resolveHref(item.href) }}
                      active={view === item.view}
                      expanded={expanded}
                      variant={variant}
                      summary={summary}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
                <li>
                  <AddMockRow
                    active={view === "add"}
                    expanded={expanded}
                    variant={variant}
                    onAddMock={onAddMock}
                  />
                </li>
              </ul>

              <div className="mx-related h-px bg-sidebar-border/70" aria-hidden="true" />

              {NAV_GROUPS.map((group, groupIdx) => (
                <div key={group.label}>
                  {expanded ? (
                    <p className="mb-related px-related text-xs font-medium text-muted-foreground">
                      {group.label}
                    </p>
                  ) : (
                    groupIdx > 0 && (
                      <div
                        className="mx-auto mb-related h-px w-5 bg-sidebar-border/80"
                        aria-hidden="true"
                      />
                    )
                  )}

                  <ul className="space-y-attached">
                    {group.items.map((item) => (
                      <li key={item.view}>
                        {item.view === "journal" && props.journalNavigation !== undefined ? (
                          <JournalNavigationRow
                            navigation={props.journalNavigation}
                            active={inJournal}
                            expanded={expanded}
                            open={journalOpen}
                            toggle={() => setDisclosure({ inJournal, open: !disclosure.open })}
                            mobile={variant === "mobile"}
                            onNavigate={onNavigate}
                          />
                        ) : (
                          <NavItem
                            item={{ ...item, href: resolveHref(item.href) }}
                            active={view === item.view}
                            expanded={expanded}
                            variant={variant}
                            summary={summary}
                            onNavigate={onNavigate}
                          />
                        )}
                        {view === "storage" && item.view === "storage" && expanded && (
                          <div ref={props.storageSlots?.links} />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </LiquidNav>
          </nav>
          <ScrollBar />
        </ScrollArea>

        <footer
          className={cn(
            "shrink-0 border-t border-sidebar-border/70 bg-sidebar/70",
            expanded ? "p-attached" : "p-related",
          )}
        >
          <SidebarUserMenu
            name={userName}
            email={userEmail}
            imageUrl={userImage}
            expanded={expanded}
            variant={variant}
            summary={summary}
            unreadActivityCount={notifications.data?.unreadActivityCount ?? 0}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onGoTo={onGoTo}
            onShowHelp={onShowHelp}
            triggerRef={profileButtonRef}
          />
        </footer>
      </div>

      {variant === "desktop" && notificationsOpen && (
        <div
          className={cn(
            "fixed top-[var(--sidebar-inset)] z-[var(--z-overlay)] max-sm:hidden",
            expanded
              ? "left-[calc(var(--sidebar-width-expanded)+var(--sidebar-inset)+var(--sidebar-gap))]"
              : "left-[calc(var(--sidebar-width-collapsed)+var(--sidebar-inset)+var(--sidebar-gap))]",
          )}
        >
          <WorkspaceNotificationCenter variant="desktop" onClose={closeNotifications} />
        </div>
      )}
    </>
  );
}
