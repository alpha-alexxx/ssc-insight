# Routing

How URLs are organized, guarded, and served in SSC Insight. The full inventory —
every page, handler, and redirect with its protection level — lives in
[`docs/revamp/route-parity-matrix.md`](revamp/route-parity-matrix.md); this page
explains the system behind it. Nothing here may change a URL without a matrix
update in the same commit.

## Page tree

```
src/app/
├── page.tsx                      # / — landing + sole sign-in surface
├── layout.tsx                    # root: fonts, theme, metadata template
├── not-found.tsx                 # global 404 (live search + popular links)
├── (workspace)/                  # auth-gated app shell (sidebar chrome)
│   ├── layout.tsx                # requireUser() — 401 → /sign-in
│   ├── dashboard/  journal/  calendar/  plans/  my-tasks/
│   ├── plan/                      # bare /plan redirects to /plan/<today IST>
│   │   ├── [date]/               # + not-found.tsx (ISO date validation)
│   │   └── week/[date]/          # + not-found.tsx
│   ├── history/  compare/  performance/  add/  ask/
│   ├── storage/  error-log/  status/  trash/  settings/
├── s/[token]/                    # public share viewer (token-gated, noindex)
├── sign-in/  sign-up/  forgot-password/   # public auth pages
└── maintenance/                  # public, paints with the DB down
```

- 24 pages total: 18 workspace, 6 public.
- `(workspace)` is a route group — the parentheses keep it out of URLs.
- Route-private components live in a colocated `_<segment>/` folder (e.g.
  `dashboard/_dashboard/`), never in the shared tree.

## Protection model

| Surface         | Guard                                                             |
| --------------- | ----------------------------------------------------------------- |
| `(workspace)/*` | `requireUser()` in the group layout — 401 redirects to `/sign-in` |
| `/s/[token]`    | unguessable share token; known failures render as in-page cards   |
| `/api/*`        | `defineRoute` session guard per handler (see matrix)              |
| `/api/cron/*`   | `CRON_SECRET` bearer, fail-closed 503 when unset                  |
| `/api/health`   | public; `?deep=1` adds DB + storage checks                        |

The sign-in surface is `/` and `/sign-in` (Neon Auth `LOGIN_URL`); both bounce
signed-in users to `/dashboard`.

## Metadata

- Root `layout.tsx` owns the template: `{ default: "SSC Insight · Mock tracker", template: "%s · SSC Insight" }`.
- Every page exports static `metadata = { title: "…" }` that composes with the
  template ("Dashboard · SSC Insight"). One `h1` per page, rendered by the page
  itself — never by the chrome.
- `/s/[token]` is the only dynamic-title page (`generateMetadata`, resolves the
  shared file's name) and the only page that sets `robots: { index: false, follow: false }`.
  `/maintenance` is also `noindex`.

## Loading, error, and not-found

- Every data-reading workspace route ships `loading.tsx` (route-shaped
  skeletons, never a bare spinner) and `error.tsx` (the shared `RouteError`
  boundary with retry). `/plan` needs neither — it is a pure redirect.
- The two dynamic date routes additionally ship `not-found.tsx` for invalid
  ISO dates, so a bad URL is a 404 page, not an error page.
- The root `not-found.tsx` catches everything else with live search.
- `/s/[token]` renders known failures (missing/expired/unsignable token) as
  in-page status cards by design — uniform 404s, no token oracle — and its
  `error.tsx` only catches the unexpected.

## Redirects (never break)

Declared in `next.config.ts` (`redirects()`), all pass query values through:

| Source                  | Destination         | Type                        |
| ----------------------- | ------------------- | --------------------------- |
| `/login`, `/signin`     | `/sign-in`          | 308                         |
| `/reset-password`       | `/forgot-password`  | 308                         |
| `/home`                 | `/dashboard`        | 307                         |
| `/plan`                 | `/plan/<today IST>` | server redirect in the page |
| `/api/MCP` (any casing) | `/api/mcp`          | 308 via proxy rewrite       |

## API surface

72 handlers under `src/app/api/`, grouped by resource (attempts, tasks, plan,
journal, trash, files/storage, AI, status, cron). Conventions:

- `defineRoute` wraps session auth + input validation + uniform error shape;
  only genuinely custom transports (AI streaming, the auth proxy, cron) hand-roll.
- Public endpoints are the exception and must say so in the matrix: `health`,
  `public/share/[token]`, the auth proxy, and the 404 catch-all.

## Bundler (Turbopack)

Next.js 16.4.6 uses Turbopack as the default bundler for both `next dev` and
`next build`; webpack is the opt-out, not the other way around. The repo sets
no `turbopack` config key and carries no obsolete bundler flags — the only
`experimental` entry is `agentUpgrade: "security"` (security-advisory upgrade
reminders). Rationale and constraints: [ADR-001](adr/001-turbopack-bundler.md).

## What the tests enforce

`tests/routes.test.ts` asserts the structure this page describes:

- every workspace page calls `requireUser` (except the `/plan` redirect),
- the dynamic date routes have `page/loading/error/not-found`,
- no workspace page renders `return null` (blank-screen regression guard).

Adding or moving a route? Update the parity matrix in the same commit and keep
these three invariants true.
