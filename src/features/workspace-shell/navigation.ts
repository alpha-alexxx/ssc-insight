import type { IconName } from "@/components/ui/icon";
import { istTodayIso } from "@/features/study-plan/view-model";

/**
 * The workspace route registry — one list, three derivations.
 *
 * Everything that needs to know "which views exist" reads this module:
 *
 *  - `AppView` is derived from `VIEW_PATH`, so a view cannot exist without an
 *    address. The previous shape (a hand-written union plus a separate
 *    `Record<string, AppView>` lookup) made a missing path a *non*-error: the
 *    resolver fell through to the dashboard and rendered the wrong surface.
 *  - `PATH_VIEW` is the inverse map, built from the same object rather than
 *    restated.
 *  - `viewForPathname` owns the one dynamic case (`/plan/...`).
 *
 * Kept free of React and of any component import so `tests/routes.test.ts` can
 * assert the registry without loading the shell's CSS modules.
 */

export const VIEW_PATH = {
  journal: "/journal",
  dashboard: "/dashboard",
  calendar: "/calendar",
  plans: "/plans",
  tasks: "/my-tasks",
  plan: "/plan",
  history: "/history",
  compare: "/compare",
  performance: "/performance",
  add: "/add",
  ask: "/ask",
  storage: "/storage",
  errorLog: "/error-log",
  status: "/status",
  trash: "/trash",
  settings: "/settings",
} as const;

export type AppView = keyof typeof VIEW_PATH;

/** Address for a view. Identical to `VIEW_PATH`, kept as the older name. */
export const VIEW_HREF: Record<AppView, `/${string}`> = VIEW_PATH;

/** Path → view. Unknown paths are absent here; the resolver owns the fallback. */
export const PATH_VIEW: Record<string, AppView> = Object.fromEntries(
  Object.entries(VIEW_PATH).map(([view, path]) => [path, view]),
) as Record<string, AppView>;

/** Every routable view, in registry order. */
export const APP_VIEWS = Object.keys(VIEW_PATH) as AppView[];

/**
 * Resolve a pathname to its view.
 *
 * `/plan` and `/plan/<date>` and `/plan/week/<date>` all belong to the plan
 * view. The bare `/plan` renders the day view for a moment while the shell
 * rewrites the URL to `/plan/<today>`; treating it as the dashboard would
 * flash the wrong surface first.
 */
export function viewForPathname(pathname: string): AppView {
  if (pathname === "/plan" || pathname.startsWith("/plan/")) return "plan";
  return PATH_VIEW[pathname] ?? "dashboard";
}

/**
 * Views that stay open to an account with no exam tier enabled. Everything else
 * is scoped to a paper, so the shell asks for one first. These are not: Settings
 * is where the scope is chosen, Journal and Storage hold the account's own
 * content, and Trash, Error log and API status are account-level recovery and
 * diagnostics.
 */
const SCOPE_FREE_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  "journal",
  "storage",
  "settings",
  "trash",
  "errorLog",
  "status",
]);

export function viewNeedsExamScope(view: AppView): boolean {
  return !SCOPE_FREE_VIEWS.has(view);
}

/** Plan-day route for "today" (IST) — computed per render, not at module load. */
export function planHref(dateIso?: string): `/${string}` {
  return `/plan/${dateIso ?? istTodayIso()}`;
}

/** Label and icon contract for every routable workspace view. */
export const VIEW_META: Record<AppView, { label: string; icon: IconName }> = {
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
