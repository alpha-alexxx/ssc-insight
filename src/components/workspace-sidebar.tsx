"use client";

import Link from "next/link";
import { ROUTE_FORWARD } from "@/components/page-transition";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import { useExamScope } from "@/components/exam-context";
import { Icon, PlainIcon } from "@/components/icon";
import { useIconDrive } from "./icon-drive";
import { LiquidNav } from "@/components/liquid-nav";
import { Tooltip } from "@/components/tooltip";
import { ProgressRing } from "@/components/progress-ring";
import { Skeleton } from "@/components/skeleton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useInteractionReducedMotion } from "./ui-interaction-motion";
import { authClient } from "@/lib/auth/client";
import { istTodayIso } from "@/lib/plan/view-model";
import { analyticsKeys } from "@/lib/queries/analytics";
import { attemptKeys } from "@/lib/queries/attempts";
import {
  examsKeys,
  putScopeRequest,
  switcherEntries,
  type SwitcherEntry,
} from "@/lib/queries/exams";
import { VIEW_HREF, type AppView } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { SidebarSummary } from "@/lib/workspace/sidebar-summary-types";
import { JournalNavigationRow } from "./journal-navigation";
import type { JournalNavigation } from "./workspace-presentation";

/**
 * Workspace sidebar — the panel itself.
 *
 * Desktop: a floating <aside> that folds between expanded (17rem) and the icon rail
 * (4rem); the state persists in the `sidebar_state` cookie so the server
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
        className={cn(
          "focus-ring group relative flex items-center rounded-[var(--radius-control)] transition-[color,background-color] duration-200 motion-reduce:transition-none",
          isSubtleRow
            ? "h-8 w-full justify-start pl-9 pr-grouped text-xs"
            : variant === "mobile"
              ? "h-11 w-full justify-start gap-related px-grouped text-sm"
              : expanded
                ? "h-9 w-full justify-start gap-related px-grouped text-sm"
                : "mx-auto size-10 justify-center px-0",
          active
            ? "font-semibold text-foreground"
            : isSubtleRow
              ? "font-normal text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              : "font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground",
        )}
      >
        {(!expanded || !item.subtle) && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
              active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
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
        className={cn(
          "focus-ring group relative flex items-center rounded-[var(--radius-control)] font-semibold transition-[color,background-color] duration-200 motion-reduce:transition-none",
          variant === "mobile"
            ? "h-11 w-full justify-start gap-related px-grouped text-sm"
            : expanded
              ? "h-9 w-full justify-start gap-related px-grouped text-sm"
              : "mx-auto size-10 justify-center px-0",
          active ? "text-foreground" : "bg-primary/8 text-primary hover:bg-primary/12",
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
/*  Footer identity + account dropdown                                 */
/* ------------------------------------------------------------------ */

/**
 * The active exam as its own quiet footer line — scope, not identity. It
 * reads the same exam-scope context the account menu switches, so the label
 * follows the tier switch immediately; switching itself stays in the account
 * menu. Folded, the rail shows just the glyph with the name in a tooltip.
 */
function StudyScopeBlock({ expanded }: { expanded: boolean }) {
  const scope = useExamScope();
  const label = scope.exams
    ? scope.examLabel(scope.activeExamId, scope.activeTierId)
    : "No exam selected";

  if (!expanded) {
    return (
      <Tooltip content={`Study scope · ${label}`} side="right">
        <span
          aria-label={`Study scope: ${label}`}
          className="mx-auto grid size-10 place-items-center rounded-[var(--radius-control)] text-muted-foreground"
        >
          <PlainIcon name="target" size={16} tone="primary" />
        </span>
      </Tooltip>
    );
  }

  return (
    <div
      aria-label={`Study scope: ${label}`}
      data-sidebar-study-scope=""
      className="rounded-[var(--radius-panel)] border border-sidebar-border/70 bg-background/55 px-grouped py-grouped"
    >
      <p className="text-xs font-medium text-muted-foreground">Study scope</p>
      <div className="mt-related flex min-w-0 items-center gap-related">
        <PlainIcon name="target" size={16} tone="primary" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{label}</span>
        <span className="inline-flex shrink-0 items-center gap-attached rounded-full bg-success/10 px-related py-attached text-xs font-medium text-success">
          <span aria-hidden="true" className="size-1 rounded-full bg-success" />
          Active
        </span>
      </div>
    </div>
  );
}

function StudyPlanCard({
  expanded,
  view,
  summary,
  meter,
}: {
  expanded: boolean;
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
          className="rounded-[var(--radius-panel)] border border-sidebar-border/70 bg-background/70 px-grouped py-grouped"
        >
          <div className="flex items-center justify-between gap-related">
            <Skeleton width={72} height={12} />
            <Skeleton width={28} height={12} />
          </div>
          <Skeleton className="mt-grouped" height={4} />
          <Skeleton className="mt-related" width={104} height={10} />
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
        <span className="mx-auto grid size-10 place-items-center">
          <ProgressRing
            progress={completionPct / 100}
            size={28}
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
      className="rounded-[var(--radius-panel)] border border-sidebar-border/70 bg-background/80 px-grouped py-grouped"
    >
      <div className="flex items-baseline justify-between gap-related">
        <span className="text-xs font-medium text-muted-foreground">Study plan</span>
        <span className="text-sm font-semibold tabular-nums text-foreground">{completionPct}%</span>
      </div>
      <div className="mt-related h-1 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${completionPct}%` }}
        />
      </div>
      <p className="mt-related text-xs tabular-nums text-muted-foreground">
        {completedAssignments} of {totalAssignments} assignments
      </p>
    </div>
  );
}

export function SidebarUserMenu({
  name,
  email,
  imageUrl,
  expanded,
  onGoTo,
}: {
  name: string;
  email: string;
  imageUrl: string;
  expanded: boolean;
  onGoTo: (next: "settings") => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const reduced = useInteractionReducedMotion();
  const scope = useExamScope();
  const queryClient = useQueryClient();

  const signOut = () => {
    setSigningOut(true);
    void authClient.signOut({ callbackURL: "/" });
  };

  const displayName = name || "My workspace";
  const displayEmail = email || "Private account";

  const entries = scope.exams ? switcherEntries(scope.exams) : [];
  const activeKey = scope.exams ? `${scope.exams.activeExamId}:${scope.exams.activeTierId}` : "";
  const activeEntry = entries.find((entry) => entry.key === activeKey);

  const switchScope = async (entry: SwitcherEntry) => {
    if (!scope.exams || switching || entry.key === activeKey) return;
    setSwitching(true);
    try {
      const fresh = await putScopeRequest({
        activeExamId: entry.examId,
        activeTierId: entry.tierId,
        enabledTiers: scope.exams.enabledTiers,
      });
      queryClient.setQueryData(examsKeys.current(), fresh);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: attemptKeys.all }),
        queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
      ]);
    } catch {
      // Keep the current cached scope intact if the network write fails.
    } finally {
      setSwitching(false);
    }
  };

  const triggerButton = (
    <button
      type="button"
      aria-label="Account and exam scope menu"
      className={cn(
        "focus-ring group flex items-center rounded-[var(--radius-panel)] border border-sidebar-border/70 bg-background/65 text-left transition-[background-color,border-color] duration-200 hover:border-sidebar-border hover:bg-accent/70 motion-reduce:transition-none",
        expanded
          ? "w-full justify-start gap-related px-grouped py-related"
          : "mx-auto size-11 justify-center p-0",
      )}
    >
      <Avatar
        name={displayName}
        src={imageUrl || undefined}
        size="sm"
        status={switching ? "away" : "online"}
      />

      {expanded && (
        <>
          <span className="grid min-w-0 flex-1">
            <span className="truncate text-sm font-semibold leading-tight text-foreground">
              {displayName}
            </span>
            <span className="mt-attached truncate text-xs leading-tight text-muted-foreground">
              {displayEmail}
            </span>
          </span>
          <span className="shrink-0 text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100">
            <Icon name="chevronsUpDown" size={14} animated={false} active={!reduced && menuOpen} />
          </span>
        </>
      )}
    </button>
  );

  const items: MenuEntry[] = [
    {
      type: "label",
      label: `${displayName} · ${displayEmail}`,
    },
    ...(scope.exams
      ? ([
          { type: "separator" },
          { type: "label", label: "Exam scope" },
          ...(entries.length === 0
            ? [
                {
                  type: "item" as const,
                  id: "no-exams",
                  label: "No exams enabled yet",
                  disabled: true,
                },
              ]
            : entries.map((entry) => ({
                type: "checkbox" as const,
                id: entry.key,
                label: entry.label,
                checked: entry.key === activeKey,
                onCheckedChange: () => void switchScope(entry),
              }))),
          {
            type: "item" as const,
            id: "manage-exams",
            label: "Manage exams & tiers",
            icon: <PlainIcon name="settings" size={14} />,
            onSelect: () => {
              setMenuOpen(false);
              onGoTo("settings");
            },
          },
        ] satisfies MenuEntry[])
      : []),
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
        align={expanded ? "start" : "center"}
        label="Account"
        minWidth={expanded ? 224 : 228}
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
            <div className="overflow-hidden rounded-xl border border-sidebar-border/80 bg-accent/40 shadow-2xs">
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

                <span className="shrink-0 rounded-md bg-primary/15 px-related py-attached text-xs font-semibold tracking-tight text-primary">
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

  if (expanded) return menu;

  return (
    <Tooltip
      content={activeEntry ? `${displayName} · ${activeEntry.label}` : `${displayName} · Account`}
      side="right"
    >
      <span className="flex w-full justify-center">{menu}</span>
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
  if (disclosure.inJournal !== inJournal) setDisclosure({ inJournal, open: inJournal });
  const journalOpen = props.journalNavigation !== undefined && expanded && disclosure.open;
  const activeRow =
    inJournal && journalOpen
      ? "journal-" + (props.journalNavigation?.selection.view ?? "overview")
      : view;
  const utilities = [
    ...(onShowHelp
      ? [{ key: "shortcuts", label: "Shortcuts", icon: "help" as const, onSelect: onShowHelp }]
      : []),
    {
      key: "settings",
      label: "Settings",
      icon: "settings" as const,
      onSelect: () => onGoTo("settings"),
    },
  ];

  return (
    <div
      data-sidebar-body={variant}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--radius-2xl)] border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[var(--elev-pop)] select-none"
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center",
          expanded ? "justify-between gap-related px-grouped" : "justify-center px-0",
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
              className="focus-ring grid size-10 place-items-center rounded-[var(--radius-panel)] transition-transform hover:scale-[1.03] motion-reduce:transform-none"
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
        <nav aria-label="Workspace" className="pb-region pt-grouped">
          <LiquidNav
            active={activeRow}
            color="var(--accent)"
            className={expanded ? "px-grouped" : "px-related"}
            contentClassName={expanded ? "space-y-region" : "space-y-related"}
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

            <div className="mx-grouped h-px bg-sidebar-border/70" aria-hidden="true" />

            {NAV_GROUPS.map((group, groupIdx) => (
              <div key={group.label}>
                {expanded ? (
                  <p className="mb-related px-grouped text-xs font-medium text-muted-foreground">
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
          "flex shrink-0 flex-col border-t border-sidebar-border/70 bg-sidebar/70",
          expanded ? "gap-grouped p-grouped" : "items-center gap-related px-related py-grouped",
        )}
      >
        <StudyScopeBlock expanded={expanded} />
        <StudyPlanCard
          expanded={expanded}
          view={view}
          summary={summary}
          meter={props.storageSlots?.meter}
        />

        <div
          className={cn(expanded ? "grid gap-attached" : "flex flex-col items-center gap-attached")}
        >
          {utilities.map((utility) => {
            const active = utility.key === "settings" && view === "settings";
            if (expanded) {
              return (
                <button
                  key={utility.key}
                  type="button"
                  onClick={utility.onSelect}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring group flex items-center gap-related rounded-[var(--radius-control)] px-grouped text-left text-sm font-medium transition-colors motion-reduce:transition-none",
                    variant === "mobile" ? "h-11" : "h-9",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <PlainIcon name={utility.icon} size={16} tone="current" className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{utility.label}</span>
                </button>
              );
            }
            return (
              <Tooltip key={utility.key} content={utility.label} side="right">
                <button
                  type="button"
                  onClick={utility.onSelect}
                  aria-label={utility.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring grid size-10 place-items-center rounded-[var(--radius-control)] transition-colors motion-reduce:transition-none",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <PlainIcon name={utility.icon} size={16} tone="current" />
                </button>
              </Tooltip>
            );
          })}
        </div>

        <SidebarUserMenu
          name={userName}
          email={userEmail}
          imageUrl={userImage}
          expanded={expanded}
          onGoTo={onGoTo}
        />
      </footer>
    </div>
  );
}
