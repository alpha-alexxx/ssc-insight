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
import { DropdownMenu, type DropdownMenuSummary, type MenuEntry } from "@/components/dropdown-menu";
import { Icon, PlainIcon } from "@/components/icon";
import { useIconDrive } from "./icon-drive";
import { LiquidNav } from "@/components/liquid-nav";
import { Tooltip } from "@/components/tooltip";
import { NumberRoll } from "@/components/number-roll";
import { Skeleton } from "@/components/skeleton";
import { StorageUsageDialog } from "@/components/storage-usage-dialog";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { authClient } from "@/lib/auth/client";
import { istTodayIso } from "@/lib/plan/view-model";
import { notificationQueryOptions } from "@/lib/queries/notifications";
import { VIEW_HREF, type AppView } from "@/lib/routes";
import { formatBytes } from "@/lib/storage/file-view";
import { cn } from "@/lib/utils";
import type { SidebarSummary } from "@/lib/workspace/sidebar-summary-types";
import { JournalNavigationRow } from "./journal-navigation";
import { SIDEBAR_NAVIGATION } from "./sidebar-navigation-layout";
import type { JournalNavigation } from "./workspace-presentation";
import { WorkspaceNotificationCenter } from "./workspace-notification-center";

/**
 * Workspace sidebar — the panel itself.
 *
 * Desktop: a floating <aside> that folds between expanded and the icon rail;
 * the state persists in the `sidebar_state` cookie so the server layout renders
 * the right first paint.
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

const SIDEBAR_ICON_TONE: Record<AppView, string> = {
  journal: "text-chart-1",
  dashboard: "text-primary",
  calendar: "text-chart-2",
  plans: "text-chart-4",
  tasks: "text-success",
  plan: "text-warning",
  history: "text-chart-2",
  compare: "text-chart-5",
  performance: "text-chart-3",
  add: "text-primary",
  ask: "text-chart-3",
  storage: "text-chart-2",
  errorLog: "text-warning",
  status: "text-success",
  trash: "text-destructive",
  settings: "text-muted-foreground",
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
    label: "Planner",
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

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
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

  if (loading) {
    return (
      <span role="status" aria-label="Loading count" className="ml-auto flex shrink-0">
        <Skeleton width={16} height={7} className="rounded-full" />
      </span>
    );
  }
  if (isTodayPlan) {
    return (
      <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary ring-1 ring-primary/20">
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
          "shrink-0 text-[11px] font-medium tabular-nums",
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
  const isMobile = variant === "mobile";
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
          isMobile
            ? SIDEBAR_NAVIGATION.mobileRowHeight
            : expanded
              ? SIDEBAR_NAVIGATION.desktopRowHeight
              : SIDEBAR_NAVIGATION.collapsedControl,
          isMobile && SIDEBAR_NAVIGATION.mobileTouchTarget,
          isSubtleRow
            ? "w-full justify-start gap-1.5 pl-5 pr-2 text-[11px]"
            : isMobile
              ? "w-full justify-start gap-1.5 px-2 text-[11px]"
              : expanded
                ? "w-full justify-start gap-1.5 px-2 text-[11px]"
                : "justify-center px-0",
          active
            ? "font-semibold text-primary"
            : isSubtleRow
              ? "font-normal text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground"
              : "font-medium text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground",
        )}
      >
        {
          <span
            className={cn(
              "shrink-0 transition-transform duration-150 group-hover:scale-105",
              SIDEBAR_NAVIGATION.iconSlot,
              SIDEBAR_ICON_TONE[item.view],
            )}
          >
            <PlainIcon name={VIEW_META[item.view].icon} size={14} tone="current" />
          </span>
        }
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
    <span className={SIDEBAR_NAVIGATION.railSlot}>
      <Tooltip content={itemTooltip(item, summary)} side="right">
        {link}
      </Tooltip>
    </span>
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
  const isMobile = variant === "mobile";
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
          "focus-ring group relative flex items-center rounded-[var(--radius-control)] border font-semibold transition-[color,background-color,border-color] duration-200 motion-reduce:transition-none",
          isMobile
            ? SIDEBAR_NAVIGATION.mobileRowHeight
            : expanded
              ? SIDEBAR_NAVIGATION.desktopRowHeight
              : SIDEBAR_NAVIGATION.collapsedControl,
          isMobile && SIDEBAR_NAVIGATION.mobileTouchTarget,
          isMobile
            ? "w-full justify-start gap-1.5 px-2 text-[11px]"
            : expanded
              ? "w-full justify-start gap-1.5 px-2 text-[11px]"
              : "justify-center px-0",
          active
            ? "border-primary/45 bg-transparent text-primary"
            : "border-primary/30 bg-transparent text-primary hover:border-primary/55 hover:bg-primary/[0.06]",
        )}
      >
        <span
          className={cn(
            "shrink-0 transition-transform duration-150 group-hover:scale-105",
            SIDEBAR_NAVIGATION.iconSlot,
          )}
        >
          <Icon name="plus" size={14} tone="primary" />
        </span>
        {expanded && <span className="min-w-0 flex-1 truncate text-left">Log a mock</span>}
      </button>
    </Scope>
  );

  if (expanded) return button;
  return (
    <span className={SIDEBAR_NAVIGATION.railSlot}>
      <Tooltip content="Log a mock" side="right">
        {button}
      </Tooltip>
    </span>
  );
}

function PrimaryDestination({
  item,
  active,
  expanded,
  variant,
  onNavigate,
}: {
  item: (typeof PRIMARY_ITEMS)[number];
  active: boolean;
  expanded: boolean;
  variant: "desktop" | "mobile";
  onNavigate: () => void;
}) {
  const { triggers, Scope } = useIconDrive();
  const coach = item.view === "ask";
  const isMobile = variant === "mobile";
  const link = (
    <Scope>
      <Link
        {...triggers}
        href={resolveHref(item.href)}
        aria-current={active ? "page" : undefined}
        data-sidebar-primary-destination={item.view}
        onClick={() => {
          triggers.onClick?.();
          onNavigate();
        }}
        className={cn(
          "focus-ring relative isolate flex shrink-0 items-center justify-center rounded-[var(--radius-control)] border font-semibold transition-[color,background-color,border-color,transform] duration-200 motion-reduce:transition-none",
          isMobile
            ? SIDEBAR_NAVIGATION.mobileRowHeight
            : expanded
              ? SIDEBAR_NAVIGATION.desktopRowHeight
              : SIDEBAR_NAVIGATION.collapsedControl,
          isMobile && SIDEBAR_NAVIGATION.mobileTouchTarget,
          expanded ? "min-w-0 flex-1 gap-1.5 px-2 text-[11px]" : "p-0",
          coach
            ? active
              ? "border-transparent bg-primary/[0.05] text-primary"
              : "border-transparent bg-transparent text-primary hover:bg-primary/[0.06]"
            : active
              ? "border-primary/15 bg-primary/10 text-primary"
              : "border-transparent text-muted-foreground hover:border-primary/10 hover:bg-primary/[0.06] hover:text-foreground",
        )}
      >
        {coach && active ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          >
            <span
              className="absolute -inset-[55%] [animation:spin_3.2s_linear_infinite] motion-reduce:animate-none"
              style={{
                background:
                  "conic-gradient(from 0deg, transparent 0deg 205deg, color-mix(in oklch, var(--primary) 28%, transparent) 236deg, var(--primary) 282deg, color-mix(in oklch, var(--primary) 54%, transparent) 312deg, transparent 350deg 360deg)",
              }}
            />
            <span
              className="absolute inset-px rounded-[calc(var(--radius-control)-1px)]"
              style={{
                background:
                  "linear-gradient(135deg, color-mix(in oklch, var(--primary) 15%, var(--sidebar)), color-mix(in oklch, var(--primary) 5%, var(--sidebar)))",
              }}
            />
          </span>
        ) : null}

        <span className="relative z-10 inline-flex items-center gap-attached">
          <span className={cn(SIDEBAR_NAVIGATION.iconSlot, SIDEBAR_ICON_TONE[item.view])}>
            <PlainIcon name={VIEW_META[item.view].icon} size={14} tone="current" />
          </span>
          {expanded ? <span className="truncate">{item.label}</span> : null}
        </span>
      </Link>
    </Scope>
  );

  if (expanded) return link;

  return (
    <span className={SIDEBAR_NAVIGATION.railSlot}>
      <Tooltip content={item.label} side="right">
        {link}
      </Tooltip>
    </span>
  );
}

function PrimaryDestinationRow({
  view,
  expanded,
  variant,
  onNavigate,
}: {
  view: AppView;
  expanded: boolean;
  variant: "desktop" | "mobile";
  onNavigate: () => void;
}) {
  return (
    <div
      data-sidebar-primary-row=""
      className={cn(
        "grid gap-related",
        expanded ? "grid-cols-2" : cn(SIDEBAR_NAVIGATION.railSlot, "grid-cols-1"),
      )}
    >
      {PRIMARY_ITEMS.map((item) => (
        <PrimaryDestination
          key={item.view}
          item={item}
          active={view === item.view}
          expanded={expanded}
          variant={variant}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Footer summary + account dropdown                                  */
/* ------------------------------------------------------------------ */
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
  const [storageOpen, setStorageOpen] = useState(false);

  const signOut = () => {
    setSigningOut(true);
    void authClient.signOut({ callbackURL: "/" });
  };

  const displayName = name || "My workspace";
  const displayEmail = email || "Private account";
  const data = summary.status === "ready" ? summary.data : null;
  const storage = data?.storage ?? null;
  const storagePct =
    storage && storage.completionPct !== null ? clampPct(storage.completionPct) : null;
  const storageNearlyFull = storagePct !== null && storagePct >= 90;
  const planPct = data ? clampPct(data.plan.completionPct) : 0;
  const hasOverdue = (data?.overdueTasks ?? 0) > 0;

  const planLabel = data ? `study plan ${data.plan.completionPct}% complete` : null;
  const storageLabel = data
    ? storage && storage.completionPct !== null
      ? `storage ${storage.completionPct}% used`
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
        "focus-ring relative rounded-[var(--radius-control)] transition-[color,background-color] hover:bg-primary/[0.06] motion-reduce:transition-none",
        expanded
          ? "grid min-h-10 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-2 py-1.5 text-left"
          : "mx-auto grid size-7 place-items-center p-0",
        variant === "mobile" && "min-h-11",
        menuOpen && "bg-primary/[0.09] ring-1 ring-primary/15",
      )}
    >
      {expanded && (
        <span className="min-w-0">
          {data ? (
            <>
              <span className="flex items-baseline gap-1 font-serif text-xs font-semibold leading-none tracking-[-0.02em] text-foreground">
                <NumberRoll
                  value={data.plan.completionPct}
                  suffix="%"
                  data-summary-plan=""
                  className="text-primary"
                />
                <span>planned</span>
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-tight text-muted-foreground">
                <span>
                  Storage{" "}
                  {storage && storage.completionPct !== null ? (
                    <NumberRoll value={storage.completionPct} suffix="%" data-summary-storage="" />
                  ) : (
                    "—"
                  )}
                </span>
                <span>
                  <NumberRoll value={data.openTasks} data-summary-todos="" />{" "}
                  {data.openTasks === 1 ? "todo" : "todos"}
                </span>
              </span>
            </>
          ) : summary.status === "loading" ? (
            <span aria-hidden="true" className="flex flex-col gap-1">
              <Skeleton width={76} height={10} />
              <Skeleton width={120} height={8} />
            </span>
          ) : (
            <>
              <span className="block text-xs font-semibold leading-none text-foreground">
                Summary unavailable
              </span>
              <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground">
                Plan · Todos · Storage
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
            className="absolute -right-0.5 -top-0.5 size-2 rounded-full border-2 border-sidebar bg-primary"
          />
        )}
      </span>
      {expanded && (
        <PlainIcon
          name="chevronDown"
          size={12}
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
    ...(data
      ? [
          {
            id: "storage",
            label: "Storage",
            icon: (
              <span className="text-chart-2">
                <PlainIcon name="storage" size={13} />
              </span>
            ),
            ariaLabel:
              storage && storagePct !== null
                ? `Open storage details. ${storagePct}% used. ${formatBytes(storage.usedBytes)} of ${formatBytes(storage.quotaBytes)}.`
                : "Storage details unavailable",
            disabled: !storage || storagePct === null,
            trailing:
              storage && storagePct !== null ? (
                <NumberRoll
                  value={storagePct}
                  suffix="%"
                  className={cn(
                    "text-[11px] font-semibold tabular-nums",
                    storageNearlyFull ? "text-warning" : "text-primary",
                  )}
                />
              ) : (
                <span className="text-[11px] font-normal text-muted-foreground">Unavailable</span>
              ),
            description:
              storage && storagePct !== null ? (
                <span className="text-[10px] tabular-nums">
                  {formatBytes(storage.usedBytes)} of {formatBytes(storage.quotaBytes)} used
                  {storageNearlyFull ? (
                    <span className="ml-1 font-medium text-warning">· Nearly full</span>
                  ) : null}
                </span>
              ) : (
                <span className="text-[10px]">Cloud storage is unavailable.</span>
              ),
            progress:
              storage && storagePct !== null
                ? {
                    value: storagePct,
                    label: "Cloud storage used",
                    tone: storageNearlyFull ? "warning" : "primary",
                  }
                : undefined,
            onSelect: () => {
              setMenuOpen(false);
              setStorageOpen(true);
            },
          } satisfies MenuEntry,
        ]
      : []),
    {
      id: "notifications",
      label: unreadActivityCount ? `Notifications (${unreadActivityCount})` : "Notifications",
      icon: (
        <span className="text-warning">
          <PlainIcon name="bell" size={13} />
        </span>
      ),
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
            icon: (
              <span className="text-chart-3">
                <PlainIcon name="help" size={13} />
              </span>
            ),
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
      icon: (
        <span className="text-chart-4">
          <PlainIcon name="settings" size={13} />
        </span>
      ),
      onSelect: () => {
        setMenuOpen(false);
        onGoTo("settings");
      },
    },
    { type: "separator" },
    {
      id: "signout",
      label: "Log out",
      icon: <PlainIcon name="logout" size={13} />,
      destructive: true,
      onSelect: () => {
        setMenuOpen(false);
        setConfirmOpen(true);
      },
    },
  ];

  // The dropdown owns the pair of study readings. Storage follows as a
  // full-width menu action so it can open the same usage dialog as /storage.
  const menuSummary: DropdownMenuSummary = {
    identity: {
      name: displayName,
      secondary: displayEmail,
      media: <Avatar name={displayName} src={imageUrl || undefined} size="sm" status="online" />,
    },
    state: summary.status === "ready" ? "ready" : summary.status,
    unavailableLabel: "Study summary unavailable",
    unavailableDescription: "Plan, todo, and storage figures will return once available.",
    metrics: data
      ? [
          {
            id: "plan-and-todos",
            detail: (
              <span className="my-related grid w-full grid-cols-2 gap-attached">
                <span className="flex flex-col justify-between rounded-[var(--radius-control)] border border-primary/15 bg-primary/[0.04] p-attached">
                  <span className="flex items-baseline justify-between gap-attached">
                    <span className="truncate text-xs font-semibold text-foreground">Plan</span>
                    <NumberRoll
                      value={data.plan.completionPct}
                      suffix="%"
                      data-summary-plan=""
                      className="text-sm font-semibold tabular-nums text-primary"
                    />
                  </span>
                  <span
                    role="progressbar"
                    aria-valuenow={planPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Study plan assignments complete"
                    className="mt-attached block h-1 w-full overflow-hidden rounded-full bg-primary/15"
                  >
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${planPct}%` }}
                    />
                  </span>
                  <span className="mt-attached block truncate text-xs leading-4 tabular-nums text-muted-foreground">
                    {data.plan.completedAssignments} of {data.plan.totalAssignments} done
                  </span>
                </span>

                <span
                  className={cn(
                    "flex flex-col justify-between rounded-[var(--radius-control)] border p-attached",
                    hasOverdue
                      ? "border-warning/35 bg-warning/[0.05]"
                      : "border-primary/15 bg-background/70",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-attached">
                    <span className="truncate text-xs font-semibold text-foreground">Tasks</span>
                    <span className="inline-flex items-baseline gap-attached text-xs font-semibold tabular-nums text-foreground">
                      <NumberRoll value={data.openTasks} data-summary-todos="" />
                      <span className="font-medium text-muted-foreground">open</span>
                    </span>
                  </span>
                  <span
                    className={cn(
                      "mt-attached block truncate text-xs leading-4",
                      hasOverdue ? "font-medium text-warning" : "text-muted-foreground",
                    )}
                  >
                    {hasOverdue
                      ? `${data.overdueTasks} overdue`
                      : data.openTasks > 0
                        ? "On track"
                        : "All clear"}
                  </span>
                </span>
              </span>
            ),
          },
        ]
      : [],
  };

  const openToRight = variant === "desktop" && !expanded;

  const menu = (
    <>
      <DropdownMenu
        trigger={triggerButton}
        triggerClassName={expanded ? "w-full" : undefined}
        items={items}
        summary={menuSummary}
        side={openToRight ? "right" : "top"}
        align={openToRight ? "end" : "start"}
        label="Account"
        minWidth={240}
        open={menuOpen}
        onOpenChange={setMenuOpen}
      />
      <StorageUsageDialog open={storageOpen} onOpenChange={setStorageOpen} />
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
            <div className="overflow-hidden rounded-[var(--radius-panel)] border border-primary/15 bg-primary/[0.04]">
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
              <div className="h-px w-full bg-primary/10" aria-hidden="true" />
              <div className="flex items-center gap-related bg-background/60 px-grouped py-related text-xs text-muted-foreground">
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
        storage && storage.completionPct !== null
          ? `Storage ${storage.completionPct}% used`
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
    <span className="grid size-6 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary text-primary-foreground shadow-2xs">
      <PlainIcon name="book" size={13} tone="current" />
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
        className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--radius-2xl)] border border-primary/15 bg-sidebar text-sidebar-foreground shadow-[var(--elev-pop)] select-none"
      >
        <div
          className={cn(
            "flex h-10 shrink-0 items-center border-b border-primary/10 bg-primary/[0.03]",
            expanded ? "justify-between gap-2 px-2" : "justify-center px-0",
            expanded && variant === "mobile" && "pr-11",
          )}
        >
          {expanded ? (
            <>
              <Link
                href="/dashboard"
                aria-label="SSC Insight dashboard"
                onClick={onNavigate}
                className="focus-ring group/logo flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-control)]"
              >
                <BrandMark />
                <span className="min-w-0 truncate font-serif text-sm font-semibold leading-none tracking-[-0.03em] text-foreground">
                  ssc<span className="text-primary">insight.</span>
                </span>
              </Link>
              {variant === "desktop" && props.onToggleSidebar && (
                <Tooltip content="Collapse sidebar">
                  <button
                    type="button"
                    onClick={props.onToggleSidebar}
                    aria-label="Collapse sidebar"
                    className="focus-ring grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-primary/[0.08] hover:text-primary motion-reduce:transition-none"
                  >
                    <PlainIcon name="panelLeft" size={14} tone="current" />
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
                className="focus-ring grid size-7 place-items-center rounded-[var(--radius-control)] transition-colors hover:bg-primary/[0.08] motion-reduce:transition-none"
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
          <nav aria-label="Workspace" className="py-1.5">
            <div className={cn("px-1.5", variant === "mobile" ? "pb-grouped" : "pb-related")}>
              <PrimaryDestinationRow
                view={view}
                expanded={expanded}
                variant={variant}
                onNavigate={onNavigate}
              />
            </div>

            <LiquidNav
              active={activeRow}
              color="color-mix(in oklch, var(--primary) 13%, var(--sidebar))"
              className="px-1.5"
              contentClassName={expanded ? "space-y-3" : "space-y-1.5"}
            >
              <ul className="space-y-0.5">
                <li className="pt-0.5">
                  <AddMockRow
                    active={view === "add"}
                    expanded={expanded}
                    variant={variant}
                    onAddMock={onAddMock}
                  />
                </li>
              </ul>

              <div className="mx-1.5 h-px bg-primary/10" aria-hidden="true" />

              {NAV_GROUPS.map((group, groupIdx) => (
                <div key={group.label}>
                  {expanded ? (
                    <p className="mb-1 px-2 text-[11px] font-medium text-muted-foreground/85">
                      {group.label}
                    </p>
                  ) : (
                    groupIdx > 0 && (
                      <div className="mx-auto mb-1.5 h-px w-4 bg-primary/15" aria-hidden="true" />
                    )
                  )}
                  <ul className={cn(variant === "mobile" ? "flex flex-col gap-3" : "space-y-0.5")}>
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

        <footer className="shrink-0 border-t border-primary/10 bg-primary/[0.02] p-1">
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
