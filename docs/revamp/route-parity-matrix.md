# Route-Parity Matrix

> Source of truth for all routing work in the revamp. Every row must keep its URL, protection level, and behavior unless a documented change is approved. Verified against `main` @ `13f6377`; M/E columns refreshed after the P8 metadata pass (@ `4c53d47`).
>
> **Update (2027-01-01):** the Better Auth migration replaced the Neon Auth
> proxy with the local auth handler `/api/auth/[...all]`; current API counts
> and contracts live in [docs/architecture/api-contracts.md](../architecture/api-contracts.md).
> Other cells remain the recorded revamp baseline.
> L = has `loading.tsx` · E = has `error.tsx` · NF = has `not-found.tsx` · M = exports metadata

## Pages (24)

| #   | URL                 | Protection                        | L             | E                    | NF  | M                  | Notes / behavior to preserve                                     |
| --- | ------------------- | --------------------------------- | ------------- | -------------------- | --- | ------------------ | ---------------------------------------------------------------- |
| 1   | `/`                 | public (signed-in → `/dashboard`) | Suspense      | root boundary        | —   | static             | Landing + sole sign-in surface; reads `?error=`; `force-dynamic` |
| 2   | `/maintenance`      | public                            | — (by design) | — (by design)        | —   | static, noindex    | Paints with DB down; parses `?retryAfter`                        |
| 3   | `/sign-in`          | public (signed-in → `/dashboard`) | ✅            | ✅                   | —   | static             | Better Auth sign-in route (local `/api/auth` handler)            |
| 4   | `/sign-up`          | public (signed-in → `/dashboard`) | ✅            | ✅                   | —   | static             |                                                                  |
| 5   | `/forgot-password`  | public (signed-in → `/dashboard`) | ✅            | ✅                   | —   | static             | `?email=` hand-off                                               |
| 6   | `/s/[token]`        | public, token-gated               | ✅            | ✅ (unexpected only) | —   | `generateMetadata` | Shared-file viewer; `robots: noindex`                            |
| 7   | `/dashboard`        | workspace                         | ✅            | ✅                   | —   | static             | Prefetches plan + analytics + attempts                           |
| 8   | `/journal`          | workspace                         | ✅            | ✅                   | —   | static             | `?date&collection&view`                                          |
| 9   | `/calendar`         | workspace                         | ✅            | ✅                   | —   | static             | Unified month ledger                                             |
| 10  | `/plans`            | workspace                         | ✅            | ✅                   | —   | static             | Custom schedules                                                 |
| 11  | `/my-tasks`         | workspace                         | ✅            | ✅                   | —   | static             | `VIEW_PATH.tasks` → `/my-tasks`                                  |
| 12  | `/plan`             | workspace                         | —             | —                    | —   | static             | Pure server redirect → `/plan/<today IST>`                       |
| 13  | `/plan/[date]`      | workspace                         | ✅            | ✅                   | ✅  | —                  | ISO date validation                                              |
| 14  | `/plan/week/[date]` | workspace                         | ✅            | ✅                   | ✅  | —                  |                                                                  |
| 15  | `/history`          | workspace                         | ✅            | ✅                   | —   | static             | Server-paged                                                     |
| 16  | `/compare`          | workspace                         | ✅            | ✅                   | —   | static             | `?ids=` max 4                                                    |
| 17  | `/performance`      | workspace                         | ✅            | ✅                   | —   | static             | `?scope=`, legacy `?view=`                                       |
| 18  | `/add`              | workspace                         | ✅            | ✅                   | —   | static             | `?id=` edit mode                                                 |
| 19  | `/ask`              | workspace                         | ✅            | ✅                   | —   | static             | `viewport.interactiveWidget`; no server data read                |
| 20  | `/storage`          | workspace                         | ✅            | ✅                   | —   | static             | Foreign folder id → root, not 404                                |
| 21  | `/error-log`        | workspace                         | ✅            | ✅                   | —   | static             | URL filters                                                      |
| 22  | `/status`           | workspace                         | ✅            | ✅                   | —   | static             | History prefetched; live sweep client-side                       |
| 23  | `/trash`            | workspace                         | ✅            | ✅                   | —   | static             | 15-day window                                                    |
| 24  | `/settings`         | workspace                         | ✅            | ✅                   | —   | static             | `?section=` server-resolved; 401 → `/sign-in` (fixed in revamp)  |

Global: `not-found.tsx` at root (live search + popular links). `(workspace)/layout.tsx` guards all of 7–24 (401 → `/sign-in`).

## API handlers (72)

| Group                    | Endpoints                                                                                                                                                                                  | Auth                                   | Handler style                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ----------------------------------------------------- |
| System                   | `health` (public, `?deep=1`), `mcp` (bearer token, POST), `[...path]` 404 catch-all (public)                                                                                               | mixed                                  | custom + defineRoute                                  |
| Auth                     | `auth/[...all]` (local Better Auth GET/POST handler; was the Neon Auth proxy)                                                                                                              | public                                 | custom                                                |
| Attempts                 | `mock-attempts`, `mock-attempts/[id]`                                                                                                                                                      | session                                | defineRoute                                           |
| Tasks                    | `tasks`, `tasks/[id]`, `todos`, `todos/[id]`, `todos/apply`, `todos/calendar`, `todos/groups`, `todos/groups/[id]`, `todos/stats`                                                          | session                                | defineRoute (todos validate 1 layer deep — audit #11) |
| Plan                     | `plan`, `plan/progress`, `plans`, `plans/[id]`, `plans/[id]/items`, `plans/[id]/items/[itemId]`                                                                                            | session                                | defineRoute                                           |
| Exam                     | `exams`                                                                                                                                                                                    | session                                | defineRoute                                           |
| Settings                 | `settings`                                                                                                                                                                                 | session                                | defineRoute                                           |
| Search                   | `search`                                                                                                                                                                                   | session                                | defineRoute                                           |
| Backup                   | `backup`                                                                                                                                                                                   | session                                | defineRoute                                           |
| Connections (MCP tokens) | `connections`, `connections/[id]`                                                                                                                                                          | session                                | defineRoute                                           |
| Journal                  | `journal`, `journal/capsules`, `journal/checkin`, `journal/collections`, `journal/prompts`, `journal/question`, `journal/reset`, `journal/timeline`                                        | session                                | defineRoute                                           |
| Trash                    | `trash`, `trash/[kind]/[id]`, `trash/empty`, `trash/purge`, `trash/restore`                                                                                                                | session                                | defineRoute                                           |
| Files/storage            | `files`, `files/presign`, `files/complete`, `files/delete`, `files/move`, `files/[id]`, `folders`, `folders/[id]`, `share`, `public/share/[token]` (public, token-gated), `storage/status` | session (except public share)          | defineRoute                                           |
| AI                       | `ai/chat`, `ai/extract`, `ai/coach`, `ai/plan-import`, `ai/rewrite`, `ai/test`, `ai/models`, `ai/settings`, `ai/status`, `ai/todos`, `ai/usage`                                            | session + AI limiter                   | 5 custom routes + defineRoute                         |
| Status/Error             | `status/check`, `status/history`, `error-log`, `error-log/stats`, `error-log/[id]`                                                                                                         | session                                | defineRoute                                           |
| Cron                     | `cron/trash-cleanup`, `cron/error-log-cleanup`, `cron/storage-cleanup`                                                                                                                     | `CRON_SECRET` bearer (fail-closed 503) | custom                                                |

## Redirects (must keep)

| Source                        | Destination         | Type            |
| ----------------------------- | ------------------- | --------------- |
| `/login`                      | `/sign-in`          | 308             |
| `/signin`                     | `/sign-in`          | 308             |
| `/reset-password`             | `/forgot-password`  | 308             |
| `/home`                       | `/dashboard`        | 307             |
| `/plan`                       | `/plan/<today IST>` | server redirect |
| `/api/MCP` (any case variant) | `/api/mcp`          | 308 (proxy)     |

## Parity rule for this revamp

Phase 8 may ADD per-page metadata and fix the `/settings` 401 target (`/` → `/sign-in`) and add `/s/[token]` error boundary — all additive or documented corrections. No URL changes. Any change here updates this matrix in the same commit.
