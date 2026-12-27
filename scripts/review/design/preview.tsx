import { addTransitionType, startTransition, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeStyleProvider } from "../../../src/components/ui/theme-style-provider";
import { Blockquote } from "../../../src/components/ui/blockquote";
import { Button } from "../../../src/components/ui/button";
import { ImageViewer } from "../../../src/components/ui/image-viewer";
import {
  PageTransition,
  ROUTE_BACK,
  ROUTE_FADE,
  ROUTE_FORWARD,
} from "../../../src/components/ui/page-transition";
import { StatusButton } from "../../../src/components/ui/status-button";
import { NotificationInbox, type InboxItem } from "../../../src/components/notification-inbox";
import { NotificationBell } from "../../../src/components/notification-bell";
import { PromptComposer } from "../../../src/features/ai/client/prompt-composer";
import { TodoSchedulePicker } from "../../../src/features/ai/client/todo-schedule-picker";
import {
  WorkspaceAskSidebarContext,
  type WorkspaceContextSidebarPanel,
} from "../../../src/features/workspace/client/workspace-presentation";
import { Sheet } from "../../../src/components/ui/sheet";
import {
  WorkspaceSidebarBody,
  type SidebarSummaryState,
} from "../../../src/features/workspace/client/workspace-sidebar";
import type { AppView } from "../../../src/features/workspace-shell/navigation";
import { notificationKeys } from "../../../src/features/workspace/notification-queries";
import { FILES_KEY } from "../../../src/features/storage/queries";
import type { LibrarySummary } from "../../../src/features/storage/file-view";
import { AttachmentChip } from "../../../src/components/ui/attachment-chip";
import { ChatHistory } from "../../../src/features/ai/client/chat-history";
import { AskGallery } from "./ask-gallery";
import { ProductionComposerGallery } from "./production-composer-gallery";

const palettes = ["graphite", "terracotta", "blue", "lime", "violet", "rose"] as const;

function dataImage(label: string, from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="860" cy="210" r="120" fill="white" fill-opacity=".22"/><path d="M0 650 Q 300 480 600 650 T 1200 620 V800 H0Z" fill="white" fill-opacity=".18"/><text x="54" y="92" fill="white" font-family="system-ui" font-size="42" font-weight="700">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const reviewImages = [
  dataImage("Mountain light", "#36506f", "#d99462"),
  dataImage("Studio shadow", "#3f6b58", "#9cbec2"),
  dataImage("Night geometry", "#322a60", "#b26491"),
];

function SyntheticAttachment() {
  const [attachments, setAttachments] = useState([
    {
      name: "practice-scorecard-weakest-subject-performance-and-subject-level-analysis.xlsx",
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
    {
      name: "constitutional-law-and-fundamental-rights-revision-notes.pdf",
      type: "application/pdf",
    },
  ]);
  return (
    <div
      role="group"
      tabIndex={attachments.length > 1 ? 0 : undefined}
      aria-label="Attachments, scroll horizontally for more"
      data-ask-attachments
      // Deliberately narrow: two 260px chips must demonstrate horizontal scrolling.
      className="flex w-80 max-w-full flex-nowrap gap-1.5 overflow-x-auto rounded-lg p-0.5 [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring/40 [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
    >
      {attachments.map((attachment, index) => (
        <AttachmentChip
          key={attachment.name}
          {...attachment}
          {...(index === 0 ? { "data-ask-attachment-sample": true } : {})}
          size={248_000}
          {...(index === 0 ? { previewUrl: reviewImages[0] } : {})}
          onRemove={() =>
            setAttachments((current) => current.filter((item) => item.name !== attachment.name))
          }
        />
      ))}
    </div>
  );
}

function PaletteSample({ theme, dark }: { theme: (typeof palettes)[number]; dark: boolean }) {
  return (
    <article
      data-sample={theme}
      data-mode={dark ? "dark" : "light"}
      data-theme={theme}
      data-appearance="subtle"
      className={`min-w-0 rounded-[var(--radius-panel)] border border-border bg-background p-4 text-foreground ${dark ? "dark" : ""}`}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-base font-semibold capitalize">{theme}</h2>
          <p className="text-xs leading-4 text-muted-foreground">
            {dark ? "Dark" : "Light"} sample
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
          Subtle
        </span>
      </header>

      <div
        data-gradient
        className="mb-3 h-12 rounded-[var(--radius-card)] shadow-[var(--landing-lift)]"
        style={{ backgroundImage: "var(--gradient-primary)" }}
      />
      <div className="tone-surface mb-4 h-8 rounded-[var(--radius-card)] bg-primary shadow-[var(--elev-pop)]" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button compactLabel="Open">Open study workspace</Button>
        <Button variant="outline">Review schedule</Button>
        <StatusButton status="idle" compactLabel="Save">
          Save progress
        </StatusButton>
      </div>

      <p className="mb-3 max-w-[34ch] text-sm leading-6 text-pretty">
        A focused plan keeps{" "}
        <mark className="text-highlight">every highlighted revision visible past the words</mark>{" "}
        across line breaks.
      </p>
      <Blockquote className="mb-4">Consistency is a sequence of small, visible choices.</Blockquote>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="focus-ring h-10 rounded-full bg-primary px-4 text-[13px] font-medium whitespace-nowrap text-primary-foreground"
        >
          Colored surface
        </button>
        <input
          aria-label="Neutral focus target"
          defaultValue="Focus target"
          className="h-10 min-w-0 flex-1 rounded-full bg-card px-3 text-xs text-foreground ring-1 ring-border"
        />
      </div>

      <pre
        data-code
        className="overflow-x-auto rounded-[var(--radius-card)] bg-muted p-3 font-mono text-xs leading-5"
      >
        <code>const quota = 2040; // slashed zero</code>
      </pre>
    </article>
  );
}

function ViewerSample() {
  const [index, setIndex] = useState<number | null>(null);
  return (
    <section className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-card p-4">
      <div className="mb-3">
        <h2 className="font-serif text-base font-semibold">Cloud image viewer</h2>
        <p className="text-xs leading-4 text-muted-foreground">
          Open a synthetic image, press G, zoom and pan.
        </p>
      </div>
      <ImageViewer selector="img[data-zoom]" onIndexChange={setIndex}>
        <div className="grid grid-cols-3 gap-2">
          {reviewImages.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={`Open synthetic image ${i + 1}`}
              className="focus-ring min-w-0 overflow-hidden rounded-[var(--radius-card)] bg-muted p-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-zoom
                src={src}
                alt={`Synthetic study image ${i + 1}`}
                width={1200}
                height={800}
                className="aspect-[3/2] w-full object-cover"
              />
            </button>
          ))}
        </div>
      </ImageViewer>
      <p className="mt-2 text-xs text-muted-foreground">
        {index === null ? "Viewer closed" : `Viewing image ${index + 1}`}
      </p>
    </section>
  );
}

function TransitionSample() {
  const [step, setStep] = useState(1);
  const move = (direction: "forward" | "back" | "fade") => {
    startTransition(() => {
      addTransitionType(
        direction === "forward" ? ROUTE_FORWARD : direction === "back" ? ROUTE_BACK : ROUTE_FADE,
      );
      setStep((current) =>
        direction === "forward"
          ? Math.min(2, current + 1)
          : direction === "back"
            ? Math.max(0, current - 1)
            : (current + 1) % 3,
      );
    });
  };
  return (
    <section
      data-transition-demo
      className="min-w-0 overflow-clip rounded-[var(--radius-panel)] border border-border bg-card"
    >
      <header
        data-transition-header
        className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"
      >
        <strong className="font-serif text-sm">Fixed route header</strong>
        <span className="text-xs text-muted-foreground">Phone only</span>
      </header>
      <div className="min-h-44 p-4">
        <PageTransition>
          <div
            data-transition-page={step}
            className="flex min-h-36 flex-col justify-between gap-4 rounded-[var(--radius-card)] bg-muted/50 p-4"
          >
            <div>
              <p className="text-xs font-medium text-primary uppercase">Route {step + 1}</p>
              <h2 className="mt-1 font-serif text-xl font-semibold">
                {step === 0 ? "Dashboard" : step === 1 ? "History" : "Attempt detail"}
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Page content moves as one group while the header anchors the screen.
              </p>
            </div>
          </div>
        </PageTransition>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => move("forward")}>
            Forward
          </Button>
          <Button size="sm" variant="outline" onClick={() => move("back")}>
            Back
          </Button>
          <Button size="sm" variant="ghost" onClick={() => move("fade")}>
            Browser back
          </Button>
        </div>
      </div>
    </section>
  );
}

const readySummary: SidebarSummaryState = {
  status: "ready",
  data: {
    attempts: 12,
    openTasks: 6,
    overdueTasks: 1,
    schedules: 4,
    plan: { completedAssignments: 38, totalAssignments: 50, completionPct: 76 },
    storage: { usedBytes: 2_400_000_000, quotaBytes: 5_000_000_000, completionPct: 48 },
  },
};

const zeroSummary: SidebarSummaryState = {
  status: "ready",
  data: {
    attempts: 0,
    openTasks: 0,
    overdueTasks: 0,
    schedules: 0,
    plan: { completedAssignments: 0, totalAssignments: 50, completionPct: 0 },
    storage: { usedBytes: 0, quotaBytes: 5_000_000_000, completionPct: 0 },
  },
};

const warningSummary: SidebarSummaryState = {
  status: "ready",
  data: {
    attempts: 46,
    openTasks: 8,
    overdueTasks: 2,
    schedules: 4,
    plan: { completedAssignments: 46, totalAssignments: 50, completionPct: 92 },
    storage: { usedBytes: 4_600_000_000, quotaBytes: 5_000_000_000, completionPct: 92 },
  },
};

const partialSummary: SidebarSummaryState = {
  status: "ready",
  data: {
    ...readySummary.data!,
    storage: null,
  },
};

const sidebarQueryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false } },
});
const sidebarLibrary: LibrarySummary = {
  folders: [],
  recent: [],
  usage: {
    usedBytes: 2_400_000_000,
    usedFiles: 12,
    quotaBytes: 5_000_000_000,
    quotaFiles: 100,
  },
  summary: [
    { kind: "image", count: 6, bytes: 1_500_000_000 },
    { kind: "pdf", count: 4, bytes: 700_000_000 },
    { kind: "doc", count: 2, bytes: 200_000_000 },
  ],
  trash: { files: 0, bytes: 0 },
};
sidebarQueryClient.setQueryData([...FILES_KEY, "summary"], sidebarLibrary);
sidebarQueryClient.setQueryData(notificationKeys.all, {
  currentContext: {
    examId: "cgl",
    tierId: "tier2",
    label: "SSC CGL · Tier 2 — Paper I",
  },
  attention: [
    {
      key: "task:synthetic-overdue",
      kind: "overdue",
      title: "Revise quadratic equations",
      detail: "Overdue since 16 Dec 2026",
      href: "/my-tasks",
      contextLabel: "SSC CGL · Tier 2 — Paper I",
    },
    {
      key: "plan:synthetic-today",
      kind: "due-today",
      title: "Full mock · 100 questions",
      detail: "Mock scheduled today",
      href: "/plans",
      contextLabel: "SSC CGL · Tier 2 — Paper I",
    },
  ],
  activity: [
    {
      id: "synthetic-activity-1",
      kind: "backup",
      outcome: "success",
      title: "Backup import completed",
      detail: "The selected backup was merged into your workspace.",
      href: "/settings?section=data",
      occurredAt: "2026-12-17T08:45:00.000Z",
      read: false,
    },
  ],
  attentionCount: 2,
  unreadActivityCount: 1,
});

function SidebarSurface({
  state,
  theme,
  dark = false,
  expanded = true,
  variant = "desktop",
  width = expanded ? "16rem" : "3rem",
}: {
  state: SidebarSummaryState;
  theme: (typeof palettes)[number];
  dark?: boolean;
  expanded?: boolean;
  variant?: "desktop" | "mobile";
  width?: string;
}) {
  return (
    <div
      data-sidebar-sample={`${theme}-${dark ? "dark" : "light"}-${variant}-${expanded ? "expanded" : "collapsed"}-${state.status}`}
      data-sidebar-state={state.status}
      data-sidebar-expanded={expanded ? "true" : "false"}
      data-sidebar-variant={variant}
      data-theme={theme}
      className={`${dark ? "dark" : ""} h-[1000px] shrink-0 p-3`}
      style={{ width: `calc(${width} + 1.5rem)` }}
    >
      <QueryClientProvider client={sidebarQueryClient}>
        <div
          className={`h-full ${variant === "mobile" ? "bg-sidebar shadow-[inset_-1px_0_0_var(--border)]" : ""}`}
        >
          <WorkspaceSidebarBody
            view="dashboard"
            userName="Yasir Noori"
            userEmail="yasir@example.com"
            userImage=""
            expanded={expanded}
            summary={state}
            onAddMock={() => undefined}
            onGoTo={() => undefined}
            onShowHelp={() => undefined}
            onToggleSidebar={() => undefined}
            variant={variant}
          />
        </div>
      </QueryClientProvider>
    </div>
  );
}

const liveViews: AppView[] = [
  "dashboard",
  "ask",
  "journal",
  "calendar",
  "plan",
  "tasks",
  "history",
  "compare",
  "performance",
  "storage",
  "settings",
];
const liveStates = ["ready", "warning", "partial", "loading", "unavailable"] as const;
const liveJournalNavigation = {
  selection: { view: "overview" as const, date: "2026-12-17", collectionId: "personal" },
  today: "2026-12-17",
  navigate: () => true,
};

function SidebarLive() {
  const [theme, setTheme] = useState<(typeof palettes)[number]>("graphite");
  const [dark, setDark] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [viewIndex, setViewIndex] = useState(0);
  const [stateIndex, setStateIndex] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeChat, setActiveChat] = useState<string | undefined>(undefined);
  const chatHistory = useMemo(
    () => (
      <ChatHistory
        chats={Array.from({ length: 24 }, (_, index) => ({
          id: `synthetic-chat-${index}`,
          title: `SSC CGL revision · ${index % 2 ? "Quantative aptitude" : "SSC exam orientation"}`,
          messages: [{ content: "Synthetic revision notes for browser review." }],
          createdAt: new Date("2026-08-04T00:00:00.000Z").getTime() - (index + 1) * 86_400_000,
          updatedAt: new Date("2026-08-04T00:00:00.000Z").getTime() - (index + 1) * 86_400_000,
        }))}
        activeId={activeChat}
        onSelect={setActiveChat}
        onNew={() => setActiveChat(undefined)}
        onRename={(id, title) => console.log("Rename synthetic chat", id, title)}
        onDelete={() => undefined}
        searchable
        presentation="rail"
      />
    ),
    [activeChat],
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationItems, setNotificationItems] = useState<InboxItem[]>([
    {
      id: "synthetic-activity-1",
      title: "Backup import completed",
      body: "The selected backup was merged into your workspace.",
      at: new Date("2026-12-17T08:45:00.000Z"),
      href: "/settings?section=data",
      read: false,
    },
  ]);
  const [contextPanel, setPanel] = useState<WorkspaceContextSidebarPanel | null>({
    view: "ask",
    content: chatHistory,
  });
  const stateName = liveStates[stateIndex]!;
  const status =
    stateName === "loading" ? "loading" : stateName === "unavailable" ? "unavailable" : "ready";
  const summary: SidebarSummaryState = {
    status,
    data:
      stateName === "ready"
        ? readySummary.data
        : stateName === "warning"
          ? warningSummary.data
          : stateName === "partial"
            ? partialSummary.data
            : null,
  };
  const view = liveViews[viewIndex]!;
  return (
    <WorkspaceAskSidebarContext.Provider
      value={{ panel: view === "ask" ? contextPanel : null, setPanel }}
    >
      <QueryClientProvider client={sidebarQueryClient}>
        <section
          data-sidebar-live
          className="mb-8 rounded-[var(--radius-panel)] border border-border bg-card p-4"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-serif text-base font-semibold">Interactive sidebar audit</h3>
              <p className="mt-1 max-w-[64ch] text-xs leading-5 text-muted-foreground">
                Switch the live shell through every palette, dark mode, summary state and
                destination.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                Palette
                <select
                  data-sidebar-palette
                  value={theme}
                  onChange={(event) => setTheme(event.target.value as (typeof palettes)[number])}
                  className="h-8 rounded-[var(--radius-control)] border border-border bg-background px-2 text-xs text-foreground"
                >
                  {palettes.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                data-sidebar-mode-toggle
                aria-pressed={dark}
                onClick={() => setDark((current) => !current)}
                className="h-8 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                {dark ? "Dark" : "Light"}
              </button>
              <button
                type="button"
                data-sidebar-nav-next
                onClick={() => setViewIndex((index) => (index + 1) % liveViews.length)}
                className="h-8 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Next destination
              </button>
              <button
                type="button"
                data-sidebar-summary-next
                onClick={() => setStateIndex((index) => (index + 1) % liveStates.length)}
                className="h-8 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Summary: {stateName}
              </button>
              <button
                type="button"
                data-sidebar-toggle
                onClick={() => setExpanded((current) => !current)}
                className="h-8 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                {expanded ? "Collapse" : "Expand"}
              </button>
              <button
                type="button"
                data-sidebar-open-sheet
                onClick={() => setSheetOpen(true)}
                className="h-8 rounded-[var(--radius-control)] bg-primary px-3 text-xs font-medium text-primary-foreground"
              >
                Open mobile sheet
              </button>
            </div>
          </div>

          <div
            data-sidebar-live-frame
            data-theme={theme}
            className={`${dark ? "dark" : ""} overflow-x-auto rounded-[var(--radius-panel)] bg-background/45 p-3`}
          >
            <div
              data-sidebar-live-shell
              data-sidebar-expanded={expanded ? "true" : "false"}
              className={`h-[840px] transition-[width] duration-200 motion-reduce:transition-none ${
                expanded
                  ? "w-[var(--sidebar-width-expanded)]"
                  : "w-[var(--sidebar-width-collapsed)]"
              }`}
            >
              <WorkspaceSidebarBody
                journalNavigation={view === "journal" ? liveJournalNavigation : null}
                view={view}
                userName="Yasir Noori"
                userEmail="yasir@example.com"
                userImage=""
                expanded={expanded}
                summary={summary}
                onAddMock={() => setViewIndex(liveViews.indexOf("ask"))}
                onOpenNotifications={() => setNotificationsOpen(true)}
                onGoTo={(next) => setViewIndex(liveViews.indexOf(next))}
                onShowHelp={() => undefined}
                onToggleSidebar={() => setExpanded((current) => !current)}
              />
            </div>
          </div>

          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            side="left"
            title="Navigation"
            width="16rem"
            flush
            headerless
            className="bg-sidebar text-sidebar-foreground shadow-none"
            contentClassName="min-h-0 flex-1 overflow-hidden overscroll-contain p-0 text-sm text-foreground"
          >
            <div className="h-full">
              <WorkspaceSidebarBody
                journalNavigation={view === "journal" ? liveJournalNavigation : null}
                view={view}
                userName="Yasir Noori"
                userEmail="yasir@example.com"
                userImage=""
                expanded
                summary={summary}
                onAddMock={() => {
                  setSheetOpen(false);
                  setViewIndex(liveViews.indexOf("ask"));
                }}
                onGoTo={(next) => {
                  setSheetOpen(false);
                  setViewIndex(liveViews.indexOf(next));
                }}
                onShowHelp={() => undefined}
                onNavigate={() => setSheetOpen(false)}
                variant="mobile"
              />
            </div>
          </Sheet>
          <NotificationInbox
            value={notificationItems}
            onValueChange={setNotificationItems}
            open={notificationsOpen}
            onOpenChange={setNotificationsOpen}
            allowMarkUnread={false}
            label="Workspace notifications"
            beforeList={
              <section aria-label="Study attention" className="border-b border-border p-3 text-xs">
                <h3 className="font-medium">Study attention</h3>
                <a href="/my-tasks" className="mt-2 block text-muted-foreground">
                  Revise quadratic equations · Overdue since 16 Dec 2026
                </a>
                <a href="/plans" className="mt-2 block text-muted-foreground">
                  Full mock · 100 questions · Mock scheduled today
                </a>
              </section>
            }
          />
        </section>
      </QueryClientProvider>
    </WorkspaceAskSidebarContext.Provider>
  );
}

function SidebarReview() {
  return (
    <section data-sidebar-review className="mb-8 border-t border-border pt-6">
      <div className="mb-4">
        <h2 className="font-serif text-xl font-semibold">Workspace sidebar</h2>
        <p className="mt-1 max-w-[70ch] text-sm leading-6 text-muted-foreground">
          Floating geometry, calm hierarchy, live counts, study-plan progress, the collapsed rail
          and the shared narrow-layout body.
        </p>
      </div>
      <SidebarLive />
      <div className="flex max-w-full flex-wrap items-start gap-5 overflow-x-auto pb-2">
        <SidebarSurface state={readySummary} theme="graphite" />
        <SidebarSurface state={zeroSummary} theme="terracotta" dark />
        <SidebarSurface state={readySummary} theme="blue" expanded={false} width="3rem" />
        <SidebarSurface state={{ status: "loading", data: null }} theme="lime" />
        <SidebarSurface state={{ status: "unavailable", data: null }} theme="rose" dark />
        <SidebarSurface state={readySummary} theme="violet" variant="mobile" width="16rem" />
      </div>
    </section>
  );
}

const reviewInbox: InboxItem[] = [
  {
    id: "review-1",
    title: "New mock ready to review",
    body: "SSC CGL Tier 2 · accuracy and pace are ready.",
    at: new Date(),
    read: false,
    href: "#",
  },
  {
    id: "review-2",
    title: "Today’s plan has two open items",
    body: "Quant revision · 45 minutes",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 60_000),
    read: false,
  },
  {
    id: "review-3",
    title: "A task is due today",
    body: "English error log · 20 questions",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 3_600_000),
    read: false,
  },
  {
    id: "review-4",
    title: "A target check-in is waiting",
    body: "Reasoning · accuracy target",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 7_200_000),
    read: false,
  },
  {
    id: "review-5",
    title: "Practice streak continues",
    body: "Five days with a completed session.",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 86_400_000),
    read: false,
  },
  {
    id: "review-6",
    title: "Mock saved",
    body: "Weekend practice · 64 attempts",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 90_000_000),
    read: false,
  },
  {
    id: "review-7",
    title: "Study plan updated",
    body: "Two sessions moved to the weekend.",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 172_800_000),
    read: false,
  },
  {
    id: "review-8",
    title: "Revision list refreshed",
    body: "Six deterministic questions added.",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 180_000_000),
    read: false,
  },
  {
    id: "review-9",
    title: "History export finished",
    body: "Your reviewed backup is ready.",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 259_200_000),
    read: false,
  },
  {
    id: "review-10",
    title: "Settings saved",
    body: "Your provider preference changed.",
    at: new Date(new Date("2026-08-04T00:00:00.000Z").getTime() - 300_000_000),
    read: false,
  },
];

function SidebarMotionReview() {
  const [ask, setAsk] = useState(false);
  const view: AppView = ask ? "ask" : "dashboard";
  const panel = ask
    ? {
        view: "ask" as const,
        content: (
          <div className="space-y-2 p-2 text-xs">
            <p className="font-medium text-foreground">Chat history</p>
            <p className="rounded-md bg-primary/10 p-2 text-primary">Mock strategy review</p>
          </div>
        ),
      }
    : null;
  return (
    <div
      data-sidebar-motion-review
      className="mt-5 rounded-[var(--radius-panel)] border border-border bg-card p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-base font-semibold">Sidebar menu transition</h3>
          <p className="text-xs text-muted-foreground">Universal menu ↔ a route-owned menu</p>
        </div>
        <button
          type="button"
          data-sidebar-motion-toggle
          onClick={() => setAsk((current) => !current)}
          className="h-8 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
        >
          Show {ask ? "universal menu" : "Ask menu"}
        </button>
      </div>
      <div className="h-[420px] w-[var(--sidebar-width-expanded)]">
        <QueryClientProvider client={sidebarQueryClient}>
          <WorkspaceAskSidebarContext value={{ panel, setPanel: () => undefined }}>
            <WorkspaceSidebarBody
              view={view}
              userName="Yasir Noori"
              userEmail="yasir@example.com"
              userImage=""
              expanded
              summary={readySummary}
              onAddMock={() => undefined}
              onGoTo={() => undefined}
              onShowHelp={() => undefined}
            />
          </WorkspaceAskSidebarContext>
        </QueryClientProvider>
      </div>
    </div>
  );
}

function InteractionReview() {
  const [items, setItems] = useState(reviewInbox);
  const [prompt, setPrompt] = useState(
    "Review my last three mocks and give me a clear study plan for the next two weeks, with daily practice for weaker subjects.",
  );
  const [tool, setTool] = useState<string | null>("todo");
  const [todoWindow, setTodoWindow] = useState({ date: "", endDate: "" });
  return (
    <section data-interaction-review className="mb-8 border-t border-border pt-6">
      <div className="mb-4">
        <h2 className="font-serif text-xl font-semibold">Notifications and Ask composer</h2>
        <p className="mt-1 max-w-[70ch] text-sm leading-6 text-muted-foreground">
          Synthetic inbox rows, the 9+ unread badge, Read all, swipe actions, the selected-tool
          badge, compact Ask copy, and the themed composer beam.
        </p>
      </div>
      <div
        data-interaction-surface
        data-theme="graphite"
        className="grid min-w-0 gap-5 rounded-[var(--radius-panel)] border border-border bg-background p-4 text-foreground lg:grid-cols-2"
      >
        <div
          data-notification-review
          className="relative min-h-[520px] min-w-0 rounded-[var(--radius-panel)] border border-border bg-popover p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3" data-notification-trigger>
              <NotificationBell count={items.filter((item) => !item.read).length} />
              <div>
                <p className="text-xs font-medium">
                  Unread: {items.filter((item) => !item.read).length}
                </p>
                <p className="text-xs text-muted-foreground">36px trigger · 9+ cap</p>
              </div>
            </div>
            <NotificationInbox
              value={items}
              onValueChange={setItems}
              onRead={async (ids, read) =>
                setItems((current) =>
                  current.map((item) => (ids.includes(item.id) ? { ...item, read } : item)),
                )
              }
              onArchive={async (ids) =>
                setItems((current) => current.filter((item) => !ids.includes(item.id)))
              }
              defaultOpen
              label="Review notifications"
              aria-label="Review notifications"
            />
          </div>
        </div>
        <div
          data-ask-review
          className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-card p-4"
        >
          <p
            data-ask-copy
            className="mb-3 max-w-[52ch] text-ask leading-relaxed text-muted-foreground"
          >
            Ask messages, history, metadata and controls keep a 12px floor at every viewport;
            selected-tool chips stay compact at 8px and headings step up proportionally.
          </p>
          <ThemeStyleProvider>
            {tool === "todo" ? (
              <div className="pb-4" data-todo-schedule-review>
                <TodoSchedulePicker value={todoWindow} onValueChange={setTodoWindow} />
                <output
                  data-todo-schedule-value
                  aria-label="Synthetic planning window"
                  className="mt-2 block text-xs text-muted-foreground"
                >
                  {todoWindow.date
                    ? `${todoWindow.date} – ${todoWindow.endDate}`
                    : "No dates applied"}
                </output>
              </div>
            ) : null}
            <PromptComposer
              value={prompt}
              onValueChange={setPrompt}
              onSubmit={() => undefined}
              placeholder="Ask the agent, / for commands, @ for files"
              placement="center"
              borderBeam
              attachments={<SyntheticAttachment />}
              allowEmpty
              onFilesSelected={tool === "todo" ? undefined : () => undefined}
              expandable
              contextChip={
                tool
                  ? {
                      id: tool,
                      label: tool === "todo" ? "Plan Todo" : "Add Mock",
                      onRemove: () => setTool(null),
                    }
                  : undefined
              }
              commands={[
                {
                  id: "todo",
                  label: "Plan Todo",
                  description: "Add dated todos to an editable review",
                  onSelect: () => setTool("todo"),
                },
                {
                  id: "mock",
                  label: "Add Mock",
                  description: "Prepare an Add Mock draft",
                  onSelect: () => setTool("mock"),
                },
              ]}
            />
          </ThemeStyleProvider>
        </div>
      </div>
      <SidebarMotionReview />
    </section>
  );
}

function Review() {
  const [appearance, setAppearance] = useState("subtle");
  return (
    <main className="mx-auto min-h-svh w-full max-w-[1500px] min-w-0 p-4 sm:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium tracking-[0.08em] text-primary uppercase">
            Synthetic review
          </p>
          <h1 className="font-serif text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            Product UI quality board
          </h1>
          <p className="mt-1 max-w-[68ch] text-sm leading-6 text-muted-foreground">
            Six palettes, both modes, shared controls, gradients, highlights, quotations, technical
            zeros and the cloud viewer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Appearance">
          {["flat", "subtle", "expressive"].map((value) => (
            <Button
              key={value}
              size="sm"
              variant={appearance === value ? "primary" : "outline"}
              onClick={() => {
                setAppearance(value);
                document.documentElement.dataset.appearance = value;
              }}
            >
              {value[0]!.toUpperCase() + value.slice(1)}
            </Button>
          ))}
        </div>
      </header>

      <section className="mb-5 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {palettes.map((theme) => (
          <div key={theme} className="grid min-w-0 gap-4">
            <PaletteSample theme={theme} dark={false} />
            <PaletteSample theme={theme} dark />
          </div>
        ))}
      </section>

      <SidebarReview />

      <InteractionReview />

      <AskGallery />

      <ProductionComposerGallery />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <ViewerSample />
        <TransitionSample />
        <section className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-card p-4">
          <h2 className="mb-2 font-serif text-base font-semibold">Long-form reading</h2>
          <p className="mb-3 max-w-[58ch] text-sm leading-6 text-pretty">
            A calm, readable surface uses the same design system at phone and desktop widths.
            Decorative layers fade as one isolated group while text stays crisp and keyboard focus
            remains visible.
          </p>
          <Blockquote className="mb-4 text-base leading-7">
            The work is complete when the rules survive real content, narrow screens and long action
            labels.
          </Blockquote>
          <div className="fade-group flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] bg-primary/10 p-3">
            <Button compactLabel="Resume">Resume today’s study plan</Button>
            <Button variant="ghost" compactLabel="Later">
              Remind me later today
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Review />);
