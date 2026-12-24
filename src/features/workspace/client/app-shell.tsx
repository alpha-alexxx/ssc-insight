"use client";
import * as React from "react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { guardedPush } from "@/platform/navigation-guard";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useThemePrefs } from "@/components/ui/theme-style-provider";
import {
  WorkspaceSidebarBody,
  type SidebarSummaryState,
} from "@/features/workspace/client/workspace-sidebar";
import { Breadcrumb, type Crumb } from "@/components/ui/breadcrumb";
import { VIEW_HREF, VIEW_META, type AppView } from "@/features/workspace-shell/navigation";
import { cn } from "@/components/ui/class-names";
import { workspaceSummaryQueryOptions } from "@/features/workspace/summary-queries";
import {
  mutateNotification,
  notificationKeys,
  notificationQueryOptions,
} from "@/features/workspace/notification-queries";
import type {
  NotificationActivityItem,
  NotificationAttentionItem,
  NotificationMutation,
} from "@/features/workspace/notifications-types";
import { NotificationInbox, type InboxItem } from "@/components/notification-inbox";
import { WorkspaceNotificationAttention } from "@/features/workspace/client/workspace-notification-center";
import {
  JournalNavigationContext,
  type JournalNavigation,
  StorageSlots,
  WorkspaceAskSidebarContext,
  WorkspacePresentationContext,
  type WorkspaceContextSidebarPanel,
} from "@/features/workspace/client/workspace-presentation";
import { useWorkspaceScroll } from "@/features/workspace/client/use-workspace-scroll";

export {
  PATH_VIEW,
  VIEW_HREF,
  VIEW_PATH,
  viewForPathname,
} from "@/features/workspace-shell/navigation";
export type { AppView } from "@/features/workspace-shell/navigation";
export {
  AI_COACH_ITEM,
  NAV_GROUPS,
  VIEW_META,
  planHref,
} from "@/features/workspace-shell/navigation";

/** Platform check for the search kbd hint — the shortcut itself accepts both. */
const IS_APPLE_PLATFORM =
  typeof navigator !== "undefined" && /Mac|iP(hone|ad|od)/.test(navigator.userAgent);

const SIDEBAR_COOKIE = "sidebar_state";

/**
 * Application shell — the fixed panel, the phone Sheet, and the page frame.
 *
 * The sidebar owns expanded/collapsed (persisted in `sidebar_state` so the
 * server layout can paint it right) and the mobile Sheet; the shell keeps
 * the header (open/collapse trigger, the where-you-are trail, search, theme),
 * route intent, and the page frame. The trail lives IN the header row, so the
 * page column begins directly under one band. Exam/tier scope lives in the
 * sidebar's account menu. Everything visual is a house primitive (Button,
 * Sheet, Tooltip, ThemeToggle) over the six-palette token set.
 */

export function AppFrame({
  view,
  userName,
  userEmail,
  userImage,
  onAddMock,
  onOpenSearch,
  onShowHelp,
  searchSlot,
  children,
  defaultSidebarOpen = true,
  rememberSidebar = true,
  immersive = false,
}: {
  view: AppView;
  userName: string;
  userEmail: string;
  userImage: string;
  onRouteIntent: (view: AppView) => void;
  onAddMock: () => void;
  onOpenSearch: () => void;
  onShowHelp?: () => void;
  /**
   * The command palette's own search pill, rendered by the header because the
   * palette grows out of it. The header only places it; the palette owns it.
   */
  searchSlot?: ReactNode;
  children: ReactNode;
  defaultSidebarOpen?: boolean;
  rememberSidebar?: boolean;
  /** Full available canvas for document workspaces; ordinary routes keep their frame. */
  immersive?: boolean;
}) {
  const [links, setLinks] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState((): boolean => {
    if (defaultSidebarOpen !== null) return defaultSidebarOpen;
    if (typeof document === "undefined") return true;
    return document.cookie.match(/(?:^|;\s*)sidebar_state=([^;]+)/)?.[1] !== "false";
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [journal, setJournal] = useState<JournalNavigation | null>(null);
  const [focusOwner, setFocusOwner] = useState<AppView | null>(null);
  const [askSidebarPanel, setAskSidebarPanel] = useState<WorkspaceContextSidebarPanel | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const navNotificationsPending = useRef(false);
  const queryClient = useQueryClient();
  const notifications = useQuery(notificationQueryOptions);
  const inboxItems = useMemo(
    () => (notifications.data?.activity ?? []).map(toInboxItem),
    [notifications.data?.activity],
  );
  const updateNotification = useCallback(
    async (input: NotificationMutation) => {
      const next = await mutateNotification(input);
      queryClient.setQueryData(notificationKeys.all, next);
    },
    [queryClient],
  );
  const sidebarExpanded = view === "ask" ? expanded : view === "settings" || expanded;
  const summaryQuery = useQuery(workspaceSummaryQueryOptions);
  const summary: SidebarSummaryState = {
    status: summaryQuery.data ? "ready" : summaryQuery.isPending ? "loading" : "unavailable",
    data: summaryQuery.data ?? null,
  };
  const focused = immersive && focusOwner === view;
  const frameVisible = !immersive && !focused;
  const sidebarOffset =
    view === "ask"
      ? sidebarExpanded
        ? "lg:pl-[17rem]"
        : "lg:pl-0"
      : sidebarExpanded
        ? "lg:pl-[var(--sidebar-width-expanded)]"
        : "lg:pl-[var(--sidebar-width-collapsed)]";
  const workspaceScroll = useRef<HTMLElement>(null);
  useWorkspaceScroll(workspaceScroll, frameVisible);
  const setFocused = useCallback((next: boolean) => setFocusOwner(next ? view : null), [view]);
  const presentation = useMemo(
    () => ({ immersive, focused, setFocused }),
    [immersive, focused, setFocused],
  );

  const toggleExpanded = useCallback(() => {
    if (view === "ask") {
      setExpanded((current) => {
        const next = !current;
        document.cookie = `${SIDEBAR_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        return next;
      });
      return;
    }
    setExpanded((prev) => {
      const next = !prev;
      if (rememberSidebar)
        document.cookie = `${SIDEBAR_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, [rememberSidebar, view]);

  const askSidebar = useMemo(
    () => ({
      panel: askSidebarPanel,
      setPanel: setAskSidebarPanel,
      open: view === "ask" ? sidebarExpanded : false,
      openSearch: onOpenSearch,
      toggle: () => {
        if (window.matchMedia("(min-width: 64rem)").matches) toggleExpanded();
        else setMobileOpen(true);
      },
    }),
    [askSidebarPanel, onOpenSearch, sidebarExpanded, toggleExpanded, view],
  );

  const router = useRouter();
  // The one universal trail: the workspace root (a link to the dashboard) then
  // the page name. It rides in the app header, so the page column starts right
  // under one band instead of under a header plus a strip. On phones the root
  // crumb folds away and the header keeps the page name alone.
  const crumbs: Crumb[] = useMemo(
    () => [
      { label: "Workspace", href: VIEW_HREF.dashboard, hideOnPhone: true },
      { label: VIEW_META[view].label },
    ],
    [view],
  );
  const go = (next: "settings") => {
    guardedPush(router, VIEW_HREF[next]);
    setMobileOpen(false);
  };

  return (
    // svh, not vh: with min-h-screen the shell's floor is the LARGE viewport,
    // so on a phone every page keeps 40-90px of paper below the content when
    // the URL bar is shown (the /ask composer floated above it). vh and svh
    // are identical on desktop, so nothing else moves.
    <WorkspacePresentationContext value={presentation}>
      <WorkspaceAskSidebarContext value={askSidebar}>
        <div
          className={cn(
            "min-h-svh tonal-page",
            frameVisible && "lg:fixed lg:inset-0 lg:h-svh lg:overflow-clip",
            immersive && "h-svh overflow-hidden",
            view === "ask" && "h-dvh min-h-0 lg:h-dvh overflow-hidden",
          )}
        >
          {/* Desktop sidebar */}
          <aside
            inert={focused || (view === "ask" && !sidebarExpanded)}
            className={cn(
              "fixed inset-y-0 left-0 z-30 hidden shrink-0 transition-[width] duration-300 ease-out motion-reduce:transition-none",
              !focused && "lg:block",
              view === "ask"
                ? sidebarExpanded
                  ? "w-[17rem]"
                  : "w-0"
                : sidebarExpanded
                  ? "w-[var(--sidebar-width-expanded)]"
                  : "w-[var(--sidebar-width-collapsed)]",
            )}
          >
            <WorkspaceSidebarBody
              journalNavigation={view === "journal" ? journal : null}
              storageSlots={mobileOpen ? undefined : { links: setLinks }}
              view={view}
              userName={userName}
              userEmail={userEmail}
              userImage={userImage}
              expanded={view === "ask" ? true : expanded}
              summary={summary}
              onOpenSearch={onOpenSearch}
              onAddMock={onAddMock}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onGoTo={go}
              onShowHelp={onShowHelp}
              onToggleSidebar={view === "settings" ? undefined : toggleExpanded}
            />
          </aside>

          {/* Narrow layouts share the same docked sidebar inside a flush left sheet. */}
          <Sheet
            open={mobileOpen && !focused}
            onOpenChange={setMobileOpen}
            onClosed={() => {
              if (!navNotificationsPending.current) return;
              navNotificationsPending.current = false;
              // Opening this non-modal inbox earlier leaves it inert behind the
              // native Sheet, stealing its keyboard focus and Escape handling.
              setNotificationsOpen(true);
            }}
            side="left"
            title="Navigation"
            width={view === "ask" ? "17rem" : "16rem"}
            flush
            headerless
            className="bg-sidebar text-sidebar-foreground shadow-none p-0"
            contentClassName="min-h-0 flex-1 overflow-hidden overscroll-contain p-0 text-sm text-foreground"
          >
            <WorkspaceSidebarBody
              journalNavigation={view === "journal" ? journal : null}
              storageSlots={mobileOpen ? { links: setLinks } : undefined}
              view={view}
              userName={userName}
              userEmail={userEmail}
              userImage={userImage}
              expanded
              summary={summary}
              onOpenSearch={onOpenSearch}
              onAddMock={() => {
                setMobileOpen(false);
                onAddMock();
              }}
              onOpenNotifications={() => {
                navNotificationsPending.current = true;
                setMobileOpen(false);
              }}
              onGoTo={go}
              onShowHelp={onShowHelp}
              onNavigate={() => setMobileOpen(false)}
              variant="mobile"
            />
          </Sheet>

          <div
            className={cn(
              "flex min-h-svh flex-col transition-[padding] duration-300 ease-out motion-reduce:transition-none",
              frameVisible
                ? cn("lg:h-full lg:min-h-0", sidebarOffset)
                : focused
                  ? "h-svh min-h-0"
                  : cn("h-svh min-h-0", sidebarOffset),
              immersive && "min-h-0",
              view === "ask" && "h-dvh min-h-0 lg:h-dvh",
            )}
          >
            <div
              className={cn(
                frameVisible
                  ? "contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:overflow-clip"
                  : "contents",
              )}
            >
              {/*
              Skip-to-content: first focusable element of the workspace. The
              link is visually hidden until focused (`.workspace-skip` in
              globals.css) and jumps keyboard users past the sidebar and
              header to the scrolling main landmark, which is focusable
              (tabIndex -1) so the skip target receives focus.
            */}
              <a className="workspace-skip" href="#main-content">
                Skip to content
              </a>
              <AppHeader
                className={focused || view === "ask" ? "hidden" : undefined}
                framed={frameVisible}
                crumbs={crumbs}
                onOpenSearch={onOpenSearch}
                onOpenMobileNav={() => setMobileOpen(true)}
                searchSlot={searchSlot}
                showNotifications={view !== "ask"}
                notificationItems={inboxItems}
                attentionItems={notifications.data?.attention ?? []}
                notificationsOpen={notificationsOpen}
                onNotificationsOpenChange={setNotificationsOpen}
                onReadNotifications={async (ids, read) => {
                  if (!read) return;
                  for (const id of ids) await updateNotification({ action: "mark-read", id });
                }}
                onArchiveNotifications={async (ids) => {
                  for (const id of ids) await updateNotification({ action: "dismiss", id });
                }}
              />
              <main
                ref={workspaceScroll}
                id="main-content"
                tabIndex={-1}
                data-workspace-scroll={frameVisible ? "responsive" : undefined}
                className={cn(
                  "w-full flex-1 focus:outline-none",
                  immersive
                    ? "flex min-h-0 min-w-0 flex-col overflow-hidden"
                    : view === "ask"
                      ? "mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                      : "mx-auto max-w-[1560px] px-3 py-4 sm:px-5 md:py-5 lg:min-h-0 lg:overflow-x-clip lg:overflow-y-auto lg:overscroll-y-contain",
                )}
              >
                <StorageSlots value={{ links, close: () => setMobileOpen(false) }}>
                  <JournalNavigationContext value={setJournal}>{children}</JournalNavigationContext>
                </StorageSlots>
              </main>
              {view === "ask" ? (
                <div className="fixed right-4 top-[calc(var(--app-header-h)+0.75rem)] z-40">
                  {/* Ask hides AppHeader, but its sidebar notification action still needs
                      the same live inbox. Own the trigger externally instead of mounting
                      an inaccessible dialog inside the hidden header. */}
                  <NotificationInbox
                    value={inboxItems}
                    open={notificationsOpen}
                    onOpenChange={setNotificationsOpen}
                    showTrigger={false}
                    onRead={async (ids, read) => {
                      if (!read) return;
                      for (const id of ids) await updateNotification({ action: "mark-read", id });
                    }}
                    onArchive={async (ids) => {
                      for (const id of ids) await updateNotification({ action: "dismiss", id });
                    }}
                    allowMarkUnread={false}
                    label="Workspace notifications"
                    aria-label="Workspace notification inbox"
                    beforeList={
                      <WorkspaceNotificationAttention
                        items={notifications.data?.attention ?? []}
                        onOpen={() => setNotificationsOpen(false)}
                      />
                    }
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </WorkspaceAskSidebarContext>
    </WorkspacePresentationContext>
  );
}

/**
 * The workspace header is the top band of the framed surface. On phones it
 * keeps its rounded top while sticking below the compact page inset. Tablet
 * and desktop space sits above the scrolling `<main>`, so the band stays put
 * without becoming a second surface.
 */
function toInboxItem(item: NotificationActivityItem): InboxItem {
  return {
    id: item.id,
    title: item.title,
    body: [item.detail, item.contextLabel].filter(Boolean).join(" · ") || undefined,
    at: item.occurredAt,
    read: item.read,
    href: item.href,
  };
}

export function AppHeader({
  className,
  framed = true,
  crumbs,
  onOpenSearch,
  onOpenMobileNav,
  searchSlot,
  showNotifications = true,
  notificationItems,
  attentionItems,
  notificationsOpen,
  onNotificationsOpenChange,
  onReadNotifications,
  onArchiveNotifications,
}: {
  className?: string;
  framed?: boolean;
  /** The workspace trail — root link then the page (`aria-current`). */
  crumbs: Crumb[];
  onOpenSearch: () => void;
  onOpenMobileNav: () => void;
  searchSlot?: ReactNode;
  /** Ask relocates the controlled inbox so its sidebar trigger remains live. */
  showNotifications?: boolean;
  notificationItems: InboxItem[];
  attentionItems: NotificationAttentionItem[];
  notificationsOpen: boolean;
  onNotificationsOpenChange: (open: boolean) => void;
  onReadNotifications: (ids: string[], read: boolean) => Promise<void>;
  onArchiveNotifications: (ids: string[]) => Promise<void>;
}) {
  return (
    <header
      className={cn(
        "sticky inset-x-0 top-0 z-20 flex h-[var(--app-header-h)] w-full shrink-0 items-center gap-1 border-b border-border bg-background/95 px-2 backdrop-blur-sm sm:gap-2 sm:px-4",
        framed ? "lg:static lg:px-4" : undefined,
        className,
      )}
    >
      {/* Below lg the docked sidebar becomes a left Sheet. The desktop fold
          control lives in the panel's own brand row. */}
      <Button
        variant="ghost"
        size="icon"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
        className="size-11 lg:hidden"
      >
        <Icon name="panelLeft" size={16} />
      </Button>

      {/* Where you are, in the header row itself: trigger · trail · controls.
          `flex-1 min-w-0` is load-bearing: the trail must be able to shrink
          below its intrinsic width so a long page name ellipsizes in place
          instead of pushing the pill off the row. (The trail's own labels are
          the only thing that truncate — the controls keep their size.) */}
      <Breadcrumb items={crumbs} className="min-w-0 flex-1" />

      {/* The controls keep their intrinsic width: the trail gives way first. */}
      <div className="ml-auto flex shrink-0 items-center justify-end gap-1 sm:gap-2">
        {/* The palette's pill. It replaces the old Search button: the palette
            grows out of this exact box, so it has to be the real trigger. */}
        {searchSlot ?? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenSearch}
            aria-label="Search"
            className="h-8 gap-2 px-3"
          >
            <Icon name="search" size={14} />
            <span className="hidden sm:inline">Search</span>
            <kbd
              aria-hidden="true"
              className="hidden rounded-sm px-1 font-sans text-xs font-medium tracking-wide text-muted-foreground md:inline"
            >
              {IS_APPLE_PLATFORM ? "⌘K" : "Ctrl K"}
            </kbd>
          </Button>
        )}

        {showNotifications ? (
          <NotificationInbox
            value={notificationItems}
            open={notificationsOpen}
            onOpenChange={onNotificationsOpenChange}
            onRead={onReadNotifications}
            onArchive={onArchiveNotifications}
            allowMarkUnread={false}
            label="Workspace notifications"
            aria-label="Workspace notification inbox"
            beforeList={
              <WorkspaceNotificationAttention
                items={attentionItems}
                onOpen={() => onNotificationsOpenChange(false)}
              />
            }
            className="shrink-0"
          />
        ) : null}
        <ThemeToggleBridge />
      </div>
    </header>
  );
}

/** Hairline ThemeToggle driven by the shared local-first preference store. */
function ThemeToggleBridge() {
  const { resolvedMode, setMode } = useThemePrefs();
  return (
    <ThemeToggle
      value={resolvedMode === "dark" ? "dark" : "light"}
      onValueChange={(next) => setMode(next)}
      className="shrink-0"
    />
  );
}
