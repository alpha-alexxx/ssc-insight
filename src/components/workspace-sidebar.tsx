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
import { ProgressRing } from "@/components/progress-ring";
import { Skeleton } from "@/components/skeleton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { authClient } from "@/lib/auth/client";
import { istTodayIso } from "@/lib/plan/view-model";
import { notificationQueryOptions } from "@/lib/queries/notifications";
import { VIEW_HREF, type AppView } from "@/lib/routes";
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

function StudyPlanCard({
  expanded,
  mobile,
  view,
  summary,
  meter,
}: {
  expanded: boolean;
  mobile: boolean;
  view: AppView;
  summary: SidebarSummaryState;
  meter?: (node: HTMLDivElement | null) => void;
}) {
  if (view === "storage") {
    return (
      <div
        ref={meter}
        data-sidebar-usage-slot="storage"
        className={expanded ? "w-full" : "mx-auto w-10"}
      />
    );
  }

  if (summary.status === "unavailable" || !summary.data) {
    if (summary.status === "loading") {
      if (!expanded) return <Skeleton shape="circle" width={28} className="mx-auto" />;
      return (
        <div
          aria-busy="true"
          aria-label="Loading study-plan progress"
          data-sidebar-usage-loading=""
          className={cn("px-related", mobile ? "py-3" : "py-2")}
        >
          <div className="flex h-5 items-center justify-between gap-related">
            <Skeleton width={72} height={12} />
            <Skeleton width={28} height={12} />
          </div>
          <Skeleton className="mt-grouped" height={4} />
        </div>
      );
    }
    return null;
  }

  const { completedAssignments, totalAssignments, completionPct } = summary.data.plan;
  const label = `Study plan ${completionPct}% complete, ${completedAssignments} of ${totalAssignments} assignments`;

  if (!expanded) {
    return (
      <Tooltip content={`Study plan · ${completionPct}% complete`} side="right">
        <span className="mx-auto grid size-8 place-items-center">
          <ProgressRing
            progress={completionPct / 100}
            size={26}
            color="var(--primary)"
            label={label}
          />
        </span>
      </Tooltip>
    );
  }

  return (
    <div
      aria-label={label}
      data-sidebar-usage-card="plan"
      title={`${completedAssignments} of ${totalAssignments} assignments`}
      className={cn("px-related", mobile ? "py-3" : "py-2")}
    >
      <div className="flex h-5 items-center justify-between gap-related">
        <span className="truncate text-xs font-medium text-muted-foreground">Study plan</span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
          {completionPct}%
        </span>
      </div>
      <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-sidebar-border" aria-hidden="true">
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${completionPct}%` }}
        />
      </div>
    </div>
  );
}

export function SidebarUserMenu({
  name,
  email,
  imageUrl,
  expanded,
  variant,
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

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={
        unreadActivityCount
          ? `Open account menu, ${unreadActivityCount} unread workspace ${unreadActivityCount === 1 ? "update" : "updates"}`
          : "Open account menu"
      }
      className={cn(
        "focus-ring relative grid shrink-0 place-items-center rounded-[var(--radius-control)] transition-colors hover:bg-accent motion-reduce:transition-none",
        variant === "mobile" ? "size-11" : "size-8",
        menuOpen && "bg-accent",
      )}
    >
      <Avatar
        name={displayName}
        src={imageUrl || undefined}
        size="sm"
        status={signingOut ? "away" : "online"}
      />
      {unreadActivityCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute right-0 top-0 size-2.5 rounded-full border-2 border-sidebar bg-primary"
        />
      )}
    </button>
  );

  const items: MenuEntry[] = [
    { type: "label", label: `${displayName} · ${displayEmail}` },
    { type: "separator" },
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
        items={items}
        side="top"
        align={expanded ? "end" : "center"}
        label="Account"
        minWidth={232}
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

  return (
    <Tooltip content="Account and notifications" side="right">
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
    meter: (node: HTMLDivElement | null) => void;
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
            "flex shrink-0 border-t border-sidebar-border/70 bg-sidebar/70",
            expanded
              ? "items-center gap-related px-related py-2"
              : "flex-col items-center gap-1 p-1",
          )}
        >
          <div className={cn("min-w-0", expanded ? "flex-1" : "flex justify-center")}>
            <StudyPlanCard
              expanded={expanded}
              mobile={variant === "mobile"}
              view={view}
              summary={summary}
              meter={props.storageSlots?.meter}
            />
          </div>

          <SidebarUserMenu
            name={userName}
            email={userEmail}
            imageUrl={userImage}
            expanded={expanded}
            variant={variant}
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
