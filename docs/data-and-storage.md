# Data & Storage

How SSC Insight stores data: one PostgreSQL database (Prisma) plus optional
Backblaze B2 file storage. This page is the operator reference — what runs
where, which environment variables matter, and how to do the everyday
procedures safely.

## The database (one, and only one)

**Truthful inventory: the app has exactly one database.** No second database
exists, and none will be invented without a product reason; the recipe for
adding one is at the bottom and deliberately boring.

| Property   | Value                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose    | Everything: accounts, mock attempts, study plans, tasks, journal (encrypted at rest), storage index + quota, error log, status history, MCP tokens, AI usage ledger |
| Engine     | PostgreSQL (Neon in production)                                                                                                                                     |
| ORM        | Prisma 7 (`prisma-client` generator → `src/generated/prisma`, not in git)                                                                                           |
| Schema     | Single pg schema `ssc_insight` — every model is `@@schema("ssc_insight")`                                                                                           |
| Client     | `src/platform/db.ts` → `primaryDb()` — lazy singleton on `globalThis`, `import "server-only"`                                                                       |
| Migrations | `prisma/migrations/` is the append-only PostgreSQL history. Never delete or edit an applied migration.                                                              |

### Runtime adapters

The same `PrismaClient` is constructed over one of two adapters, selected by
`DATABASE_DRIVER`:

|               | `neon` adapter (default, production)                | `pg` adapter (`DATABASE_DRIVER=pg`)  |
| ------------- | --------------------------------------------------- | ------------------------------------ |
| Class         | `PrismaNeon` from `@prisma/adapter-neon`            | `PrismaPg` from `@prisma/adapter-pg` |
| Transport     | WebSocket driver over the **pooled** `DATABASE_URL` | Direct TCP socket                    |
| Where it runs | Vercel/serverless (no socket dependency)            | Local self-hosted Postgres           |
| Transactions  | ✅                                                  | ✅                                   |

Note: `@prisma/adapter-neon` also exports `PrismaNeonHttp` (HTTP transport).
This app deliberately uses `PrismaNeon` (WebSocket) — transactions and
interactive queries over the pooled connection string.

### Environment contract

Reported during Next.js development (`src/platform/env.ts` via instrumentation) and
production builds (`next.config.ts`), and exposed per-request through health
checks, all backed by `src/platform/env-core.ts` (see `.env.example` for the
annotated list):

| Variable                | Level       | Meaning                                         |
| ----------------------- | ----------- | ----------------------------------------------- |
| `DATABASE_URL`          | required    | Pooled connection string used at runtime        |
| `DATABASE_URL_UNPOOLED` | recommended | Direct connection used by `prisma migrate` only |
| `DATABASE_DRIVER`       | optional    | `pg` for local Postgres; unset/`neon` for Neon  |

`prisma.config.ts` points migrations at `DATABASE_URL_UNPOOLED` with a
secretless placeholder default, so `prisma generate` and CI builds never
need database credentials.

### Everyday procedures

```bash
npm run db:generate        # regenerate the client after schema edits
npm run db:migrate         # apply pending migrations (deploy path)
npx prisma migrate dev     # create + apply a new migration (dev path)
npx prisma migrate status  # what's applied, what's pending
npx prisma studio          # browse data (never against production)
```

- Applied migrations are immutable. Never run `prisma migrate reset`, write to or target the retired `neon_auth` schema (read-only legacy archive), or apply migrations automatically during a build.
- Migrations use the unpooled URL; deployed runtime reads use the pooled URL.
- `src/generated/prisma` is generated. Change schemas and regenerate; do not edit the client by hand.
- Every env variable belongs in `src/platform/env-core.ts`, `.env.example`, and the env tests. New runtime readers use `src/platform/env.ts`.
- `.neon` is local and ignored. `neon.ts` declares services; `neon deploy` reconciles them and pulls configuration.
- Backups are manual. Do not add scheduled backups or out-of-app reminders.
- **Creating a migration:** edit `prisma/schema.prisma`, run
  `npx prisma migrate dev --name <snake_case_name>`, commit the generated dir.
- **Rolling back:** there is no `migrate down`. Rollback = forward-fix
  (a new migration that reverses the change). Applied migration dirs are
  immutable history.
- **Local Postgres recipe:** run any Postgres 15+, then
  `DATABASE_URL=postgresql://user:pass@localhost:5432/db DATABASE_DRIVER=pg npm run dev`.
  The `pg` branch is compiled and typechecked like the neon branch (same
  module, both adapters always imported).
- **Backup:** `/api/backup` exports JSON format 8 or read-only CSV after session authentication.
  Imports need a preview before a write. Journal export and import have separate opt-ins.
  Ordinary opted-in entries are readable JSON; letters remain encrypted envelopes.
  The application holds journal keys. This is account encryption, not zero-knowledge encryption.
  See [backup and recovery](backup-and-recovery.md). Infrastructure backups remain separate.
- **Health:** `GET /api/health` is public; `?deep=1` adds a
  `SELECT 1` ping through the real Prisma client plus an env verdict.

### Workspace notification receipts

`WorkspaceNotification` is an additive, owner-scoped activity log. The
notification center reads rows from the last 90 days and filters out dismissed
records. The unique `(userId, sourceKey)` pair makes producer retries
idempotent. Title, outcome, context and an optional internal destination are
server-authored presentation metadata. Journal text, prompts, notes and
signed storage URLs never enter this table.

Study-attention items are derived from the owner's current open tasks and
today's plan entries, so resolving the work also clears the item. Applying
`20261217120000_workspace_notifications` creates the table and adds no records
to existing workspaces.

The shared inbox exposes an explicit **Read all** action and keeps its 36px
bell aligned with the theme control. The theme-primary unread badge caps at
`9+` while assistive text keeps the full count. Swiping a row reveals the same
Read/Unread and Archive mutations as its keyboard-accessible buttons; every
row uses the shared optimistic update and rollback path.

### Account appearance preferences

`UserAppearance` holds one owner-scoped row per account with the four
appearance axes: palette (`theme`), surface (`appearance`), density and color
mode. The device `localStorage` keys remain the before-paint cache for the
inline script. `ThemeStyleProvider` updates the selected control, `<html>`,
and those keys synchronously for all four axes, including light/dark mode.

`AppearanceAccountSync` is downstream of that visual path. It stores an
account-scoped pending marker whenever a local choice still needs saving. On
mount, a pending marker wins and resumes the write; otherwise it reads
`/api/appearance`, adopts a stored row, and lets only a non-default first-time
choice seed the account. Background saves wait 800 ms, serialize one PUT at a
time, coalesce bursts, and send a trailing write if another edit lands during
a request. Transient failures retry with capped backoff; auth and validation
failures stay pending without a tight loop. A delayed GET never overwrites a
choice made while it was in flight.

The GET returns `null` instead of defaults when the account has never chosen
an appearance. PUT validates every axis with `appearancePreferencesSchema`
(closed enums, strict object), scopes the upsert to the session `userId`, and
audits `appearance.save`. Backup export and import do not read or write this
table, and backup Replace leaves it untouched.

### What CI proves vs. what it doesn't

CI runs `typecheck + lint + format:check + test + build`
with **no live database**. The 1000+ unit tests exercise pure cores
(planning, trash rules, storage keys, AI prompts) against the mocked client
boundary. What that proves: contracts, types, shape. What it cannot prove:
real SQL behavior on Neon — adapter-specific issues only surface against a
live database (`npm run verify:neon` exists for that when credentials are
available).

## Migration references

Use `prisma/migrations/` as the authoritative history, not a copied total count.
These migrations explain contracts retained from the old root guides:

| Migration                                     | Contract                                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `20261025000000_ai_usage`                     | AI usage ledger.                                                                                                      |
| `20261027000000_study_planner`                | Built-in planner progress.                                                                                            |
| `20261029000000_personal_todos`               | Personal tasks and groups.                                                                                            |
| `20261102000000_targets_and_preferences`      | Versioned targets, preferences, and frozen legacy target mapping.                                                     |
| `20261103000000_trash`                        | Live/trashed record boundary.                                                                                         |
| `20261119000000_ai_protocols`                 | Explicit protocol/auth/path fields and test usage.                                                                    |
| `20261120000000_ai_preferences`               | Thinking, history, and vision preferences.                                                                            |
| `20261129000000_group_order_index`            | Persisted task-group order.                                                                                           |
| `20261130000000_user_plans`                   | Custom schedules and rows.                                                                                            |
| `20261130000000_error_log`                    | Grouped account diagnostics.                                                                                          |
| `20261205000000_api_status`                   | Daily status aggregates.                                                                                              |
| `20261207000000_mcp_tokens`                   | Hashed MCP credentials.                                                                                               |
| `20261208000000_private_journal`              | Original encrypted journal model.                                                                                     |
| `20261210000000_journal_collections_checkins` | Collections, shared check-ins, and independent letters.                                                               |
| `20261223120000_user_appearance`              | Per-account palette, surface, density and color mode.                                                                 |
| `20261230120000_ai_mock_analysis`             | Additive `AiFeature.analyse` enum value.                                                                              |
| `20261230220000_ai_runs`                      | Durable background AI run lifecycle and retention.                                                                    |
| `20261231120000_ai_knowledge_rag`             | Optional embedding model, RAG enum value and owner-scoped knowledge tables.                                           |
| `20261231150000_ai_embedding_provider`        | Optional separate embedding provider URL/encrypted key on `AiCredential`.                                             |
| `20270101130000_better_auth`                  | App-owned Better Auth tables (`User`, `Session`, `Account`, `Verification`, `TwoFactor`, `Passkey`) in `ssc_insight`. |
| `20270102110000_auth_rate_limit`              | Shared Better Auth rate-limit counters (`RateLimit`).                                                                 |
| `20270102120000_user_email_lower`             | Case-insensitive unique `lower(email)` index on `User`.                                                               |

The legacy `maxOutputTokens` column can remain for rollback compatibility although generation no longer reads or writes it.
Any removal needs a separate reviewed migration; do not bundle it into a documentation change.

## Authentication tables

Better Auth owns six app tables in `ssc_insight` (migration `20270101130000_better_auth`):
`User` (including `role` defaulting to `"user"`, `banned`/`banReason`/`banExpires`, `twoFactorEnabled`), `Session`, `Account` (password hash and Google provider account), `Verification`, `TwoFactor` (encrypted TOTP secret and backup codes), and `Passkey`.
`RateLimit` (migration `20270102110000_auth_rate_limit`) holds shared Better Auth rate-limit counters; `20270102120000_user_email_lower` adds the case-insensitive `lower("email")` unique index. Do not edit applied migrations.
Auth rows are managed through Better Auth; domain tables reference the user id without adding foreign keys to the auth tables.
The retired managed `neon_auth` schema is a read-only legacy archive: never write to, reset, or drop it.
The one-time import (dry-run by default, transactional, preserving `User.id` and credential passwords as-is) is `scripts/migrate-neon-auth.mjs`; see [auth-migration.md](auth-migration.md).

## Owner-scoped AI knowledge (RAG)

- `AiKnowledgeSource` stores one opt-in source per owner, kind (`cloud_file` only for user documents), source id, title, checksum, status (`pending|indexed|failed`) and safe error code. `AiKnowledgeChunk` stores deterministic bounded chunks with optional embedding vectors as JSONB and cascades on source delete.
- The only user corpus is opted-in cloud documents selected through `POST /api/ai/knowledge` after an owner-scoped `getOwnedFile` check and readable-document MIME policy. The built-in 50-day study plan is searched from static data and is never copied into user rows. Journal entries, notes, credentials, backups, trash and other accounts are never read or indexed.
- `AiCredential.embeddingModel` (nullable) and deployment `AI_EMBEDDING_MODEL` select the optional embedding model. Optional `embeddingBaseUrl`, encrypted `embeddingApiKeyEnc` + `embeddingKeyHint`, and local-access flags (`embeddingAllowHttp`, `embeddingAllowPrivate`) let a user send embeddings to a different OpenAI-compatible provider than Chat. Deployment equivalents are `AI_EMBEDDING_BASE_URL`, `AI_EMBEDDING_API_KEY` and `AI_EMBEDDING_AUTH_MODE`. A different embedding host requires its own key; the chat key is never sent to it. Embeddings use AI SDK `embedMany`, reserve `AiFeature.embedding` usage (tokens only, no text) and fall back to lexical retrieval on missing config or failure. Vector search is bounded owner-scoped application cosine over JSONB chunks; no pgvector extension is required.
- `listKnowledgeSources`/`loadIndexedChunks` filter out trashed or missing cloud files, and file delete/trash-purge routes explicitly remove the matching knowledge source. Retrieval never returns a chunk whose file is not live.
- The migration is additive (`ADD VALUE IF NOT EXISTS 'embedding'`, nullable column, two new tables and indexes). There is no seed; global study-plan data stays static.

## File storage (Backblaze B2, optional)

Server-side presigned PUT/GET/DELETE against a private bucket; the database
keeps the index (folders, names, quota, share tokens). Full story:
[ADR-004](adr/004-storage-orphan-reaper.md) and the storage section of
[security.md](security.md). Highlights:

- Enabled only when all five `STORAGE_*` variables are present
  (`STORAGE_DISABLED` wins unconditionally).
- Objects are addressed by random UUID keys, never user-supplied names.
- Uploads PUT directly to the bucket with short-lived presigned URLs; the
  mint records an upload intent, so abandoned uploads are reaped by
  `/api/cron/storage-cleanup` (see below).
- CORS on the bucket is restricted to the app origin; signed URL lifetime is
  minutes, not hours.
- The Ask attachment tray renders only its Upload files and Cloud files
  sources and performs no recent-files query of its own. Cloud files opens the
  existing `CloudPickerSheet` (`CloudFileManager` full picker), whose choices
  share AskView's preparation, dedupe and attachment state. A selection is not
  permitted, uploaded or ready until those existing checks succeed. The picker
  has no destructive manager callback; `onDelete` is optional and omitting it
  removes Delete menus, bulk buttons, tooltips and keyboard actions without
  changing deletion through the existing full picker.
- Every S3 call retries transient failures (network, 5xx, 429) up to 3
  attempts with 250/500ms backoff; real 4xx answers are never retried.

### The presign-intent reaper (ADR-004)

A large upload is three steps — mint URL, PUT bytes, claim row. If the client
dies between PUT and claim, the object would sit in the bucket forever (the
file sweep walks DB rows only). The ledger closes the leak:

| Step  | Route                           | What it does                                                                                                                |
| ----- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Mint  | `POST /api/files/presign`       | writes a pending `CloudFileUploadIntent` (key, owner, URL expiry) **before** returning the URL — no row, no URL             |
| Claim | `POST /api/files/complete`      | after the `CloudFile` row is written, marks the intent completed (best-effort; the reaper heals a missed mark)              |
| Reap  | `GET /api/cron/storage-cleanup` | pending intents past expiry + 24h grace: if a file row owns the key → heal the intent; else delete the object, then the row |

The 24h grace is the safety interlock: a slow-but-live upload is never reaped,
and a completed upload whose intent-mark failed can never have its bytes
deleted (the claimed-row check heals instead). Rules are pure and unit-tested
(`tests/storage-intents.test.ts`); the walking is idempotent,
object-first/row-second, same discipline as the file sweep.

### Operator runbook (bucket setup)

The application credentials are deliberately read/write-scoped to one bucket —
they cannot manage bucket-level configuration. These steps run once in the
Backblaze/MinIO console by the bucket admin:

1. **CORS rule** — the browser PUTs presigned URLs straight to the bucket:

   ```json
   [
     {
       "allowedOrigins": ["https://<your-app-origin>"],
       "allowedMethods": ["PUT"],
       "allowedHeaders": ["content-type"],
       "exposeHeaders": ["etag"],
       "maxAgeSeconds": 3600
     }
   ]
   ```

   The browser needs CORS for direct PUT and for fetch-based GET/HEAD media inspection.
   Ordinary media tags and fetch-based inspection have different CORS behavior.
   Keep allowed origins restricted to the app. Add GET and HEAD when those inspection features are enabled.

2. **Lifecycle** — optional, defense-in-depth: a bucket-level rule deleting
   objects older than N days is NOT wanted (retention is the app's job). The
   one worth considering is capping incomplete multipart uploads, though this
   app's uploads are single PUTs (no multipart), so the default is fine.
3. **Verification** — with credentials configured, `GET /api/health?deep=1`
   reports storage status; the `/storage` page exercises the full flow.

### Integration test strategy (recorded honestly)

CI and this sandbox have **no B2/MinIO credentials and no live Postgres**, so
real-bucket behavior is not covered by automated tests. What exists:

- Unit tests (run in CI): presign/complete refusals, key layout, quota and
  lifecycle rules, intent-reap decisions, retry policy, SigV4 signing, CORS
  and config parsing — all against pure cores.
- Manual/integration (needs a bucket): point `STORAGE_*` at a MinIO instance
  or a B2 dev bucket, upload > 4 MiB (presign path) and < 4 MiB (proxied
  path), abandon one mid-upload, and run the storage-cleanup cron — expect
  the orphaned object gone within TTL + 24h + one cron cycle.

## Storage contracts and shared UI

`src/features/storage/` owns configuration, SigV4 signing, object keys, folders, listings, and retention.
`server.ts` is the public server boundary. File and folder persistence live in separate
Prisma repositories under `server/`, while `server/share-repository.ts` owns share links.
Routes and other features import the public boundary rather than reaching into `server/`.
There is no S3 SDK. `sigv4-core.ts` is checked against the published AWS signing-key vector.
The five variables are endpoint, region, bucket, key ID, and application key.
Absent configuration hides storage; partial configuration reports incomplete; `STORAGE_DISABLED=true` overrides both.
The endpoint parser accepts a bare host from the B2 console.

### Index, sources, and folders

`CloudFile` is the owner-scoped index, quota ledger, and retention clock.
Object keys use `v1/<owner hash>/<uuid>`, never plaintext owner IDs, email, or filenames.
Dedupe uses owner plus SHA-256. Files and bytes remain outside backups and ordinary AI context.

Preserve three upload sources:

- `chat`: verified PNG/JPEG/WebP image bytes, images normalized to JPEG, and the supported AI-text document set (PDF, DOCX, XLSX, JSON, CSV, RTF, PPTM, HTML, MHT);
- `schedule`: documents accepted by the schedule parsers;
- `library`: all supported image, PDF, document, sheet, text, video, audio, and archive kinds.

`sniffMime` reads bounded magic bytes, including PNG/JPEG/WebP/GIF/BMP and an actual SVG root. Extension still distinguishes ZIP archives from the explicitly permitted DOCX/XLSX/PPTM containers.
Do not collapse library into chat or accept a filename as proof of its content. Audio, video, and arbitrary ZIP/archive selection remain refused by the AI picker. Ask permits at most two 50 MiB documents per turn, uploaded before server extraction. Each document yields at most 20,000 extracted characters through the shared server parser. Office ZIPs require their document-specific parts and valid CRC checks; bounded text/XML checks constrain text attachments and archive contents. The current completion/read contract buffers the original bytes in memory rather than streaming a 50 MiB document; the pre-read object-size guard still prevents larger downloads. The 2 MiB image limit is distinct from the 50 MiB document limit.

Common browser/document MIME aliases normalize to canonical stored MIME values where names and signatures agree. Each Ask document follows `pending` → `extracted` or `failed` when its owner-scoped read settles. A pending duplicate's new staging object swaps into the row only when its database commit succeeds; a pre-commit failure removes only staging. Pending reads retain their existing temporary-file deadline plus the one-hour grace, without promoting a legacy permanent file to temporary or deleting its live object before replacement commits.

Ask images use real PNG/JPEG/WebP signatures at completion and provider reading. GIF/BMP/SVG browser preparation produces a static JPEG; the original GIF/BMP/SVG bytes never become an original provider MIME. New chat-source uploads expire through the existing daily sweep after 24 hours; dedupe never promotes an older permanent file into that lifecycle.

Folders are virtual database rows, not object-key prefixes.
A move changes pointers without copying or re-signing objects.
Two partial unique indexes enforce names at root and non-root levels; NULL parents cannot rely on a normal compound unique index.
`folders-core.ts` supplies `resolvePath`, `descendantIds`, `heightOf`, `canMoveFolder`, `sanitiseFolderName`, and `freeFolderName`.
Keep the 80-character name, ten-level depth, and 500-folder limits through the shared constants.
Refuse moves into the same folder, its descendants, or excessive depth.
Chat attachments and staged schedule documents start at the unfiled root.

Folder deletion trashes its subtree and files in one transaction.
`restoreFolderTree` matches subtree and deletion timestamp so it does not restore a separately deleted file.
Bulk file moves use one `/api/files/move` write for at most 200 IDs, not one call per file.
Folder and file mutations use the same owner and missing/foreign 404 boundaries as other records.

### Upload and retention

Files at most 4 MiB can use the server proxy at `POST /api/files`, with server-side sniffing.
Larger files use presign, browser PUT, then complete.
Presign refuses invalid kind, size, quota, or destination before issuing a server-owned key.
Complete verifies object existence, size, and key prefix before the quota transaction; refusal removes the object.
The shared limits are 1 GB and 500 files. Ask images are downscaled and use the proxy path.

- Chat images persist until deleted.
- Schedule documents receive `deleteAfter = upload + 24h` once; do not move the clock forward on later reads.
- Pending extraction protects its source for one hour.
- Restore of a staged file clears its expiry as an explicit keep action.
- Trash uses the shared 15-day policy.
- Storage cleanup removes both bytes and rows. Row-only cleanup strands objects.
- Preserve the upload-intent reaper and its claimed-row safety check described above.

### One listing contract

`loadFileList` in `listing.ts` builds the response for both API and Server Component prefetch.
It returns files, usage, next cursor, folders, folder ID, breadcrumb path, summary, recent, and trash usage.
`summary` always contains library-wide kind totals, including filtered listings.
The unfiltered root API response retains its six recent files and Trash totals for compatibility. Other listings leave those fields empty.

The workspace prefetches `loadLibrarySummary` under the query key for `GET /api/files?summary=1`. This owner-scoped response carries the live folder tree, five newest uploads, usage, kind totals and Trash totals. Both sidebars derive alphabetical root shortcuts from it. The Files panel searches shortcuts and recent files locally. Its type and date filters apply to recent files only.

`liveFolderGroups` groups live files by folder for that owner. `folderTotals` walks their live ancestors to compute `totalFiles` and `totalBytes`. Keep `fileCount` and `folderCount` for direct children. Unfiled files still contribute to library usage.

`kind-buckets.ts` expands canonical bucket/kind tokens. The map must be exhaustive and disjoint.
`list-query.ts` normalizes search to collapsed text of at most 120 characters, include/exclude kind and source filters, and order.
Sorts are newest, oldest, name, reverse name, largest, and smallest.
`resolveStorageUrl`, query keys, and requests share this normalizer.
Repeated CSV fragments join; scalar values take the first value.
Overview and All files bookmarks both open the unified library. Its listing and the flat picker use `everywhere=1`. An open folder takes precedence over view and restricts the listing and search to that folder. Keep `source` and `sourceNot` as independent CSV lists.

Apply filters and ordering on the server, with exclusion after inclusion.
A cursor contains the chosen sort value plus row ID so the next page cannot repeat or skip equal-sort rows.
`useCloudFiles` observes the whole cursor trail and deduplicates by ID.
Load more is explicit, not infinite scroll; preserve separate loading-more and page-error states.
When a filter band is supplied, hide the manager's duplicate controls. The compact picker keeps its own controls.

### Manager, selection, and previews

`CloudFileManager` is shared by listing, interactive Recent, and flat picker presentations.
Folders are optional props. Preserve real selection, bulk verbs, keyboard controls, context menus, and Trash Undo across presentations.
`file-selection.ts` owns `toggleId`, `applyContextSelection`, `toggleAll`, `isAllSelected`, `isSomeSelected`, and `pruneSelection`.
Right-click inside a selection keeps it; outside replaces it before the menu opens.

- Checkboxes and Space select. Enter/double-click opens; an image's single click belongs to ImageViewer.
- ImageViewer guides start off. Its toolbar button (`aria-pressed`) and `G`
  toggle center and rule-of-thirds lines while the viewer remains open. The
  overlay uses non-scaling dual contrast strokes inside the image transform,
  survives zoom/pan and image changes, and resets on close.
- Ctrl/Command+A selects all, Escape clears, and Delete/Backspace deletes only outside text-entry fields.
- Escape can still clear selection through the input guard.
- Selection controls stay visible on coarse-pointer devices and whenever selection is active.
- Invisible toolbars must not intercept pointer events.
- `onBeforeOpen` sets the menu target before mount. Each verb derives targets from that file, not stale state.
- Omit impossible actions. Rename/Share are single-file actions, not multi-selection verbs.
- Return focus to the tile after menu close; retain dialog focus when a dialog opens.
- Use labelled role-based table rows when each row is the context-menu hit area.

Thumbnails use `next/image` at quality 40 with real sizes.
`data-zoom`/`data-full` keep original signed URLs for full-size preview.
`storageImageHost()` derives the host for virtual-hosted or path-style storage.
The configured image qualities are 40 and 75; local-IP permission is only for a provably local development host.
Do not use per-thumbnail canvas pixel reads for an entrance effect.
File glyphs use semantic status colors and `kind-tint.ts` chart tokens on the live card surface.
Keep image/video/audio/PDF previews and original-file access distinct from thumbnail optimization.

### Upload lifetime and controls

`CloudUploadProvider` lives under the workspace query provider.
`upload-queue.ts` captures source and folder per job, runs jobs sequentially, and survives route changes.
`queries/files.ts` reports real XMLHttpRequest progress, phases, and abort signals.
A successful file invalidates the file/folder families so usage, Recent, library, and picker agree.
Session-end/unavailable events reset the queue.

`UploadNotifications` can dismiss a progress toast without cancelling the upload.
Cancel is a separate action. Updating progress must not recreate a dismissed toast.
The route upload dock observes the same jobs; Retry queues a new run, while close cancels active work or clears settled rows.

Every file-entry surface uses the adapted Hyperblur `dropzone`: storage, picker, composer, import, and JSON backup.
Keep it token-based and controlled, with real done/error/cancelled states and no simulated progress.
`validateDropzoneFiles` owns type, size, count, and duplicate checks.
`pickerOnly` is transient for a toolbar invocation, not a permanent invisible drop target.

### Storage meter and view controls

The shared account footer reports live storage usage from the workspace summary
on every route. Its menu pairs the percentage with the used and available byte
amounts, and switches to the warning tone with written copy at 90 percent. The
Storage sidebar contributes folder links only. Manage storage in the page
actions and the Storage row in the account dropdown open the same shared quota
and Trash dialog, while the main meter keeps the category breakdown. Opening it
from another route reads the cached library summary and refreshes both that
summary and the account footer after Empty Trash completes.
The center shows four folders, up to five recently added files and the searchable list. Inside a folder it shows child folders and direct files. The Upload split button targets the open location. Both sidebars create folders at the library root, and the Files panel always uploads there.
The meter uses the real quota ratio, named thresholds at 75/90 percent, and an accessible state label.
The split bar uses quota as denominator; its free remainder agrees with the ring.
The category legend reports bytes and each category's share of used storage, not quota share.
The file count uses the real file cap. There is no Upgrade action for a deployment-owned quota.
Empty Trash appears only for nonempty Trash and stays mounted through its action state.

Refresh awaits `cloud.refresh()` and disables while active.
The breadcrumb root is Library. The move dialog names the unfiled library root explicitly.
`useCloudFiles.errorCode` and server sentences distinguish configuration, missing folder, and network failures.
Do not replace them with one generic unreachable message.

### Build-time origins

`next.config.ts` derives storage image and CSP origins from the shared configuration parser.
Only configured storage adds image, media, frame, and connection sources.
Unconfigured storage must not loosen the default policy.
The host is the actual signed URL host, including the bucket for virtual-hosted addressing.
Storage variables must be present at build time because the header manifest is baked into the build.
Bucket CORS must cover the browser's actual PUT/GET/HEAD operations and media inspection from the app origin.

### Tests

- `tests/storage-buckets.test.ts`: exhaustive kind buckets.
- `tests/storage-image-host.test.ts`: host and local-IP rules.
- `tests/storage-intents.test.ts`: safe orphan cleanup.
- Storage and file-selection tests: source allowlists, sniffing, quota, cursor order, move/restore, and selection.
- Live tests need a disposable bucket/database. Test both proxy and presigned sizes, abort, refusal, and cleanup without production data.

## Adding a second database (the recipe, for when it's real)

1. New client module `src/platform/<name>-db.ts`, same shape as `db.ts`:
   `server-only`, lazy singleton, its own adapter.
2. Its own env vars in `src/platform/env-core.ts` with validators + `.env.example`
   entries — never reuse `DATABASE_URL`.
3. Its own `prisma/<name>/schema.prisma` + `migrations/` dir.
4. No hidden cross-database joins. If two stores must agree, do it in an
   explicit service function with its own test.
5. One ADR documenting why a second store is needed at all.
