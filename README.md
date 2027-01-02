# 📜 SSC Insight

> A warm-paper SSC CGL Tier 2 mock tracker built with modern web technologies. Opens to a public landing page; signed-in visitors go straight to their private dashboard.

<div align="center">

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=for-the-badge&logo=prisma)](https://www.prisma.io/)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql)](https://neon.tech/)

[![Live Demo](https://img.shields.io/badge/Live_Demo-sscinsight--lovat.vercel.app-000000?style=for-the-badge&logo=vercel)](https://sscinsight-lovat.vercel.app/)

</div>

---

## Task resource migration

Before you deploy the task editor with named resources, apply `20261212000000_task_resource_label` through `npm run db:migrate`. The migration adds one nullable column. Older tasks and backups need no resource name. The migration is not applied automatically by the build.

## 📑 Table of Contents

- [🎨 Design Philosophy](#-design-philosophy)
- [🗄️ Database & Authentication](#️-database--authentication)
- [💻 Run Locally](#-run-locally)
- [🔐 Environment Variables](#-environment-variables)
- [🗜️ Migrations](#️-migrations)
- [🔑 Google Sign-In Setup](#-google-sign-in-setup)
- [🚀 Vercel Deployment](#-vercel-deployment)
- [📊 Tracker Behavior](#-tracker-behavior)
- [🤖 AI Coach & Assisted Entry](#-ai-coach--assisted-entry)
- [✅ Personal Todos](#-personal-todos)
- [🔌 MCP Server](#-mcp-server)
- [💾 Backup & Account Transfer](#-backup--account-transfer)
- [⚙️ Client Data Layer](#️-client-data-layer)
- [🌐 API Reference](#-api-reference)
- [🛡️ Verification & Testing](#️-verification--testing)
- [📚 Project Documentation](#-project-documentation)
- [🤖 Agent Tooling](#-agent-tooling)

---

## 🎨 Design Philosophy

- **Aesthetic**: Hairline-grammar surfaces on a three-level token system — six palettes (graphite default) × light/dark, chart hues fixed per subject. See `DESIGN.md`.
- **Typography**: Poppins headings, Roboto body.
- **Layout**: Ruled panels, 8px rhythm, ~80% density via component tokens; mobile-first with a 44px touch floor.
- **Icons**: one facade over `@animateicons/react` (ADR-005) — the app's only icon source.
- **Documentation**: `DESIGN.md`, `PRODUCT.md`, and the `docs/` set below.

> [!NOTE]
> Mobile previews in the repository use illustrative data. The application does **not** seed mock attempts by default.

---

## 🗄️ Database & Authentication

The database is **PostgreSQL on Neon**, accessed exclusively through Prisma and the Neon serverless adapter in Next.js Node route handlers.

- **Application Schema**: `ssc_insight` (contains `MockAttempt`, ordered `SubjectResult` rows, and per-user `TrackerSettings`).
- **Auth**: Self-hosted Better Auth (`better-auth`) stores `User`, `Session`, `Account`, `Verification`, `TwoFactor`, and `Passkey` in `ssc_insight`. The retired managed `neon_auth` schema is a read-only legacy archive; the one-time import is documented in [docs/auth-migration.md](docs/auth-migration.md).

> [!WARNING]
> The private-account migration preserves account ownership boundaries. Firebase records remain untouched and are not copied automatically. Formats 1–7 remain importable; new exports use format 8. See [backup and recovery](docs/backup-and-recovery.md).

---

## 💻 Run Locally

Requires **Node.js 22.20+** or **Node.js 24**. Prisma Client generates automatically on installation.

```powershell
# 1. Install dependencies
npm ci

# 2. Authenticate and link to Neon
neon login
neon link --org-id <YOUR_ORG_ID> --project-id <YOUR_PROJECT_ID> --branch production -y

# 3. Deploy local services and pull env vars
neon deploy

# 4. Start development server
npm run dev
```

> [!SECURITY]
> Open `http://localhost:3000` in your browser. While the dev server can bind to `0.0.0.0` for network access, **always use `http://localhost:3000`** (or your machine's specific LAN address) to ensure OAuth callbacks and redirects preserve the correct `Host` header and normalize safely. Avoid exposing the dev server to untrusted networks.

---

## 🔐 Environment Variables

Copy `.env.example` or use Neon's environment pull. **Never commit real values to version control.**

| Variable                    | Purpose                                                                                                                                                                                                                                                                                      |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`                  | Optional canonical public origin for metadata and the Orbit Zone social preview. Vercel's production host is the hosted fallback; set it for a custom domain.                                                                                                                                |
| `DATABASE_URL`              | Pooled PostgreSQL runtime connection.                                                                                                                                                                                                                                                        |
| `DATABASE_URL_UNPOOLED`     | Direct connection used _only_ by Prisma migration commands.                                                                                                                                                                                                                                  |
| `BETTER_AUTH_SECRET`        | Signs session cookies and encrypts two-factor secrets (≥32 characters). Changing it signs every user out. Generate with `openssl rand -base64 32`.                                                                                                                                           |
| `BETTER_AUTH_URL`           | Public origin serving `/api/auth` (callbacks, cookies, passkey origin). Local: `http://localhost:3000`.                                                                                                                                                                                      |
| `AUTH_GOOGLE_CLIENT_ID`     | Optional Google OAuth client id; Google sign-in is enabled only when both Google values are set.                                                                                                                                                                                             |
| `AUTH_GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret (server-only).                                                                                                                                                                                                                                           |
| `PASSKEY_RP_ID`             | Optional WebAuthn relying-party hostname (no scheme or path); defaults to the `BETTER_AUTH_URL` host.                                                                                                                                                                                        |
| `RESEND_API_KEY`            | Optional Resend API key for sign-in codes, email verification, and password reset.                                                                                                                                                                                                           |
| `EMAIL_FROM`                | Optional verified Resend sender identity (e.g. `SSC Insight <no-reply@your-domain.example>`). Required with `RESEND_API_KEY` for email-code flows.                                                                                                                                           |
| `AI_BASE_URL`               | Optional OpenAI-compatible base URL (defaults to `https://api.openai.com/v1`).                                                                                                                                                                                                               |
| `AI_API_KEY`                | Server-only provider key. Blank disables AI.                                                                                                                                                                                                                                                 |
| `AI_MODEL`                  | Provider model ID. Required to enable AI.                                                                                                                                                                                                                                                    |
| `AI_SDK_TRANSPORT`          | `legacy` (default) or `sdk`. Selects the server-side AI SDK Core adapter behind the existing provider facade; durable runs and NDJSON contracts are unchanged.                                                                                                                               |
| `AI_EMBEDDING_MODEL`        | Optional embedding model ID for owner-scoped knowledge search; leave blank for lexical fallback. A per-user embedding model in Settings takes precedence.                                                                                                                                    |
| `AI_EMBEDDING_BASE_URL`     | Optional OpenAI-compatible embeddings base URL for a different embedding provider (e.g. Google). Defaults to `AI_BASE_URL` when unset.                                                                                                                                                       |
| `AI_EMBEDDING_API_KEY`      | Optional server-only embedding provider key. Required when `AI_EMBEDDING_BASE_URL` differs from `AI_BASE_URL`; the chat key is never sent to another embedding host.                                                                                                                         |
| `AI_EMBEDDING_AUTH_MODE`    | Optional embedding endpoint credential style: `bearer`, `anthropic-key`, or `none`; defaults to the chat auth mode when sharing the chat endpoint, else `bearer` (or `none` for keyless local endpoints).                                                                                    |
| `AI_TOOLS_ENABLED`          | `true` to enable read-only Chat tools and tool cards (default `false`). Never enables writes.                                                                                                                                                                                                |
| `AI_PARTIAL_STREAMING`      | `true` to stream bounded partial structured previews while Analyse/Todo/Mock draft (default `false`). Final validation still gates actions.                                                                                                                                                  |
| `AI_RAG_ENABLED`            | `true` to retrieve from opted-in cloud documents and the built-in study plan with citations in Chat (default `false`). Journal, notes, credentials and trash are never indexed.                                                                                                              |
| `AI_JSON_MODE`              | `true` by default. Set `false` if the provider rejects `response_format`.                                                                                                                                                                                                                    |
| `AI_DAILY_REQUEST_LIMIT`    | AI requests per user per IST day (default: `50`).                                                                                                                                                                                                                                            |
| `AI_DAILY_TOKEN_LIMIT`      | Charged tokens per user per IST day (default: `800000`).                                                                                                                                                                                                                                     |
| `AI_CONTEXT_WINDOW`         | Optional context window in tokens for the shared env key (`1000`–`10000000`). Blank or invalid shows the labelled `Default 128k estimate`; personal keys always use that estimate.                                                                                                           |
| `AI_MAX_OUTPUT_TOKENS`      | No longer read. Every AI route omits the reply cap so the provider applies its own model default; only the connection test passes a small explicit budget.                                                                                                                                   |
| `AI_TIMEOUT_MS`             | Provider timeout, clamped to 5s–180s (default: `120000`). Whole-call wall clock for non-streaming completions; the inter-chunk stall limit for streams. Keep within your platform function limit or raise `maxDuration` on the AI routes.                                                    |
| `AI_FIRST_TOKEN_TIMEOUT_MS` | Grace before the first stream byte, clamped to 5s–300s (default: `120000`). Thinking models can stay silent far past the stall window while reasoning; this is what keeps a deep question from dying as a 504. Streams only — non-streaming completions keep the `AI_TIMEOUT_MS` wall clock. |
| `AI_THINKING`               | Default reasoning request for env-configured providers: `default` (send nothing), `off`, `low`, `medium`, `high`. Per-user choices in Settings override this.                                                                                                                                |
| `AI_VISION`                 | `true` to allow image input for env-configured providers (default `false`). Users with a saved credential control their own toggle in Settings.                                                                                                                                              |
| `AI_CREDENTIAL_SECRET`      | Encrypts user-entered API keys (AES-256-GCM). 64 hex chars or ≥32-char passphrase.                                                                                                                                                                                                           |
| `CRON_SECRET`               | Bearer token for `/api/cron/trash-cleanup`. Generate via `openssl rand -hex 32`.                                                                                                                                                                                                             |
| `UPSTASH_REDIS_REST_URL`    | Optional. Upstash Redis REST URL for cross-instance rate limiting. Blank runs the in-memory limiter only.                                                                                                                                                                                    |
| `UPSTASH_REDIS_REST_TOKEN`  | Optional. Upstash Redis REST token. Required with the URL above.                                                                                                                                                                                                                             |

> [!TIP]
> Keep every variable server-side. None require a `NEXT_PUBLIC_` prefix. Missing Auth configuration fails closed; private records are never returned anonymously.

### The env contract

`src/platform/env-core.ts` is the single authoritative list of every variable this app reads — required vs optional, the shape each value must have, and which feature each one configures. Three surfaces verify a deployment against it:

- `npm run dev` / `npm run build` — development runs `initializeServerEnv()` from `src/platform/env.ts` through Next instrumentation; the production build runs the same contract from `next.config.ts`. Both print the report when findings exist and stay non-blocking so a fresh clone and secretless CI builds can still run. `npm run start` only serves the build and does not repeat the check.
- `GET /api/health?deep=1` — includes an `env` section (names, statuses, warnings, feature availability — never values) and reports `degraded` while a required variable is missing.
- `npm test` — keeps `.env.example` and the contract in sync and refuses any direct `process.env` read outside the env layer.

Optional features (AI, cloud storage, Upstash, cron cleanup) degrade honestly when their variables are absent; a _partial_ setup is always named as a warning instead of half-working.

---

## 🗜️ Migrations

```powershell
npm run db:generate
npm run db:migrate
```

`prisma.config.ts` loads Next.js environment files and uses the unpooled connection.

> [!CAUTION]
>
> - Do **not** run `prisma migrate reset`.
> - Do **not** target Neon's managed Auth schema (`neon_auth` is a read-only legacy archive).
> - `20270101130000_better_auth` creates the app-owned Better Auth tables in `ssc_insight` (additive, no order sensitivity); apply it with `npm run db:migrate` before deploying the matching app revision.
> - Test new SQL migrations on an expiring branch first.
> - The Trash migration (`20261103000000_trash`) is **additive but order-sensitive**. Apply it _before_ deploying the matching app revision to prevent query failures or accidental hard-deletes during rollbacks.
> - `20261211000000_presign_intents` (revamp) adds the upload-intent ledger table — additive only, no order sensitivity; apply with `npm run db:migrate` before deploying the storage-cleanup reaper.

---

## 🔑 Google Sign-In Setup

Use your own Google OAuth **Web application** credentials with the local Better Auth server. Google sign-in is registered only when **both** `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` are set.

### OAuth Setup Checklist

- [ ] Register `{BETTER_AUTH_URL}/api/auth/callback/google` (no trailing slash) as an **Authorized redirect URI** in Google Cloud Console.
- [ ] Add **Authorized JavaScript origins** for the app origins (`https://sscinsight-lovat.vercel.app`, `http://localhost:3000`).
- [ ] Set `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` in the deployment environment (both server-side).
- [ ] Configure the Google consent screen (app name, support email, authorized domain). _Note: "Testing" status requires listed test users._

No build flag gates Google sign-in: until both OAuth variables are set, the provider is not registered and the sign-in attempt fails honestly at the wire.

### Sign-in pages, email sign-in, one-time codes, passkeys, and two-factor

The sign-in surface is the dedicated pages `/sign-in`, `/sign-up` and `/forgot-password` (the landing links to them; the retired `/login` and `/signin` aliases redirect to `/sign-in`).

The server runs **Better Auth** on the app's own database (`src/features/auth/server.ts`, handled by `/api/auth/[...all]`) with passkey, email OTP, two-factor (TOTP + backup codes), and admin plugins. Email + password is always enabled. Email one-time codes, verification, and password reset are delivered through Resend (`RESEND_API_KEY` + `EMAIL_FROM`); without both variables those email-code routes fail with a clear configuration error while password and passkey sign-in still work.

- [ ] Set `BETTER_AUTH_SECRET` (≥32 characters) and `BETTER_AUTH_URL`.
- [ ] Set `RESEND_API_KEY` and a verified `EMAIL_FROM` to enable email codes and password reset.
- [ ] Set `PASSKEY_RP_ID` if the WebAuthn relying-party host differs from the `BETTER_AUTH_URL` host.

The email/OTP/TOTP client still speaks the Better Auth wire contract through `/api/auth/*`. The one-time identity import from `neon_auth` is documented in [docs/auth-migration.md](docs/auth-migration.md).

---

## 🚀 Vercel Deployment

Use the existing `sscinsight` project. Configure runtime database and Better Auth variables (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and optional Google/Resend/passkey values) in the Production environment, marking sensitive values appropriately.

- Migrations use the direct URL locally or in controlled release jobs.
- Production runtime only needs the pooled URL.
- **Background AI runs** use Vercel Workflows. Enable **Settings → Environment Variables → Enable access to System Environment Variables** on the Vercel project so `VERCEL_DEPLOYMENT_ID` selects the Vercel Workflow World instead of the local read-only fallback.
- `.gitignore` and `.vercelignore` exclude local credentials, environment files, and temporary review data.

---

## 📊 Tracker Behavior

- **Exam Patterns**: Transcribed from official ssc.gov.in notices (CGL, CHSL, MTS, CPO, GD Constable, Stenographer, Selection Post, + custom exams). Marking is per **TIER**, not global.
- **Scoring**: Live calculation at the tier's own marking (e.g., CGL Tier 2: +3/−1). Three time blocks sum to overall time.
- **Dashboard Scopes**:
  - _Full Mocks_: Saved full mocks only.
  - _Subject Wise_: Every subject result from full, sectional, and subject mocks.
  - _Sectional Wise_: Explicit sectionals + Section I/II derived from full mocks.
  - _All Mocks_: Each saved attempt exactly once (no double-counting).
- **Targets**: Configured under Settings → Targets. Includes percentile goals (reported, not computed), marks targets per tier, and structure defaults.
- **Accuracy**: Total correct ÷ total attempted. Full averages exclude Computer.

---

## 🤖 AI Coach & Assisted Entry

AI is **optional** and **read-only** for coaching/extraction. It cannot save, edit, delete, or schedule a mock without explicit user review.

### Features

- **Coach Card**: Manual "Generate insight" action returning structured read of saved data. Never runs automatically.
- **Ask AI** (`/ask`): full-page chat with a history rail and an activity ledger (what the AI did, per the usage ledger). The side AI panel renders the same conversation in three tabs (Ask / Todos / Log); the sheet and the page share one live state.
- **Chat Streaming**: answers stream as NDJSON with a 15s keepalive ping during provider silence, a first-byte grace (`AI_FIRST_TOKEN_TIMEOUT_MS`) so thinking models are not killed mid-thought, and a real phase indicator (Connecting / Thinking / Writing). Hidden reasoning arrives as a collapsed "Thought for Ns" disclosure when the provider streams it; the wire also carries `reasoning` and `ping` events, skipped safely by older clients.
- **Markdown Answers**: GitHub-flavored markdown rendered in the app's design system — ruled tables, per-block code copy, safe links; raw HTML stays escaped. Per-turn Copy / Edit / Regenerate.
- **Conversation History**: device-local (browser localStorage, never on the server; excluded from backups), 50 conversations / 200 messages, with search, inline rename, and delete. The user's per-user "conversation memory" setting caps how many turns ride with each question. Pending assistant turns carry a durable run id so a reload can reconnect.
- **Background Runs**: Chat, Analyse Mocks, Plan Todo and Add Mock execute as durable Vercel Workflows. Closing/reloading/navigating detaches the browser reader while the server run continues; **Stop/Cancel** is the only action that cancels it. A bounded final result is held server-side in `AiRun` for up to 24 hours until claimed/expired; prompts and credentials are not stored there. Unfinished or unchecked tool runs appear only as history rows inside `/ask` and resume when selected; there is no separate resume bar.
- **Vision**: with the per-user toggle (or `AI_VISION` for the env config) up to two screenshots can be attached in Ask and in Log-a-mock; the client downscales to 1568px JPEG before sending and the server re-validates format, count, and size.
- **AI-Assisted Paste**: Sends up to 20,000 characters (plus optional screenshots) to the server for editable extraction review. Required blockers must be resolved before values are copied to the form.
- **Todo Assistance**: Proposes changes to personal todos. Apply is transactional, version-checked, user-scoped, and idempotent (max 25 operations/batch).
- **Connection Test**: two probes — a small completion and a tiny stream — reporting completion latency, first stream byte, and whether reasoning streamed, so the settings UI shows a per-phase checklist.

### Security & Privacy

- **Endpoint Safety**: The server refuses loopback, private (RFC1918), link-local, cloud-metadata (`169.254.169.254`), CGNAT, multicast, and reserved addresses, and re-resolves the hostname immediately before every provider call. Every resolved address must be public. **Residual risk**: DNS rebinding between our check and the provider's own resolution is not fully closed without IP pinning. HTTP is refused except for explicitly opted-in local providers.
- **Data Sent**: Aggregate analytics, subject/section profile, target progress, and latest 20 full mocks. **Mock notes, email, user ID, auth data, and per-attempt detail outside the latest 20 are NEVER sent.**
- **Key Storage**: User-entered keys are encrypted with AES-256-GCM under `AI_CREDENTIAL_SECRET`. Plaintext is never returned to the browser, logged, or exported.
- **Usage Limits**: Enforced via `AiUsage` table per IST day for shared deployment keys. Over-limit responses return `429 AI_QUOTA_EXCEEDED`. Personal keys have no daily request or token cap and bypass the app AI quota and rate caps; daily counts stay visible as counts with **No daily cap** (no ratio bars or "Limit reached"). Definitive pre-generation provider failures (auth, endpoint, model, rate limit) settle at zero tokens.
- **Per-Minute AI Limiter**: AI generations run against a dedicated 20-per-minute budget in both limiter layers (in-memory bucket + a dedicated Upstash window), separate from reads and writes. Consecutive denials escalate `Retry-After` exponentially per instance up to 120s, resetting on any allowed request.

### Supported API formats

The provider layer speaks four wire protocols. Choose one per connection:

| Format               | Endpoint (relative to base URL) | Typical use                                                                  |
| :------------------- | :------------------------------ | :--------------------------------------------------------------------------- |
| `openai-responses`   | `/responses`                    | OpenAI's current API; native structured output                               |
| `openai-chat`        | `/chat/completions`             | Default; widest compatibility (OpenRouter, Groq, DeepSeek, Together, Ollama) |
| `openai-completions` | `/completions`                  | Legacy prompt-only models                                                    |
| `anthropic-messages` | `/messages`                     | Anthropic keys (`x-api-key` + `anthropic-version`)                           |

Server environment variables: `AI_PROTOCOL`, `AI_AUTH_MODE` (`bearer` \| `anthropic-key` \| `none`), `AI_GENERATION_PATH`, `AI_MODELS_PATH`, plus the opt-in AI SDK flags `AI_SDK_TRANSPORT`, `AI_TOOLS_ENABLED`, `AI_PARTIAL_STREAMING`, `AI_RAG_ENABLED` and the optional embedding provider variables `AI_EMBEDDING_MODEL`, `AI_EMBEDDING_BASE_URL`, `AI_EMBEDDING_API_KEY`, `AI_EMBEDDING_AUTH_MODE`. The in-app provider picker exposes the same choices per preset and previews the exact resolved request URL for custom endpoints. Custom paths must be relative — they cannot change the host, and every outbound fetch (generation, retry, repair, model discovery, connection test) re-runs the SSRF guard and refuses redirects.

---

## ✅ Personal Todos

- **My Tasks**: Full personal-task workspace. Combines today's structured assignments and personal tasks.
- **Groups & Subtasks**: Reusable across dates. Parent checkbox actions complete/reopen all subtasks together.
- **Trash**: Soft deletion with a **15-day recovery window** (`TRASH_RETENTION_DAYS`). Restoring preserves original state/date. Trash is excluded from active counts and AI context.
- **Migration**: `20261029000000_personal_todos` extends tasks with groups, subtasks, versioned updates, and soft deletion. Apply explicitly to the intended environment before deploying matching code.

---

## 🔌 MCP Server

A remote [Model Context Protocol](https://modelcontextprotocol.io) endpoint lets your own bots — Claude Desktop, Cursor, a script — read the tracker and make **confirmed, non-destructive** changes. One URL, one personal token: no OAuth, no local bridge process.

- **Endpoint**: `POST https://<your-app>/api/mcp`. MCP **Streamable HTTP**, stateless, `POST` only (`GET` answers `405`). Works on the same deployment as the app.
- **Tokens**: Settings → **Connections** → _New token_. Pick **Read only** or **Read & write**, name it per client, and copy the secret — it is shown **once**; the server stores only its SHA-256 digest. Up to 10 live tokens, each revocable without disturbing the others.
- **Header**: `Authorization: Bearer ssc_mcp_…`

```bash
curl -s https://<your-app>/api/mcp \
  -H "Authorization: Bearer $SSC_MCP_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### Connecting a client

The URL takes **no trailing slash and no API key field** — the only credential is the bearer header. Every one of these clients wants the same two values:

```json
{
  "mcpServers": {
    "ssc-insight": {
      "type": "http",
      "url": "https://ssc-insight.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer ssc_mcp_REPLACE_WITH_YOUR_TOKEN" }
    }
  }
}
```

Claude Desktop does not accept a plain HTTP server in `claude_desktop_config.json`; use a client that supports Streamable HTTP (Cursor, VS Code, Claude Code, most scripts).

Check a token before blaming the client:

```bash
SSC_MCP_TOKEN=ssc_mcp_… node scripts/mcp-check.mjs
```

It runs `initialize` → `tools/list` → two read tools and prints the server's own error when one fails.

> A `401` is the endpoint working: it means that request carried no valid token. A `200 text/html` instead means the request never reached the route — check the host, and that Vercel **Deployment Protection** is not intercepting it. A case slip (`/api/MCP`) is redirected to `/api/mcp`.

### What it can do

**21 tools — 14 reads, 7 writes.**

Reads cover performance analytics and the measured findings, saved mocks (list and one in full), a day of the built-in plan and overall progress, the four-layer calendar, personal tasks, custom schedules, targets and the exam catalog, and the cloud library (metadata; signed links minted per file on request).

Writes are deliberately narrow: `log_mock_attempt`, `create_task`, `update_task`, `set_plan_task`, `set_plan_revision`, `append_schedule_items`, `set_targets`. **There is no delete**, no Trash purge and no backup replace — and a read-only token cannot write at all.

### Every write needs you to say so

A write takes two calls. The first returns `status: "confirmation_required"` with a human summary, the exact payload hash, the phrase to type and a token valid for five minutes — nothing is saved. Show that summary to the person asking, and only on their approval repeat the call with the identical arguments plus:

```json
{ "confirm": "I CONFIRM", "confirmationToken": "<from the first response>" }
```

The phrase is matched **exactly, capitals included**: `I confirm`, `i confirm` and `I CONFIRM!` are refused with `CONFIRMATION_PHRASE_MISMATCH`, and only outer spacing is forgiven. The capitals are the friction — a lowercase sentence is something a bot writes while narrating, so folding case would let prose authorise a write. The token is bound to that exact payload, so changing one value — a score, a date, a task id — invalidates it (`CONFIRMATION_INVALID`) and the change must be approved again. Expiry, a different tool, or a different account invalidates it too; the payload binding is what actually prevents a swap. A confirmation is **not single-use**: an identical replay inside the five-minute window still passes, because the stateless transport keeps no nonce store.

> [!NOTE]
> The endpoint answers `401` for any missing, unknown, revoked or expired token, a banned owner, or a missing owner — one sentence, no oracle. Reads and writes are rate-limited on the same two-layer budget as the rest of the API, keyed by the token's account. During `MAINTENANCE_MODE` it answers the normal JSON `503`.

---

## 💾 Backup & Account Transfer

- **JSON Backup (v8)**: A portable file with mocks, results, settings, custom exams, and planner work. Journal export is optional; import has a separate opt-in. Ordinary journal fields become readable JSON, while letters remain encrypted envelopes. The file excludes email, owner IDs, credentials, cloud files, AI usage, and device-local conversations. See [backup and recovery](docs/backup-and-recovery.md).
- **CSV**: Read-only per-subject export for spreadsheets (cannot be imported).
- **Import Modes**:
  - _Merge_: Preserves existing records, skips exact duplicates.
  - _Replace_: Deletes all current mocks and mirrors the backup (requires explicit safety-backup download and confirmation).
- **Limits**: A 4 MB transport cap and a separate 10,000-attempt schema cap. Planner and journal restore merge without deleting existing work, including in tracker Replace mode.

---

## ⚙️ Client Data Layer

- **TanStack Query**: All server state goes through a single in-memory cache per session (nothing persisted to storage). `stale-while-revalidate` headers remain for non-app consumers, but the client always fetches `no-store` at the HTTP layer.
- **Zustand**: `src/stores/ui-store.ts` carries command visibility, planner date, quick-add counters, and the open attempt ID. Ask has no global drawer state.
- **Architecture**: Query keys and cache options live in `src/features/`. See [the engineering playbook](docs/engineering-playbook.md). The reviewed mock draft uses device-local handoff storage, not Zustand or a URL.

---

## 🌐 API Reference

Routes retain `{data}` / `{error: {code, message}}` response envelopes, validation, request-size limits, and strict same-origin enforcement: any request carrying a cross-origin `Origin` header is refused with 403 at the proxy or the route layer — for every method, not only writes — and every API response carries `Vary: Origin`. No CORS Allow headers are issued; nothing outside the app can call the API.

| Endpoint                   |      Methods      | Purpose                                                                             |
| :------------------------- | :---------------: | :---------------------------------------------------------------------------------- |
| `/api/mock-attempts`       |     GET, POST     | Filter/list; add                                                                    |
| `/api/mock-attempts/:id`   | GET, PUT, DELETE  | Inspect; edit; confirmed deletion                                                   |
| `/api/analytics`           |        GET        | Scope projection, radar profile, target snapshots                                   |
| `/api/settings`            |  GET, PUT, PATCH  | Workspace scope and target edits                                                    |
| `/api/backup`              |     GET, POST     | GET v8 JSON/CSV; POST merge/replace preview and commit                              |
| `/api/todos`               |     GET, POST     | Paginated/filterable personal todos; create dated todo                              |
| `/api/todos/:id`           |   PATCH, DELETE   | Version-checked edits, completion, or soft deletion                                 |
| `/api/ai/coach`            |       POST        | Structured coach insight from aggregate context                                     |
| `/api/ai/extract`          |       POST        | Form-shaped draft from pasted report (never writes)                                 |
| `/api/ai/status`           |        GET        | Truthful AI state: `unconfigured`, `ready`, `personal-invalid`, `env-ready`         |
| `/api/ai/settings`         | GET, PUT, DELETE  | Per-user provider credential (write-only key)                                       |
| `/api/ai/models`           |       POST        | Protocol-aware model catalog discovery                                              |
| `/api/ai/test`             |       POST        | One tiny draft completion; billable, rate-limited as a write                        |
| `/api/trash`               |        GET        | Owner-scoped deleted records with search/filters                                    |
| `/api/trash/restore`       |       POST        | Restore selected records (409 if past 15-day window)                                |
| `/api/cron/trash-cleanup`  |        GET        | Scheduled physical removal. Requires `Authorization: Bearer $CRON_SECRET`           |
| `/api/mcp`                 |       POST        | Remote MCP endpoint (Streamable HTTP, stateless). `Authorization: Bearer ssc_mcp_…` |
| `/api/share`               | GET, POST, DELETE | A file's public link: read, mint (rotates the token), or revoke                     |
| `/api/public/share/:token` |        GET        | Unauthenticated share link — metadata plus a short-lived signed GET                 |
| `/api/connections`         |     GET, POST     | List MCP tokens (hint only); mint one, returning its secret once                    |
| `/api/connections/:id`     |      DELETE       | Revoke one MCP token                                                                |

> [!IMPORTANT]
> **Trash & Retention**: Every read filters `deletedAt: null`. The 15-day window is enforced twice: `GET /api/trash` hides expired rows, and `POST /api/trash/restore` rejects them with `409`. The daily cron route only reclaims storage; a missed run costs disk space, never correctness.

---

## 🛡️ Verification & Testing

```powershell
npx next typegen
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npx tsx scripts/check-ui-tokens.ts
npm run start
npm run verify:neon
```

### Verification Scripts

- `verify:neon`: Creates disposable mock records, verifies CRUD, analytics, filters, and anonymous redirects. Cleans up in `finally` block.
- `scripts/verify-ownership.mjs`: Tests isolation, forged ownership, cross-account merge, and revoked sessions (requires `TEST_SESSION_COOKIE` and `TEST_OTHER_SESSION_COOKIE`).
- `scripts/verify-trash.mjs`: Covers delete → hide → list → restore → purge lifecycle plus cleanup idempotency (requires `TEST_CRON_SECRET`).
- `scripts/verify-backup-transfer.mjs`: Guarded destructive replace check (requires `ALLOW_DESTRUCTIVE_REPLACE=1`).

> [!CAUTION]
> **None of these scripts may run against a production account.** They create and destroy records. Run them exclusively on an expiring Neon QA branch.

### Browser UI Checks

Driven via headless Chrome over CDP to report horizontal overflow, `prefers-reduced-motion` transitions, and keyboard focus rings.

```powershell
npm run dev
chrome --headless=new --remote-debugging-port=9222 --user-data-dir="$env:TEMP\dsh-cdp-profile" about:blank
node tools/ui-check.mjs --width 1440
node tools/ui-check.mjs --width 390 --height 844
```

---

## 📚 Project Documentation

| Doc                                                    | What it covers                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `DESIGN.md`                                            | The design system: token levels, palettes, chart identity, motion policy |
| `docs/engineering-playbook.md`                         | Conventions, naming rules, workflow, server/client boundaries            |
| `docs/routing.md`                                      | Page tree, protection model, metadata, redirects, API surface            |
| `docs/data-and-storage.md`                             | The database + B2 storage: adapters, migrations, runbooks, reaper        |
| `docs/security.md`                                     | Threat model, layered controls, residual risks                           |
| `docs/adr/`                                            | Architecture decision records (Turbopack, tokens, storage, icons, …)     |
| [Tracker and analytics](docs/tracker-and-analytics.md) | Exam patterns, targets, scoring, projections, and dates                  |
| [Study planner](docs/study-planner.md)                 | Built-in plan, personal tasks, schedules, and calendar                   |
| [AI](docs/ai.md)                                       | Provider protocols, privacy, quotas, streaming, and Ask                  |
| [Journal](docs/journal.md)                             | Collections, encryption, check-ins, questions, and letters               |
| [MCP](docs/mcp.md)                                     | Token scopes, tools, payload-bound confirmation, and smoke checks        |
| [Backup and recovery](docs/backup-and-recovery.md)     | Formats, opt-ins, transfer, Trash, and cleanup                           |
| [Diagnostics](docs/diagnostics.md)                     | Error capture, API catalogue, safe probes, and history                   |
| `CONTRIBUTING.md`                                      | How to contribute: setup, commits, checks                                |
| `docs/revamp/`                                         | The 2026-12 revamp audit trail: plan, matrices, deletion report          |

---

## 🤖 Agent Tooling

The user-installed `neon-postgres` Codex plugin bundles the Neon skills and OAuth MCP endpoint (`https://mcp.neon.tech/mcp`).

- Do not duplicate with separate skills/MCP entries.
- The CLI is preferred for this project's operations.
- The linked `.neon` file is local and git-ignored; `neon.ts` declares only the requested services.

---

<div align="center">
  <sub>Built with ❤️ for SSC aspirants. Maintain privacy, verify migrations, and deploy safely.</sub>
</div>

## Journal setup and key rotation

Apply `20261208000000_private_journal` with `npm run db:migrate` before serving the new route. It adds only app-schema journal tables and the `journal` AI-usage feature. Generate Prisma output with `npm run db:generate`.

Set the server-only `JOURNAL_ENCRYPTION_KEYS` variable to JSON:
`{"active":"v1","keys":{"v1":"<64 hexadecimal characters>"}}`.
Generate each independent key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, then store it in the deployment's secret manager. Never commit generated keys or use the AI credential secret. Without a valid ring, journal reads/writes fail closed; the rest of the workspace remains available.

To rotate, add a new random key under a new identifier and set `active` to that identifier. Keep previous keys: existing entries and encrypted capsule backups still need them. Writes and cross-account restore use the active key; old ciphertext remains readable using its recorded key identifier. Losing a required key makes those records and backups unrecoverable. Copying a backup to another deployment requires the relevant original key ring there.

Use disposable QA accounts and a disposable database branch for live migration/authentication checks. Local unit tests exercise the actual service logic against in-memory database/provider fixtures; they do not prove PostgreSQL lock behavior or hosted authentication. Browser fixture checks do not write to production accounts. No production migration or environment configuration is implied by a successful build.

The journal editor uses the npm dependency `overtype` (bundled locally, no CDN). Thoughts are saved as Markdown source using the existing encryption and backup schema; no migration is needed for the editor redesign. The optional answer and capsule letter remain plain text. `npx tsx --test tests/journal-markdown.test.ts` checks the installed parser against executable links, HTML and remote media.

### Journal collections and check-ins (browser review)

Notebook Studio R2 renders at `/journal`. Run `npm run preview:studio` and open `output/notebook-studio/index.html` for an offline workspace with synthetic data. Preview settings lets you try different palettes, slow saves, errors, conflicts and empty states. Writes stay in memory and reset on reload. The preview needs no session, database or encryption key.

Run `npm run verify:studio` to exercise the active Notebook Studio screens and produce desktop and phone screenshots in `output/notebook-studio`. The verifier uses Chromium from the Playwright cache, with `/usr/bin/chromium` as the local fallback. See the [review report](docs/design/journal-review.md) for the measured workloads.

Before deploying the new journal services, apply `20261210000000_journal_collections_checkins` after the original private-journal migration. It adds collections and shared daily check-ins, changes entry uniqueness to owner/collection/date, and permits independent letters. It preserves existing ciphertext and other accounts. Test migrations against a disposable QA branch first. R2 requires no additional migration.

Backup format 8 carries collections, entries, check-ins, and opaque letter envelopes. Journal export and import remain separate opt-ins; imports preserve existing journal records even when the tracker uses Replace. Formats 1–7 remain readable. Keep the original journal encryption keys for old records and letter backups.

For the requested fresh start, `node scripts/journal-reset.mjs` reports counts without deleting anything. Set `APP_URL` and `JOURNAL_SESSION_COOKIE` for the intended signed-in account. Only an explicit `--execute` clears that verified account's journal tables, including journal Trash; no account identifier is accepted and no tracker data is touched. This maintenance command has not been executed.
