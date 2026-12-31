/**
 * The API route catalogue — every `src/app/api/**\/route.ts` module, declared
 * once, ranked by risk.
 *
 * This is the single source of truth the status panel sweeps. It is *declared*
 * rather than discovered at runtime because a runtime scan cannot run inside a
 * deployed bundle, and because the declarations are the contract: a file with no
 * entry here is an endpoint nobody is checking. `tests/api-status-catalog.test.ts`
 * walks the filesystem and fails when the two disagree in either direction, so
 * the list can never quietly drift from the code it describes.
 *
 * Client-safe on purpose (no `server-only`, no Prisma): the panel's client
 * components import it for the risk ranking, the probe plan and the copy.
 */

import type { RiskFactor } from "@/features/status/risk";
import { riskScore, riskTier, type RiskTier } from "@/features/status/risk";

export const API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type ApiMethod = (typeof API_METHODS)[number];

/**
 * How a sweep exercises the route. Every kind is side-effect free by
 * construction — see the note on each.
 */
export type ApiProbe =
  /**
   * A real request to the route with the caller's session. Only ever a GET or
   * HEAD, so nothing is written. `expect` lists the statuses that prove the
   * route worked; `skip` lists statuses that mean "this deployment does not
   * enable the feature" (reported `skipped`, never `failed`).
   */
  | { kind: "live"; expect: number[]; skip?: number[] }
  /**
   * A request whose method the route does NOT export. Next answers
   * `405 Method Not Allowed` before the handler is reached, which proves the
   * module is mounted and its method surface is exactly what is declared here,
   * without executing a line of it.
   */
  | { kind: "method" }
  /**
   * An anonymous request. `requireUser()` (or the cron secret check) throws
   * before the handler body runs, so the auth gate is asserted for real on a
   * route whose GET would otherwise be expensive to observe — `/api/backup`
   * serialises the whole account.
   */
  | { kind: "auth-gate"; method: ApiMethod; expect: number[]; skip?: number[] }
  /**
   * The panel's own sweep endpoint. It is catalogued — so the inventory stays
   * complete and it still carries a risk score — but it is never probed: a
   * health endpoint calling itself would recurse, and a check that reports on
   * itself is not a check. The row says exactly that.
   */
  | { kind: "self" };

export type ApiSurface = "core" | "writes" | "ai" | "storage" | "cron" | "auth" | "mcp";

export const API_SURFACE_LABEL: Record<ApiSurface, string> = {
  core: "Core reads",
  writes: "Writes",
  ai: "AI",
  storage: "Cloud storage",
  cron: "Background jobs",
  auth: "Auth & edge",
  mcp: "MCP & connections",
};

export const API_SURFACE_ORDER: ApiSurface[] = [
  "core",
  "writes",
  "ai",
  "storage",
  "cron",
  "auth",
  "mcp",
];

export interface ApiRouteSpec {
  /** Stable identity: "<METHOD> <path>". Also the persisted history key. */
  key: string;
  /** The route's real, Next-form path — dynamic segments included. */
  path: string;
  /** Where the sweep actually calls it (dynamic segments substituted). */
  probePath?: string;
  /** Query string appended to a live probe. */
  probeQuery?: string;
  methods: ApiMethod[];
  probe: ApiProbe;
  /** "secret" means the route is public but gated by `CRON_SECRET`. */
  auth: "session" | "public" | "secret";
  surface: ApiSurface;
  factors: RiskFactor[];
  /** One line of plain-language purpose, shown in the row's detail. */
  note: string;
}

/**
 * Synthetic segment for a live probe against a `[id]` route.
 *
 * It is deliberately not a valid UUID: the API validates the id and answers
 * `400`/`404`, which is exactly the proof wanted — the route mounted, its auth
 * and validation ran, and no record was touched (foreign and nonexistent ids
 * are the same 404 by design).
 */
const ABSENT_ID = "ssc-status-probe";

/** 400 or 404 both prove the guard ran on an id-shaped route. */
const REFUSED_ID = [400, 404];

const SPECS: ApiRouteSpec[] = [
  {
    key: "GET /api/journal",
    path: "/api/journal",
    methods: ["GET", "PUT", "DELETE"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "destructive", "core-read"],
    note: "Encrypted private journal and wellbeing summaries. No body is sent by the probe.",
  },
  {
    key: "POST /api/journal/question",
    path: "/api/journal/question",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "core",
    factors: ["mutating", "core-read"],
    note: "Legacy library-question lookup; no journal content is sent to AI.",
  },
  {
    key: "GET /api/journal/capsules",
    path: "/api/journal/capsules",
    methods: ["GET", "POST", "PUT", "DELETE"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "session",
    surface: "writes",
    factors: ["mutating", "destructive"],
    note: "Lists letter metadata, seals independent letters, explicitly opens due letters, or moves a letter to Trash.",
  },
  {
    key: "GET /api/journal/collections",
    path: "/api/journal/collections",
    methods: ["GET", "POST", "PATCH"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "core-read"],
    note: "Private collection names, colors, and archive state.",
  },
  {
    key: "PUT /api/journal/checkin",
    path: "/api/journal/checkin",
    methods: ["PUT"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating"],
    note: "Versioned encrypted daily check-in shared across journal collections.",
  },
  {
    key: "GET /api/journal/timeline",
    path: "/api/journal/timeline",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["core-read"],
    note: "Bounded private journal search; never indexes plaintext or joins workspace search.",
  },
  {
    key: "GET /api/journal/prompts",
    path: "/api/journal/prompts",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["core-read"],
    note: "Browse reviewed reflection prompts without AI or personal context.",
  },
  {
    key: "POST /api/journal/reset",
    path: "/api/journal/reset",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating", "destructive"],
    note: "Dry-run by default; explicit execution clears only the verified account's journal records.",
  },
  // ── Auth & edge ──────────────────────────────────────────────────────────
  {
    key: "ANY /api/[...path]",
    path: "/api/[...path]",
    probePath: "/api/ssc-status-probe-unknown",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    probe: { kind: "live", expect: [404] },
    auth: "public",
    surface: "auth",
    factors: ["public"],
    note: "Catch-all so an unknown /api path answers the JSON envelope, never an HTML 404 page.",
  },
  {
    key: "GET /api/auth/[...path]",
    path: "/api/auth/[...path]",
    probePath: "/api/auth/get-session",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    probe: { kind: "live", expect: [200] },
    auth: "public",
    surface: "auth",
    factors: ["mutating", "external-dependency", "fanout"],
    note: "Same-origin proxy to the hosted Neon Auth service (sign-in, sessions, TOTP).",
  },
  {
    key: "GET /api/health",
    path: "/api/health",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "public",
    surface: "auth",
    factors: ["public"],
    note: "Public liveness check; `?deep=1` also pings the database and the env contract.",
  },
  {
    key: "GET /api/status/check",
    path: "/api/status/check",
    methods: ["GET"],
    probe: { kind: "self" },
    auth: "session",
    surface: "auth",
    factors: ["core-read"],
    note: "Sweeps every catalogued route and stores the day's aggregate. Not probed by itself.",
  },
  {
    key: "GET /api/status/history",
    path: "/api/status/history",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "auth",
    factors: [],
    note: "The ninety-day uptime history and the open API incidents behind it.",
  },

  // ── Background jobs ──────────────────────────────────────────────────────
  {
    key: "GET /api/cron/error-log-cleanup",
    path: "/api/cron/error-log-cleanup",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "secret",
    surface: "cron",
    factors: ["privileged", "destructive"],
    note: "Purges resolved error groups older than the retention window.",
  },
  {
    key: "GET /api/cron/storage-cleanup",
    path: "/api/cron/storage-cleanup",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "secret",
    surface: "cron",
    factors: ["privileged", "destructive"],
    note: "The only job that deletes cloud file rows AND their bucket objects.",
  },
  {
    key: "GET /api/cron/trash-cleanup",
    path: "/api/cron/trash-cleanup",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "secret",
    surface: "cron",
    factors: ["privileged", "destructive"],
    note: "Reclaims the storage behind expired Trash rows in bounded batches.",
  },

  // ── AI ───────────────────────────────────────────────────────────────────
  {
    key: "POST /api/ai/chat",
    path: "/api/ai/chat",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Streams an answer as NDJSON; bills the shared or personal provider key.",
  },
  {
    key: "POST /api/ai/coach",
    path: "/api/ai/coach",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "One measured observation expanded into a paragraph.",
  },
  {
    key: "POST /api/ai/extract",
    path: "/api/ai/extract",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Reads a pasted or photographed report into an editable draft.",
  },
  {
    key: "POST /api/ai/analyse",
    path: "/api/ai/analyse",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Explains a selected mock window's forecast and weak areas; never writes.",
  },
  {
    key: "GET /api/ai/knowledge",
    path: "/api/ai/knowledge",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "ai",
    factors: ["mutating", "external-dependency"],
    note: "Owner-scoped knowledge sources: opt-in document indexing status and removal only; never journal or notes.",
  },
  {
    key: "POST /api/ai/models",
    path: "/api/ai/models",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["external-dependency"],
    note: "Lists the models a configured provider endpoint exposes.",
  },
  {
    key: "POST /api/ai/document-text",
    path: "/api/ai/document-text",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["external-dependency"],
    note: "Reads bounded, untrusted text from one owner-scoped cloud document.",
  },
  {
    key: "POST /api/ai/plan-import",
    path: "/api/ai/plan-import",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Reads a filled JSON/CSV/XLSX schedule template locally (no model call) or parses a document with AI into a normalised, uncommitted draft.",
  },
  {
    key: "POST /api/ai/rewrite",
    path: "/api/ai/rewrite",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Rewrites one selected passage of a settled answer.",
  },
  {
    key: "PUT /api/ai/settings",
    path: "/api/ai/settings",
    methods: ["DELETE", "GET", "PUT"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "ai",
    factors: ["mutating", "external-dependency"],
    note: "The per-user provider credential (encrypted), never returned in plaintext.",
  },
  {
    key: "GET /api/ai/status",
    path: "/api/ai/status",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "ai",
    factors: ["external-dependency"],
    note: "Whether AI is configured, and today's usage against the caps.",
  },
  {
    key: "POST /api/ai/test",
    path: "/api/ai/test",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Probes the saved credential with one completion and one stream.",
  },
  {
    key: "POST /api/ai/todos",
    path: "/api/ai/todos",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["billable", "external-dependency"],
    note: "Proposes tasks as a reviewable draft; the model never writes.",
  },
  {
    key: "GET /api/ai/usage",
    path: "/api/ai/usage",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "ai",
    factors: [],
    note: "Recent rows from the AI usage ledger.",
  },

  // ── Core reads ───────────────────────────────────────────────────────────
  {
    key: "GET /api/analytics",
    path: "/api/analytics",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["core-read", "fanout"],
    note: "The dashboard payload: four analytical scopes over the saved attempts.",
  },
  {
    key: "GET /api/exams",
    path: "/api/exams",
    methods: ["GET", "POST", "PUT", "DELETE"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "fanout"],
    note: "The exam catalog plus the user's own custom exams (marks targets derive from it).",
  },
  {
    key: "GET /api/appearance",
    path: "/api/appearance",
    methods: ["GET", "PUT"],
    probe: { kind: "live", expect: [200], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "core-read"],
    note: "The account's palette, surface, density and color mode (null before the first save).",
  },
  {
    key: "GET /api/settings",
    path: "/api/settings",
    methods: ["GET", "PATCH", "PUT"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "core-read", "fanout"],
    note: "Active exam, tier scope, the three target systems and preferences.",
  },
  {
    key: "GET /api/plan",
    path: "/api/plan",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["core-read", "fanout"],
    note: "The 50-day plan merged with this account's progress.",
  },
  {
    key: "GET /api/search",
    path: "/api/search",
    probeQuery: "q=probe",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["core-read", "fanout"],
    note: "Keyset-paginated search across attempts, tasks, groups and the plan.",
  },
  {
    key: "GET /api/notifications",
    path: "/api/notifications",
    methods: ["GET", "PATCH"],
    probe: { kind: "live", expect: [200], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["core-read", "mutating"],
    note: "Private notification center: current study attention, 90-day workspace activity, and read or dismissal actions.",
  },
  {
    key: "GET /api/workspace/sidebar-summary",
    path: "/api/workspace/sidebar-summary",
    methods: ["GET"],
    probe: { kind: "live", expect: [200], skip: [503] },
    auth: "session",
    surface: "core",
    factors: ["core-read"],
    note: "Private counts-only metadata for the workspace sidebar: saved mocks, open tasks, schedules and study-plan progress.",
  },
  {
    key: "GET /api/tasks",
    path: "/api/tasks",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating", "core-read"],
    note: "Personal tasks and their groups.",
  },
  {
    key: "GET /api/todos",
    path: "/api/todos",
    methods: ["DELETE", "GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating"],
    note: "The shell-lifetime todo list.",
  },
  {
    key: "GET /api/todos/calendar",
    path: "/api/todos/calendar",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: [],
    note: "Per-date pending and completed counts over at most 42 days.",
  },
  {
    key: "GET /api/todos/stats",
    path: "/api/todos/stats",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: [],
    note: "Completion counts for the tasks workspace.",
  },
  {
    key: "GET /api/error-log",
    path: "/api/error-log",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating"],
    note: "The grouped error ledger — the account-scoped sink behind this panel's incidents.",
  },
  {
    key: "GET /api/error-log/stats",
    path: "/api/error-log/stats",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: [],
    note: "Headline counts for the error monitor.",
  },
  {
    key: "GET /api/error-log/[id]",
    path: "/api/error-log/[id]",
    probePath: `/api/error-log/${ABSENT_ID}`,
    methods: ["DELETE", "GET", "PATCH"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "core",
    factors: ["mutating"],
    note: "One error group: read, resolve, or delete it.",
  },
  {
    key: "GET /api/todos/[id]",
    path: "/api/todos/[id]",
    probePath: `/api/todos/${ABSENT_ID}`,
    methods: ["DELETE", "PATCH"],
    probe: { kind: "method" },
    auth: "session",
    surface: "core",
    factors: ["destructive", "mutating"],
    note: "Update or delete one todo (deleting runs the reopen cascade).",
  },
  {
    key: "DELETE /api/tasks/[id]",
    path: "/api/tasks/[id]",
    probePath: `/api/tasks/${ABSENT_ID}`,
    methods: ["DELETE", "PUT"],
    probe: { kind: "method" },
    auth: "session",
    surface: "core",
    factors: ["destructive", "mutating"],
    note: "Update or delete one personal task.",
  },
  {
    key: "GET /api/todos/groups",
    path: "/api/todos/groups",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "core",
    factors: ["mutating"],
    note: "Todo groups and their ordering.",
  },
  {
    key: "DELETE /api/todos/groups/[id]",
    path: "/api/todos/groups/[id]",
    probePath: `/api/todos/groups/${ABSENT_ID}`,
    methods: ["DELETE", "PATCH"],
    probe: { kind: "method" },
    auth: "session",
    surface: "core",
    factors: ["destructive", "mutating"],
    note: "Rename or delete one todo group.",
  },

  // ── Writes ───────────────────────────────────────────────────────────────
  {
    key: "GET /api/mock-attempts",
    path: "/api/mock-attempts",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "writes",
    factors: ["mutating", "core-read"],
    note: "Saved attempts; POST is the only path that creates one.",
  },
  {
    key: "GET /api/mock-attempts/[id]",
    path: "/api/mock-attempts/[id]",
    probePath: `/api/mock-attempts/${ABSENT_ID}`,
    methods: ["DELETE", "GET", "PUT"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "Read, replace or delete one attempt and cascade its subject rows.",
  },
  {
    key: "GET /api/backup",
    path: "/api/backup",
    methods: ["GET", "POST"],
    // Anonymous callers are refused by the route (401) or bounced to the sign-in
    // page by the proxy (307) — both prove the gate holds before the handler.
    probe: { kind: "auth-gate", method: "GET", expect: [401, 403, 307] },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "Streams the account export; POST imports one, optionally replacing every attempt.",
  },
  {
    key: "GET /api/plans",
    path: "/api/plans",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "writes",
    factors: ["mutating"],
    note: "The user's own custom schedules.",
  },
  {
    key: "GET /api/plans/[id]",
    path: "/api/plans/[id]",
    probePath: `/api/plans/${ABSENT_ID}`,
    methods: ["DELETE", "GET", "PATCH"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "One custom schedule, its rows, and its soft delete.",
  },
  {
    key: "POST /api/plans/[id]/items",
    path: "/api/plans/[id]/items",
    probePath: `/api/plans/${ABSENT_ID}/items`,
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating"],
    note: "Append dated rows to a schedule.",
  },
  {
    key: "PATCH /api/plans/[id]/items/[itemId]",
    path: "/api/plans/[id]/items/[itemId]",
    probePath: `/api/plans/${ABSENT_ID}/items/${ABSENT_ID}`,
    methods: ["DELETE", "PATCH"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "Edit or remove one schedule row.",
  },
  {
    key: "POST /api/plan/progress",
    path: "/api/plan/progress",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating", "core-read"],
    note: "The plan's completion, checklist, revision and note mutations.",
  },
  {
    key: "POST /api/todos/apply",
    path: "/api/todos/apply",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating"],
    note: "Commits a reviewed AI todo proposal.",
  },
  {
    key: "GET /api/trash",
    path: "/api/trash",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "writes",
    factors: [],
    note: "The Trash ledger.",
  },
  {
    key: "GET /api/trash/[kind]/[id]",
    path: "/api/trash/[kind]/[id]",
    probePath: `/api/trash/mock/${ABSENT_ID}`,
    methods: ["GET"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "writes",
    factors: [],
    note: "One trashed record by kind and id.",
  },
  {
    key: "POST /api/trash/restore",
    path: "/api/trash/restore",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["mutating"],
    note: "Restores trashed records.",
  },
  {
    key: "POST /api/trash/empty",
    path: "/api/trash/empty",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "Permanently empties Trash.",
  },
  {
    key: "POST /api/trash/purge",
    path: "/api/trash/purge",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "writes",
    factors: ["destructive", "mutating"],
    note: "Permanently discards named trashed records.",
  },

  // ── Cloud storage ────────────────────────────────────────────────────────
  {
    key: "GET /api/files",
    path: "/api/files",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200], skip: [503] },
    auth: "session",
    surface: "storage",
    factors: ["mutating", "external-dependency"],
    note: "The file index for a folder, plus the proxied upload for small files.",
  },
  {
    key: "DELETE /api/files/[id]",
    path: "/api/files/[id]",
    probePath: `/api/files/${ABSENT_ID}`,
    methods: ["DELETE", "PATCH"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["destructive", "mutating", "external-dependency"],
    note: "Rename, move to a folder, or trash one cloud file.",
  },
  {
    key: "POST /api/files/presign",
    path: "/api/files/presign",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["mutating", "external-dependency"],
    note: "Reserves quota and issues a server-chosen key for a direct upload.",
  },
  {
    key: "POST /api/files/complete",
    path: "/api/files/complete",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["mutating", "external-dependency"],
    note: "Confirms a direct upload: heads the object, checks the size and key prefix.",
  },
  {
    key: "POST /api/files/move",
    path: "/api/files/move",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["mutating", "external-dependency"],
    note: "Bulk move of up to 200 files in one UPDATE.",
  },
  {
    key: "POST /api/files/delete",
    path: "/api/files/delete",
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["destructive", "mutating", "external-dependency"],
    note: "Bulk trash of cloud files.",
  },
  {
    key: "GET /api/folders",
    path: "/api/folders",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200], skip: [503] },
    auth: "session",
    surface: "storage",
    factors: ["mutating", "external-dependency"],
    note: "The virtual folder tree.",
  },
  {
    key: "DELETE /api/folders/[id]",
    path: "/api/folders/[id]",
    probePath: `/api/folders/${ABSENT_ID}`,
    methods: ["DELETE", "PATCH"],
    probe: { kind: "method" },
    auth: "session",
    surface: "storage",
    factors: ["destructive", "mutating", "external-dependency"],
    note: "Rename, move, or delete a folder and everything under it.",
  },
  {
    key: "GET /api/share",
    path: "/api/share",
    methods: ["GET", "POST", "DELETE"],
    // Exports GET, so a `method` probe would run the handler. The auth gate is
    // the honest check: an anonymous caller is refused before any share is read.
    probe: { kind: "auth-gate", method: "GET", expect: [401, 403, 307] },
    auth: "session",
    surface: "storage",
    // Not destructive: revoking a link never touches the file itself.
    factors: ["mutating", "external-dependency"],
    note: "A file's public link: read the current one, mint a fresh token (which invalidates the previous address), or revoke it.",
  },
  {
    key: "GET /api/public/share/[token]",
    path: "/api/public/share/[token]",
    probePath: `/api/public/share/${ABSENT_ID}`,
    methods: ["GET"],
    // Genuinely probeable without a session: this is the one prefix the proxy
    // classifies public, so the sweep exercises the real handler. A refused
    // token is the proof — the route mounted, validated it, and answered its own
    // 404 without reading a file. Missing, revoked, expired and trashed all
    // collapse to that one answer, so nothing is disclosed.
    probe: { kind: "live", expect: REFUSED_ID, skip: [503] },
    auth: "public",
    surface: "storage",
    factors: ["external-dependency", "public"],
    note: "The public half of a share link — the only unauthenticated route that answers with file metadata, and then only a short-lived signed GET.",
  },
  {
    key: "GET /api/storage/status",
    path: "/api/storage/status",
    methods: ["GET"],
    // Session-guarded like every other private API: an anonymous GET is bounced
    // to /sign-in by the proxy (307) before the handler exists on the stack, so
    // the honest probe is the auth gate, not a live call.
    probe: { kind: "auth-gate", method: "GET", expect: [401, 403, 307] },
    auth: "session",
    surface: "storage",
    // Unconfigured storage still answers 200 with its own honest state, so a
    // probe that refuses it for that reason would hide a genuine 5xx.
    factors: ["external-dependency"],
    note: "The /storage connection indicator: one signed HEAD against the bucket, read live and never cached.",
  },

  // ── MCP & connections ───────────────────────────────────────────────────
  {
    key: "POST /api/mcp",
    path: "/api/mcp",
    methods: ["POST"],
    // The route exports POST only, so every other method answers Next's own
    // 405 before the handler runs. That proves the module is mounted and its
    // method surface is exact without issuing a call that reads or writes.
    probe: { kind: "method" },
    auth: "public",
    surface: "mcp",
    factors: ["mutating", "public", "privileged"],
    note: "Remote MCP endpoint (stateless Streamable HTTP). A personal bearer token is the only credential; reads and confirmed writes for this account.",
  },
  {
    key: "GET /api/connections",
    path: "/api/connections",
    methods: ["GET", "POST"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "mcp",
    factors: ["mutating"],
    note: "Lists this account's MCP tokens (name, scope, last four characters) and mints a new one, whose secret is returned once.",
  },
  {
    key: "DELETE /api/connections/[id]",
    path: "/api/connections/[id]",
    probePath: "/api/connections/ssc-status-probe",
    methods: ["DELETE"],
    probe: { kind: "method" },
    auth: "session",
    surface: "mcp",
    factors: ["mutating"],
    note: "Revokes one MCP token. The row is kept (soft revoke) so an audit line written against it still resolves.",
  },

  // ── Background AI runs ───────────────────────────────────────────────────
  {
    key: "GET /api/ai/runs",
    path: "/api/ai/runs",
    methods: ["GET"],
    probe: { kind: "live", expect: [200] },
    auth: "session",
    surface: "ai",
    factors: ["core-read"],
    note: "Owner-scoped active and recent background AI run summaries shown as history rows.",
  },
  {
    key: "GET /api/ai/runs/[id]",
    path: "/api/ai/runs/[id]",
    probePath: `/api/ai/runs/${ABSENT_ID}`,
    methods: ["GET"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "ai",
    factors: ["core-read"],
    note: "Owner-scoped status and bounded final result of one background AI run.",
  },
  {
    key: "GET /api/ai/runs/[id]/stream",
    path: "/api/ai/runs/[id]/stream",
    probePath: `/api/ai/runs/${ABSENT_ID}/stream`,
    methods: ["GET"],
    probe: { kind: "live", expect: REFUSED_ID },
    auth: "session",
    surface: "ai",
    factors: ["core-read", "external-dependency"],
    note: "Reconnectable NDJSON stream over the durable workflow stream; disconnect never cancels the run.",
  },
  {
    key: "POST /api/ai/runs/[id]/cancel",
    path: "/api/ai/runs/[id]/cancel",
    probePath: `/api/ai/runs/${ABSENT_ID}/cancel`,
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["mutating"],
    note: "Explicitly cancels one owner-scoped background AI run and settles its pending usage.",
  },
  {
    key: "POST /api/ai/runs/[id]/claim",
    path: "/api/ai/runs/[id]/claim",
    probePath: `/api/ai/runs/${ABSENT_ID}/claim`,
    methods: ["POST"],
    probe: { kind: "method" },
    auth: "session",
    surface: "ai",
    factors: ["mutating"],
    note: "Clears a bounded stored run result after the client merged it into device-local state.",
  },
  {
    key: "GET /api/cron/ai-run-cleanup",
    path: "/api/cron/ai-run-cleanup",
    methods: ["GET"],
    probe: { kind: "auth-gate", method: "GET", expect: [401], skip: [503] },
    auth: "secret",
    surface: "cron",
    factors: ["privileged", "destructive"],
    note: "Expires stale background AI runs, releases pending usage and deletes results past 24 hours.",
  },
];

/**
 * The catalogue, ranked highest risk first.
 *
 * Ties break on the route key so the order is total and stable: a panel whose
 * row order shuffles between two identical scores is a panel you cannot scan.
 */
export const API_ROUTE_SPECS: readonly ApiRouteSpec[] = [...SPECS].sort(
  (a, b) => riskScore(b.factors) - riskScore(a.factors) || a.key.localeCompare(b.key),
);

/** Every spec carrying its derived score and tier, in display order. */
export interface RankedApiRoute extends ApiRouteSpec {
  score: number;
  tier: RiskTier;
}

export const RANKED_API_ROUTES: readonly RankedApiRoute[] = API_ROUTE_SPECS.map((spec) => {
  const score = riskScore(spec.factors);
  return { ...spec, score, tier: riskTier(score) };
});

/** Routes grouped for the uptime bars, in `API_SURFACE_ORDER`. */
export const API_SURFACES: { surface: ApiSurface; label: string; routes: RankedApiRoute[] }[] =
  API_SURFACE_ORDER.map((surface) => ({
    surface,
    label: API_SURFACE_LABEL[surface],
    routes: RANKED_API_ROUTES.filter((spec) => spec.surface === surface),
  })).filter((group) => group.routes.length > 0);

/** How many routes each probe kind covers — the panel's honesty line. */
export function probeKindCounts(): Record<ApiProbe["kind"], number> {
  const counts = { live: 0, method: 0, "auth-gate": 0, self: 0 };
  for (const spec of RANKED_API_ROUTES) counts[spec.probe.kind] += 1;
  return counts;
}

/**
 * The statuses that prove a route works.
 *
 * A `method` probe has exactly one acceptable answer — Next's own `405` — and
 * a `self` probe is never issued, so it expects nothing.
 */
export function expectedStatuses(spec: ApiRouteSpec): number[] {
  if (spec.probe.kind === "method") return [405];
  if (spec.probe.kind === "self") return [];
  return spec.probe.expect;
}

/** Statuses that mean "this deployment does not enable the feature". */
export function skipStatuses(spec: ApiRouteSpec): number[] {
  if (spec.probe.kind === "live" || spec.probe.kind === "auth-gate") {
    return spec.probe.skip ?? [];
  }
  return [];
}
