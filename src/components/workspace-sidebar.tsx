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
import { JournalNavigationRow } from "./journal-navigation";
import type { JournalNavigation } from "./workspace-presentation";

/**
 * Workspace sidebar — the panel itself.
 *
 * Desktop: an <aside> that folds between expanded (15rem) and the icon rail
 * (3.5rem); the state persists in the `sidebar_state` cookie so the server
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
      { view: "dashboard", label: "Dashboard", href: VIEW_HREF.dashboard },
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

const FOOTER_UTILITIES = ["settings"] as const;

function resolveHref(href: string | (() => string)): string {
  return typeof href === "function" ? href() : href;
}

/* ------------------------------------------------------------------ */
/*  Navigation item                                                    */
/* ------------------------------------------------------------------ */

function NavItem({
  item,
  active,
  expanded,
  variant,
  onNavigate,
}: {
  item: { view: AppView; label: string; href: string; subtle?: boolean };
  active: boolean;
  expanded: boolean;
  variant: "desktop" | "mobile";
  onNavigate: () => void;
}) {
  const isTodayPlan = item.view === "plan";
  /* Demoted child row (expanded only): no icon, indented so its label sits
     exactly under the parent row's label (px-2 + 14px icon + gap-2), one
     step smaller and quieter. The folded rail ignores `subtle` — icon buttons
     have no indent to express. */
  const isSubtleRow = expanded === true && item.subtle === true;

  // The row owns the gesture: hovering or tapping anywhere in it plays the
  // animated icon inside.
  const { triggers, Scope } = useIconDrive();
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
          "group relative flex items-center rounded-lg outline-none transition-[color,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none",
          isSubtleRow
            ? "h-7 w-full justify-start pl-[32px] pr-2 text-xs"
            : variant === "mobile"
              ? "h-11 w-full justify-start gap-2 px-2 text-[13px]"
              : expanded
                ? "h-8 w-full justify-start gap-2 px-2 text-[12px]"
                : "mx-auto size-8 justify-center px-0",
          // Active background is painted and animated by LiquidNav behind the list.
          active
            ? "font-semibold text-primary-foreground"
            : isSubtleRow
              ? "font-normal text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              : "font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground",
        )}
      >
        {(!expanded || !item.subtle) && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
              !active && "text-muted-foreground group-hover:text-foreground",
            )}
          >
            <PlainIcon name={VIEW_META[item.view].icon} size={14} tone="current" />
          </span>
        )}

        {expanded && (
          <>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {isTodayPlan && (
              <span
                className={cn(
                  "shrink-0 rounded px-1 py-px text-xs font-semibold tracking-tight transition-colors duration-200",
                  active
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : " bg-primary/10 text-primary ring-1 ring-primary/20 group-hover:bg-primary/15",
                )}
              >
                Today
              </span>
            )}
          </>
        )}
      </Link>
    </Scope>
  );

  if (expanded) return link;

  return (
    <Tooltip content={item.label} side="right">
      <span className="flex w-full justify-center">{link}</span>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/*  Pinned AI Coach                                                    */
/* ------------------------------------------------------------------ */

/**
 * AI Coach is one destination, pinned above the planner/results/system groups
 * rather than buried in one of them. It keeps the same link grammar and the
 * same liquid-drop measurement as every other row; only its resting surface
 * is tinted, mirroring the Log-a-mock CTA so it reads as an entry point and
 * never collides with the active drop.
 */
function CoachRow({
  active,
  expanded,
  variant,
  onNavigate,
}: {
  active: boolean;
  expanded: boolean;
  variant: "desktop" | "mobile";
  onNavigate: () => void;
}) {
  // Same grammar as every other row: the row owns the gesture.
  const { triggers, Scope } = useIconDrive();
  const onLinkClick = () => {
    triggers.onClick?.();
    onNavigate();
  };

  const link = (
    <Scope>
      <Link
        {...triggers}
        href={AI_COACH_ITEM.href}
        aria-current={active ? "page" : undefined}
        onClick={onLinkClick}
        data-liquid-nav={AI_COACH_ITEM.view}
        className={cn(
          "group relative flex items-center rounded-lg border outline-none transition-[color,background-color,border-color] duration-200 focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none",
          variant === "mobile"
            ? "h-11 w-full justify-start gap-2 px-2 text-[13px]"
            : expanded
              ? "h-8 w-full justify-start gap-2 px-2 text-[12px]"
              : "mx-auto size-8 justify-center px-0",
          active
            ? "border-transparent bg-transparent font-semibold text-primary-foreground"
            : "border-primary/25 bg-primary/6 font-semibold text-primary hover:border-primary/40 hover:bg-primary/12",
        )}
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
            !active && "text-primary",
          )}
        >
          <PlainIcon name={VIEW_META.ask.icon} size={14} tone="current" />
        </span>
        {expanded && <span className="min-w-0 flex-1 truncate">{AI_COACH_ITEM.label}</span>}
      </Link>
    </Scope>
  );

  if (expanded) return link;

  return (
    <Tooltip content={AI_COACH_ITEM.label} side="right">
      <span className="flex w-full justify-center">{link}</span>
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
function ActiveExamLine({ expanded }: { expanded: boolean }) {
  const scope = useExamScope();
  const entries = scope.exams ? switcherEntries(scope.exams) : [];
  const activeKey = scope.exams ? `${scope.exams.activeExamId}:${scope.exams.activeTierId}` : "";
  const active = entries.find((entry) => entry.key === activeKey);
  const label = active?.label ?? "No exam selected";
  if (!expanded) {
    return (
      <Tooltip content={label} side="right">
        <span
          aria-label={`Active exam: ${label}`}
          className="grid size-8 place-items-center rounded-lg text-muted-foreground"
        >
          <PlainIcon name="target" size={13} tone="current" />
        </span>
      </Tooltip>
    );
  }
  return (
    <div
      aria-label={`Active exam: ${label}`}
      className="flex min-w-0 items-center gap-1.5 px-1 py-0.5 text-xs text-muted-foreground"
    >
      <PlainIcon name="target" size={12} tone="primary" className="shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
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
        "group flex items-center rounded-lg border border-transparent text-left transition-all duration-150 hover:border-sidebar-border/80 hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        expanded ? "w-full justify-start gap-2 p-1" : "mx-auto size-8 justify-center p-0",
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
            <span className="truncate text-[12px] font-semibold leading-tight text-foreground">
              {displayName}
            </span>
            <span className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
              {displayEmail}
            </span>
          </span>
          <span className="shrink-0 pr-0.5 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100">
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
              <div className="flex items-center gap-2.5 p-2.5">
                <Avatar name={displayName} src={imageUrl || undefined} size="sm" status="online" />

                <div className="grid min-w-0 flex-1 text-left">
                  <span className="truncate text-[12px] font-semibold leading-tight text-foreground">
                    {displayName}
                  </span>
                  <span className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
                    {displayEmail}
                  </span>
                </div>

                <span className="shrink-0 rounded-md bg-primary/15 px-1.5 py-0.5 text-xs font-semibold tracking-tight text-primary">
                  Synced
                </span>
              </div>

              <div className="h-px w-full bg-sidebar-border/70" aria-hidden="true" />

              <div className="flex items-center gap-2 bg-background/50 px-2.5 py-2 text-xs text-muted-foreground">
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
            <Button variant="destructive" onClick={signOut} disabled={signingOut} className="gap-2">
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
  onAddMock: () => void;
  onGoTo: (next: "settings") => void;
  onNavigate?: () => void;
  /** Desktop only: fold or expand the sidebar rail. */
  onToggleSidebar?: () => void;
  /** Which surface hosts the body: the fixed desktop rail or the phone Sheet. */
  variant?: "desktop" | "mobile";
}

/** The sidebar body — shared by the desktop aside and the mobile sheet. */
export function WorkspaceSidebarBody(props: WorkspaceSidebarProps) {
  const {
    view,
    userName,
    userEmail,
    userImage,
    expanded,
    onAddMock,
    onGoTo,
    onNavigate = () => undefined,
    variant = "desktop",
  } = props;

  // Subscribes to route transitions so dynamic hrefs (e.g., today's plan in IST) stay fresh.
  usePathname();

  const isAddActive = view === "add";
  const inJournal = view === "journal";
  const [disclosure, setDisclosure] = useState({ inJournal, open: inJournal });
  if (disclosure.inJournal !== inJournal) setDisclosure({ inJournal, open: inJournal });
  const journalOpen = props.journalNavigation !== undefined && expanded && disclosure.open;
  const activeRow =
    inJournal && journalOpen
      ? "journal-" + (props.journalNavigation?.selection.view ?? "overview")
      : view;

  return (
    <div className="tonal-sidebar flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground select-none">
      {/* ── Brand Header ── */}
      <div
        className={cn(
          "group/brand relative flex h-11 shrink-0 items-center border-b border-sidebar-border/80",
          expanded ? "justify-between gap-2 px-2.5" : "justify-center px-0",
          // Keep the wordmark clear of the mobile Sheet's floating close button.
          expanded && variant === "mobile" && "pr-11",
        )}
      >
        <Link
          href="/dashboard"
          aria-label="SSC Insight dashboard"
          onClick={onNavigate}
          className={cn(
            "group/logo flex min-w-0 items-center gap-2 rounded-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
            expanded ? "flex-1" : "justify-center",
          )}
        >
          <span className="relative grid size-7 shrink-0 place-items-center rounded-lg border border-sidebar-border bg-background shadow-2xs ring-1 ring-primary/10 transition-transform duration-150 group-hover/logo:scale-[1.03]">
            <PlainIcon name="book" size={14} tone="primary" />
          </span>

          {expanded && (
            <span className="grid min-w-0 flex-1 text-left">
              <span className="truncate font-serif text-[0.9375rem] font-semibold leading-none tracking-[-0.035em] text-foreground">
                ssc<span className="text-primary">insight.</span>
              </span>
              <span className="mt-0.5 truncate text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                Mock workspace
              </span>
            </span>
          )}
        </Link>
      </div>

      {/* ── Primary Navigation ── */}
      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label="Workspace" className="pb-2 pt-2">
          <LiquidNav
            active={activeRow}
            className={expanded ? "px-2" : "px-1"}
            contentClassName={expanded ? "space-y-3" : "space-y-2"}
          >
            {/* AI Coach is a destination of its own, pinned above the groups. */}
            <ul>
              <li>
                <CoachRow
                  active={view === AI_COACH_ITEM.view}
                  expanded={expanded}
                  variant={variant}
                  onNavigate={onNavigate}
                />
              </li>
            </ul>

            <div className="mx-1 h-px bg-sidebar-border/70" aria-hidden="true" />

            {NAV_GROUPS.map((group, groupIdx) => (
              <div key={group.label}>
                {expanded ? (
                  <p className="mb-1 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                    <span>{group.label}</span>
                    <span className="h-px flex-1 bg-sidebar-border/70" aria-hidden="true" />
                  </p>
                ) : (
                  groupIdx > 0 && (
                    <div
                      className="mx-auto mb-2 h-px w-5 bg-sidebar-border/80"
                      aria-hidden="true"
                    />
                  )
                )}

                <ul className="space-y-0.5">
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
                          onNavigate={onNavigate}
                        />
                      )}
                      {view === "storage" && item.view === "storage" && expanded && (
                        <div ref={props.storageSlots?.links} />
                      )}
                    </li>
                  ))}

                  {/* Mock-Logging Action CTA: Styled with a primary-tinted surface so it
                      never visually collides with the solid LiquidNav active indicator. */}
                  {group.label === "Results" && (
                    <li className={expanded ? "pt-1" : "flex justify-center pt-1"}>
                      {expanded ? (
                        <Button
                          variant={isAddActive ? "primary" : "outline"}
                          size="sm"
                          onClick={onAddMock}
                          aria-current={isAddActive ? "page" : undefined}
                          className={cn(
                            "h-8 w-full justify-start gap-2 rounded-lg px-2 text-[12px] transition-all",
                            !isAddActive &&
                              "border-primary/25 bg-primary/6 font-semibold text-primary shadow-none hover:border-primary/40 hover:bg-primary/12",
                          )}
                        >
                          <Icon
                            name="plus"
                            size={14}
                            style={{
                              color: isAddActive ? "var(--primary-foreground)" : "var(--primary)",
                            }}
                          />
                          <span className="truncate">Log a mock</span>
                        </Button>
                      ) : (
                        <Tooltip content="Log a mock" side="right">
                          <Button
                            variant={isAddActive ? "primary" : "outline"}
                            size="icon"
                            onClick={onAddMock}
                            aria-label="Log a mock"
                            aria-current={isAddActive ? "page" : undefined}
                            className={cn(
                              "size-8 rounded-lg transition-all",
                              !isAddActive &&
                                "border-primary/25 bg-primary/6 text-primary shadow-none hover:border-primary/40 hover:bg-primary/12",
                            )}
                          >
                            <Icon
                              name="plus"
                              size={14}
                              style={{
                                color: isAddActive ? "var(--primary-foreground)" : "var(--primary)",
                              }}
                            />
                          </Button>
                        </Tooltip>
                      )}
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </LiquidNav>
        </nav>
        <ScrollBar />
      </ScrollArea>

      {/* ── Footer Utilities & Account ── */}
      <div
        className={cn(
          "flex shrink-0 flex-col border-t border-sidebar-border/80 bg-sidebar/60",
          expanded
            ? variant === "mobile"
              ? "gap-1 p-1.5"
              : "gap-1.5 p-2"
            : "items-center gap-1 px-1 py-2",
        )}
      >
        {expanded ? (
          <div className="grid gap-1 rounded-lg border border-sidebar-border/60 bg-background/40 p-0.5">
            {FOOTER_UTILITIES.map((target) => {
              const active = view === target;
              return (
                <Button
                  key={target}
                  variant="ghost"
                  size="sm"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onGoTo(target)}
                  className={cn(
                    "group relative h-7 justify-start gap-1.5 rounded-md px-2 text-xs transition-all",
                    active
                      ? "bg-accent font-semibold text-accent-foreground shadow-2xs ring-1 ring-sidebar-border/80"
                      : "font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-primary"
                    />
                  )}
                  <span
                    className={cn(
                      "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
                      active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                    )}
                  >
                    <PlainIcon
                      name={VIEW_META[target].icon}
                      size={13}
                      tone={active ? "primary" : "current"}
                    />
                  </span>
                  <span className="truncate">{VIEW_META[target].label}</span>
                </Button>
              );
            })}
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-1">
            {FOOTER_UTILITIES.map((target) => {
              const active = view === target;
              return (
                <Tooltip key={target} content={VIEW_META[target].label} side="right">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={VIEW_META[target].label}
                    aria-current={active ? "page" : undefined}
                    onClick={() => onGoTo(target)}
                    className={cn(
                      "group relative size-8 rounded-lg transition-all",
                      active
                        ? "bg-accent font-semibold text-accent-foreground shadow-2xs ring-1 ring-sidebar-border/80"
                        : "font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-primary"
                      />
                    )}
                    <span
                      className={cn(
                        "flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105",
                        active
                          ? "text-primary"
                          : "text-muted-foreground group-hover:text-foreground",
                      )}
                    >
                      <PlainIcon
                        name={VIEW_META[target].icon}
                        size={14}
                        tone={active ? "primary" : "current"}
                      />
                    </span>
                  </Button>
                </Tooltip>
              );
            })}
          </div>
        )}

        <div className="h-px w-full bg-sidebar-border/60" aria-hidden="true" />

        {view === "storage" && (
          <div ref={props.storageSlots?.meter} className={expanded ? "w-full" : "w-8"} />
        )}
        <ActiveExamLine expanded={expanded} />

        <SidebarUserMenu
          name={userName}
          email={userEmail}
          imageUrl={userImage}
          expanded={expanded}
          onGoTo={onGoTo}
        />
      </div>
    </div>
  );
}
