# Threat model: SSC Insight

<!-- threat-model-format: 1 -->

## System

SSC Insight is a private per-account web workspace for SSC CGL Tier 2 aspirants: mock tracking and analytics, study planning, an encrypted journal, cloud files, optional AI coaching, a remote MCP endpoint, and account backups.
It runs as a Next.js 16 App Router application on Node.js with PostgreSQL (Prisma) and a private S3-compatible bucket; self-hosted Better Auth stores users, sessions, credentials, two-factor data, and passkeys in the app-owned `ssc_insight` schema.
One public deployment serves many isolated accounts; there are no shared or guest records, and data moves between accounts only through a reviewed backup. There is no custom administrator panel UI, but Better Auth's admin plugin is enabled with role-gated `/api/auth/admin/*` endpoints for privileged moderators and administrators.
The deployment owner operates the environment, database, and bucket and holds server-side encryption keys; the app is exposed to the public internet as a single shared deployment (assumed).
Tests (`tests/`), documentation, and operator scripts (`scripts/`) do not ship in the Next.js runtime.

## Principals

- P1 Anonymous internet caller: any unauthenticated client. Controls: unauthenticated HTTP to public routes (site pages, sign-in pages, `/api/auth/*`, `/api/health`, public share URLs, bearer guesses for cron and MCP). Trusted for: nothing.
- P2 Public share-link holder: anyone possessing a share URL. Controls: the token in the URL and request timing. Trusted for: read-only metadata and bytes of the one shared file while the link is live.
- P3 MCP access-token client: an external model or script holding an account's bearer token. Controls: token value, JSON-RPC tool selection, tool arguments, confirmation phrase and token. Trusted for: the token owner's read tools; write tools only with a valid payload-bound confirmation from the owner.
- P4 Signed-in account owner: an aspirant with a verified session. Controls: session cookie, request bodies and queries for their account, own backups, AI provider settings and keys, journal content, and MCP tokens. Trusted for: their own workspace data only; not other accounts, roles, or owner reassignment.
- P5 Privileged application role: an account granted `moderator` or `admin` in `User.role`. Controls: authenticated requests to Better Auth's admin plugin endpoints (`/api/auth/admin/*`) allowed by its role statements: moderator may list/get/ban users and list/revoke sessions; admin holds the full admin statement set including role grants, password/email changes, session revocation, user deletion and impersonation. Trusted for: the operations its role grants over other accounts; not for reading private content through application surfaces or bypassing Better Auth's session checks.
- P6 Deployment operator (assumed single self-hosting operator): whoever configures and runs the deployment. Controls: environment variables, database credentials, bucket keys, journal key ring, and migration script flags. Trusted for: infrastructure and data at rest (the server holds decryption keys); not for changing application ownership rules.

## Assets

- A1 Account identities and sessions: password hashes, TOTP secrets and backup codes, passkeys, OAuth tokens, and Better Auth session rows.
- A2 Per-account tracker, planner, settings, search, and notification records.
- A3 Private journal entries, check-ins, collections, and sealed letters.
- A4 Cloud file objects, folder layout, storage quota, and share-link tokens.
- A5 AI provider credentials, AI usage/run records, and opt-in knowledge indexes.
- A6 MCP access tokens and confirmation keys, plus audit trails.
- A7 Backup export/import payloads and recoverable Trash records.
- A8 Deployment secrets and environment configuration: database URL, bucket keys, auth secret, cron secret, AI deployment key, and journal key ring.

## Wanted

- W1 A signed-in account reads or mutates another account's tracker, planner, journal, files, AI knowledge, or Trash through id, query, body, backup fields, or client-cache data left by the previous account after sign-out. Where: S3, S4, S5, S6, S8, S11. Why: per-account isolation is the core privacy boundary. (assumed)
- W2 A caller obtains or extends a session without valid credentials or without completing an enabled second factor, keeps using a banned or expired session or MCP token, gains a role beyond the closed set or an inferior role acts on an administrator, or exceeds cross-instance auth throttling to guess credentials/OTP codes. Where: S1, S2, S7. Why: the session gate protects every private surface. (assumed)
- W3 A state-changing API request bypasses cross-origin, session, or body validation because a handler or transport skips the shared guard chain. Where: S1, S2, S3. Why: CSRF and authentication must hold at every entry point. (assumed)
- W4 Journal plaintext or AI provider credentials are disclosed through an API, log, diagnostic output, prompt context, knowledge index, or backup without the required opt-in. Where: S2, S4, S6, S8, S10. Why: database-only disclosure is the stated encryption boundary. (assumed)
- W5 A bucket object is read or written without ownership: prefix escape, forged completion claim, signed URL misuse, share-token enumeration, or serving a trashed/expired link. Where: S5. Why: the bucket is private and keys are server-minted. (assumed)
- W6 An MCP client exceeds token scope or performs a write without the owner's bound confirmation (wrong phrase, payload swap, different tool or owner, expired token). Where: S7. Why: MCP write access is human-confirmed and token-scoped. (assumed)
- W7 A backup import silently replaces workspace data without a matching preview fingerprint and explicit Replace confirmation, or a journal export/import or legacy import crosses its opt-in or ownership boundary. Where: S8, S10. Why: recovery must never be a silent destructive or cross-account operation. (assumed)
- W8 A user-supplied AI endpoint or provider response reaches a private/internal address (SSRF) or causes a domain write without the user's explicit reviewed apply action. Where: S6. Why: provider endpoints are untrusted and AI output is data, not authorization. (assumed)

## Not wanted

- N1 SSRF DNS-rebinding TOCTOU between guard resolution and fetch connection (a rebinding hostname passes validation then resolves to a private IP). Reason: accepted residual risk; mitigation and the future IP-pinning fix are documented. Source: `docs/security.md` "Residual risks (accepted, with reasons)".
- N2 CSP `'unsafe-inline'` in production `script-src`. Reason: accepted Next.js constraint without nonce plumbing; other directives remain strict. Source: `docs/security.md` "Residual risks (accepted, with reasons)".
- N3 Per-instance rate limits when Upstash is not configured, causing multi-instance undercounting. Reason: accepted deployment-configuration risk bounded by the breaker and daily budget. Source: `docs/security.md` "Residual risks (accepted, with reasons)".
- N4 Database-only disclosure of journal content or AI credentials by the deployment operator, or findings expecting zero-knowledge/end-to-end journal encryption. Reason: the application holds the keys and database-only disclosure is the stated protection boundary. Source: `docs/journal.md`, `docs/security.md`.
- N5 Migrated Neon Auth sessions, verification tokens, or TOTP/backup codes not continuing to work after import. Reason: these rows are deliberately never imported; users sign in anew and re-enroll two-factor. Source: `docs/auth-migration.md`, `scripts/migrate-neon-auth.mjs`.

## Validation

- V1 A finding names the principal, the exact request or input, the route and handler/service path, the failed check or missing check, and the affected asset. Live auth, database, or bucket claims also need an executed proof against a disposable stack or database branch, never production accounts.
- V2 Cross-account findings must show where the owner filter is missing or replaceable, or where missing and foreign ids produce distinguishable responses; check `npx tsx --test tests/ownership.test.ts tests/attempt-persistence.test.ts tests/search-core.test.ts` and `npm test`.
- V3 Session/auth findings must show a production-reachable bypass of session verification, ban handling, role parsing, or the dev-bypass production gate; check `npx tsx --test tests/session-guard.test.ts tests/auth-config.test.ts tests/auth-roles.test.ts tests/auth-surface-contract.test.ts tests/passkey-contracts.test.ts tests/email-auth-contracts.test.ts`, `npm run test:integration`, and `npm run test:browser:auth` on disposable data.
- V4 Origin/CSRF findings must show a cross-origin `Origin` accepted past the proxy, `defineRoute`, or `readBody` on a state-changing path; check `npx tsx --test tests/origin-core.test.ts tests/middleware-utils.test.ts`.
- V5 Journal and credential findings must show ciphertext accepted under wrong owner/AAD binding, or plaintext exposed through a surface that should exclude it; check `npx tsx --test tests/journal.test.ts tests/journal-backup-v8.test.ts tests/ai-crypto.test.ts tests/ai-credential-safety.test.ts`.
- V6 Storage and share findings must name the exact object key or token and show a prefix, ownership, expiry, Trash, or signature check bypass; check `npx tsx --test tests/storage-share.test.ts tests/storage-intents.test.ts tests/files-presign.test.ts tests/storage-keys.test.ts tests/storage-config.test.ts` and `npm test`.
- V7 MCP findings must show a write reachable with a read token or an accepted confirmation whose payload, tool, owner, or expiry binding differs; check `npx tsx --test tests/mcp.test.ts tests/mcp-tools.test.ts tests/token-contracts.test.ts`.
- V8 Backup and recovery findings must show a Replace or journal operation proceeding without the required preview fingerprint, confirmReplace, or separate opt-in, or a foreign/missing Trash record distinguishable from a valid one; check `npx tsx --test tests/backup.test.ts tests/trash.test.ts tests/journal-backup-v8.test.ts`.
- V9 AI findings must show the user-supplied URL/DNS answer reaching a blocked address past the SSRF guards, or an AI route mutating domain records without a reviewed apply/save path; check `npx tsx --test tests/ai-ssrf.test.ts tests/ai-prompt-security.test.ts tests/ai.test.ts tests/plan-import.test.ts`.
- V10 Limit, logging, or secret findings must show a bounded input accepted over its cap, a limiter allowing unconditionally on failure, or a secret/environment value appearing in a response or log; check `npx tsx --test tests/rate-limit-core.test.ts tests/rate-limit-wiring.test.ts tests/env.test.ts tests/error-log.test.ts`.

## Surfaces

### S1 Sign-in, sessions, and roles

- paths: `src/app/api/auth/**`, `src/app/auth/complete/**`, `src/features/auth/**`
- reached by: P1, P4, P5
- input: sign-up/sign-in payloads, admin plugin requests, OAuth callbacks, email OTP codes, TOTP and passkey assertions, session cookies, and role-bearing requests.
- invariants:
  - I1 Better Auth requires a secret of at least 32 characters (rejecting placeholder/example values and fewer than 8 distinct characters) and a parsed absolute base URL, otherwise it throws `AUTH_NOT_CONFIGURED`; passwords are 8–128 characters, trusted origins derive from deployment URLs, and Google is registered only when both OAuth variables exist. Enforced: `src/features/auth/server.ts` `createAuthServer`, `src/platform/env-core.ts` `authSecretProblem`.
  - I2 Roles are the closed set `user`, `moderator`, `admin` with default `user`; unknown stored roles parse to null, and `requireRole`/`requirePermission` fail closed with 403, including for an empty role list. Enforced: `src/features/auth/roles.ts` `parseRole`, `src/features/auth/require-role.ts` `requireRole`.
  - I3 Session identity comes only from a server-verified Better Auth session; missing, invalid, and banned-active sessions return the same 401, auth-backend failure returns sanitized 503, and an active ban respects `banExpires`. Enforced: `src/features/auth/session-policy.ts` `verifiedUser`, `src/features/auth/require-user.ts` `requireUser`.
  - I4 The local dev bypass is active only when `DEV_AUTH_BYPASS` is truthy and `NODE_ENV !== "production"`, and its fixed user has the `user` role. Enforced: `src/platform/env-core.ts` `devBypassActive`, `src/features/auth/dev-bypass.ts` `devBypassUser`.
  - I5 Auth POSTs are cloned through `readBody` (same-origin and byte cap) before Better Auth handles them; responses carry `Cache-Control: private, no-store` and `Vary: Origin`, and auth failures return a safe 503. Enforced: `src/app/api/auth/[...all]/route.ts` `handle`.
  - I6 Automated auth email sends OTP mail through Resend without logging the code, API key, or provider error details. Enforced: `src/features/auth/email-delivery.ts` `sendAuthEmail`.
  - I52 Better Auth admin plugin endpoints under `/api/auth/admin/*` require a verified session and apply the closed role statements: `user` none, `moderator` only user list/get/ban and session list/revoke, `admin` the full `adminAc` set. Enforced: `src/features/auth/roles.ts` `ROLES`, `src/features/auth/server.ts` `createAuthServer`.
  - I53 For an account with TOTP enabled, Better Auth session creation is allowed only on `/sign-in/email` (challenged by the two-factor plugin), `/two-factor/*` verification, and `/change-password` (existing session + current password, re-mints a replacement session after `revokeOtherSessions`); email OTP, OAuth callback/ID-token (`/sign-in/social`), passkey, and admin impersonation fail closed with `TWO_FACTOR_REQUIRED`. Email-OTP sign-in on a TOTP account is rejected in `hooks.before` only after the submitted code verifies, before unverified-account credentials can be revoked. Password reset revokes every existing session. Enforced: `src/features/auth/server.ts` `createAuthServer`.
  - I54 Non-admin callers cannot target an `admin` account through admin ban/unban/session-list/session-revoke endpoints: missing or non-string ids are rejected with 400 `INVALID_TARGET` before coercion, and admin targets return 403 `ADMIN_TARGET_FORBIDDEN`. Enforced: `src/features/auth/server.ts` `createAuthServer` (`hooks.before`).
- sinks: auth tables (including shared `RateLimit` counters), session cookies, role assignment, OTP email delivery, admin plugin user/session operations.

### S2 Request pipeline and API guards

- paths: `src/proxy.ts`, `src/platform/route-handler.ts`, `src/platform/http/**`, `src/platform/origin-core.ts`, `src/platform/middleware-utils.ts`, `src/platform/rate-limit*.ts`, `src/platform/audit.ts`
- reached by: P1, P2, P3, P4
- input: HTTP method, path, `Origin` and other headers, cookies, body bytes/JSON, request rate, and unknown API paths.
- invariants:
  - I7 The proxy rejects a cross-origin `Origin` on `/api/*` routes that rely on it, keeps auth and health reachable during maintenance, and redirects private pages when the session cookie is absent without treating cookie existence as authentication. Enforced: `src/proxy.ts` `proxy`, `src/platform/origin-core.ts` `isSameOrigin`.
  - I8 `defineRoute` checks same-origin before session resolution, requires `requireUser()` unless `auth: "public"`, applies read/write rate limits unless disabled, and only then calls the handler. Enforced: `src/platform/route-handler.ts` `defineRoute`.
  - I9 `readBody` re-checks same-origin against Host, requires a JSON content type, enforces declared and streamed byte caps (64 KiB default), and rejects malformed JSON. Enforced: `src/platform/http/server-http.ts` `readBody`.
  - I10 Rate limiting combines an in-memory L1 bucket with Upstash L2 when configured, a breaker, and daily budget; missing L2 or limiter failures degrade to L1 and never to unconditional allow, and denials stop before the handler. Enforced: `src/platform/rate-limit.ts` `consumeRateLimit`, `src/platform/rate-limit-core.ts` `resolveLimiterOutcome`.
  - I11 Thrown route errors normalize to safe API error codes/messages without stack traces or database driver strings; audit entries carry operation codes and stable ids, and API envelopes are marked `private` with `Vary: Origin`. Enforced: `src/platform/http/server-http.ts` `apiError`, `src/platform/audit.ts` `audit`.
- sinks: request dispatch, session resolution, rate-limit budgets, error and audit logs.

### S3 Owned workspace APIs

- paths: `src/app/api/mock-attempts/**`, `src/app/api/exams/**`, `src/app/api/plan/**`, `src/app/api/plans/**`, `src/app/api/tasks/**`, `src/app/api/todos/**`, `src/app/api/settings/**`, `src/app/api/analytics/**`, `src/app/api/search/**`, `src/app/api/appearance/**`, `src/app/api/notifications/**`, `src/app/api/workspace/**`, `src/app/api/error-log/**`
- reached by: P4
- input: signed-in users' JSON bodies, record ids, filters, search queries, pagination cursors, and dates.
- invariants:
  - I12 Handlers in these workspace routes run through `defineRoute`, so session verification, CSRF checks, and normalized errors run before domain logic, and all but the bounded `/api/error-log` POST use the shared read/write rate limiter; owner identity comes from the verified session. Enforced: `src/platform/route-handler.ts` `defineRoute`, `src/app/api/error-log/route.ts` `POST`.
  - I13 Tracker lookups and writes include the session `userId` in the query; a foreign or missing attempt is not distinguished. Enforced: `src/features/attempts/server/attempt-repository.ts` `getAttempt`, `src/features/attempts/server.ts` `createAttempt`, `src/features/attempts/server/prisma-store.ts` `prismaAttemptStore`.
  - I14 Search receives the session `userId`, filters each searched table by it, and caps query length and page size. Enforced: `src/platform/search.ts` `runSearch`, `src/platform/search-core.ts` `SEARCH_LIMIT_MAX`.
- sinks: tracker attempts, planner/task rows, settings, analytics/search results, notifications.

### S4 Private journal

- paths: `src/app/api/journal/**`, `src/features/journal/**`
- reached by: P4
- input: journal entry fields, dates, collection names/ids, check-ins, sealed letter content and opening dates, prompts, and reset requests.
- invariants:
  - I15 Journal payloads are encrypted with AES-256-GCM using HKDF-separated per-owner/per-purpose keys and AAD binding version, key id, owner, purpose, and record binding; decryption rejects malformed versions, IV/tag shapes, or AAD mismatches. Enforced: `src/features/journal/crypto-core.ts` `encryptJournal`, `decryptJournal`.
  - I16 Journal services require a `userId` and filter their queries by owner; opening a letter is owner-scoped and refused before its `opensOn` date. Enforced: `src/features/journal/service.ts` `loadJournalDay`, `openCapsule`.
  - I17 Capsule listings select only metadata and title ciphertext, never letter ciphertext; sealed bodies are returned only by the due-date-checked open path. Enforced: `src/features/journal/service.ts` `listCapsules`, `openCapsule`.
  - I18 Every journal API route uses `defineRoute` with a verified-session envelope; journal content is absent from MCP tools, AI knowledge indexing, search, and diagnostic outputs. Enforced: `src/app/api/journal/route.ts` `GET`, `src/features/ai/rag/indexer.ts` `indexCloudDocument`.
- sinks: encrypted journal/check-in/collection/capsule rows and journal exports.

### S5 Cloud files, folders, and public shares

- paths: `src/app/api/files/**`, `src/app/api/folders/**`, `src/app/api/share/**`, `src/app/api/public/share/**`, `src/app/api/storage/**`, `src/app/s/**`, `src/features/storage/**`
- reached by: P1, P2, P4
- input: multipart uploads, presign/complete claims (name, content type, byte size, sha256, object key, folder id), file and folder ids, share tokens, and expiry choices.
- invariants:
  - I19 Storage keys are minted server-side under an opaque owner prefix `v1/<owner-hash>/` derived from the caller id; completion requires the expected owner prefix and treats a foreign key as 404. Enforced: `src/features/storage/keys-core.ts` `objectKey`, `objectKeyPrefix`, `src/features/storage/presign-core.ts` `completeDecision`.
  - I20 Presign refuses unsupported types, over-limit sizes, or over-quota claims before signing, records an upload intent, and requires an owned folder for folder claims. Enforced: `src/app/api/files/presign/route.ts` `POST`, `src/features/storage/presign-core.ts` `presignDecision`.
  - I21 Completion verifies object size and owner prefix, re-checks byte length and hash, sniffs allowed MIME, requires an owned folder, and deletes the object when verification fails; direct uploads enforce declared and parsed size caps. Enforced: `src/app/api/files/complete/route.ts` `POST`, `src/features/storage/server/file-upload.ts` `readUpload`.
  - I22 File and folder repository operations include `userId` and `deletedAt: null`; foreign or missing files/folders share the same 404. Enforced: `src/features/storage/server/prisma-file-repository.ts` `getOwnedFile`, `src/app/api/files/[id]/route.ts` `PATCH`.
  - I23 Public share responses use short-lived signed GET URLs, never expose object key, hash, or owner, shape-check the token before querying, and return one uniform 404 for missing, expired, or trashed links. Enforced: `src/features/storage/server/bucket-client.ts` `signedGetUrl`, `src/features/storage/share-core.ts` `isValidShareToken`, `src/features/storage/server/share-repository.ts` `resolvePublicShare`, `src/app/api/public/share/[token]/route.ts` `GET`.
  - I24 Share creation/revocation is transactionally owner-scoped and re-sharing mints a new token that invalidates the previous link; expiry presets are validated and default to seven days. Enforced: `src/features/storage/server/share-repository.ts` `upsertShare`, `deleteShare`, `src/features/storage/share-core.ts` `expiresAtFor`.
- sinks: private bucket PUT/GET/DELETE, CloudFile/CloudShare rows, signed GET URLs.

### S6 AI provider, chat, and knowledge

- paths: `src/app/api/ai/**`, `src/features/ai/**`
- reached by: P4
- input: chat prompts and attachments, provider base URL/protocol/model/API key, embedding settings, plan documents, and knowledge-source ids.
- invariants:
  - I25 User-supplied provider endpoints pass scheme/host validation and DNS/IP checks that block loopback, private, link-local, CGNAT, and comparable ranges; stored provider URLs are re-validated before each call. Enforced: `src/features/ai/ssrf-core.ts` `assertSafeBaseUrlShape`, `src/features/ai/ssrf.ts` `assertSafeBaseUrl`, `src/features/ai/resolve.ts` `resolveAiConfig`.
  - I26 Personal provider API keys are stored AES-256-GCM encrypted and returned only as a four-character hint; an unusable personal credential is not silently replaced by the deployment key. Enforced: `src/features/ai/crypto-core.ts` `encryptCredential`, `src/features/ai/credentials.ts` `describeAiCredential`, `src/features/ai/resolve.ts` `resolveAiConfig`.
  - I27 AI routes require a verified session; AI-generating routes consume the AI limiter (personal-key requests bypass app AI rate caps) and chat reserves usage before launching a durable run. Enforced: `src/app/api/ai/chat/route.ts` `POST`, `src/platform/rate-limit.ts` `consumeRateLimit`, `src/platform/rate-limit-core.ts` `decideRateLimit`.
  - I28 Plan-import returns a parsed draft and never writes a plan or task; schedule templates and model output stay drafts until the user saves them through the plan APIs. Enforced: `src/app/api/ai/plan-import/route.ts` `POST`.
  - I29 Prompt-boundary inputs strip unsafe characters and escape JSON angle brackets before reaching provider messages. Enforced: `src/features/ai/sanitize-core.ts` `stripUnsafeChars`, `escapeJsonAngleBrackets`.
  - I30 Cloud-document indexing resolves only owner-scoped cloud files and never reads journal entries, notes, credentials, or other accounts. Enforced: `src/features/ai/rag/indexer.ts` `indexCloudDocument`.
- sinks: outbound provider HTTP requests, credential ciphertext, AI run/usage rows, knowledge index chunks.

### S7 MCP endpoint and access tokens

- paths: `src/app/api/mcp/**`, `src/app/api/connections/**`, `src/features/mcp/**`
- reached by: P3, P4
- input: bearer token, JSON-RPC tool name and arguments, confirmation phrase/token, token creation/revocation requests, and tool-call timing.
- invariants:
  - I31 `/api/mcp` exports only POST, validates the `ssc_mcp_` bearer shape before any database query, resolves the token's SHA-256 against live tokens with one 401 for unknown/revoked/expired values or a missing/actively-banned owner (checked before `lastUsedAt` updates), and takes `ToolContext.userId` from the token row, never tool arguments. Enforced: `src/features/mcp/auth.ts` `resolveMcpToken`, `src/app/api/mcp/route.ts` `POST`.
  - I32 Tokens use 32 random bytes, are stored only as a SHA-256 hash plus a four-character hint, and an account may hold at most ten active tokens. Enforced: `src/features/mcp/token-core.ts` `mintMcpToken`, `hashMcpToken`, `src/features/mcp/tokens.ts` `liveMcpTokenByHash`.
  - I33 Read-scope tokens are refused write tools before any prompt; write tools require `gateWrite` to verify the exact `I CONFIRM` phrase and an HMAC over user, tool, payload hash, and a five-minute expiry against the payload being submitted. Enforced: `src/features/mcp/run.ts` `runTool`, `src/features/mcp/gate.ts` `gateWrite`, `src/features/mcp/confirm-core.ts` `verifyConfirmation`.
  - I34 Token management lives under session-guarded `/api/connections` routes, not the public `/api/mcp` classification; creation returns the secret once and listing exposes only hints. Enforced: `src/app/api/connections/route.ts` `GET`, `POST`, `src/features/mcp/tokens.ts` `createMcpToken`, `listMcpTokens`.
  - I35 After token resolution, MCP requests consume the account's normal rate classes keyed by the token owner. Enforced: `src/app/api/mcp/route.ts` `POST`, `src/platform/rate-limit.ts` `consumeRateLimit`.
- sinks: MCP tool dispatch to domain services, MCP token rows, audit log entries.

### S8 Backup and Trash recovery

- paths: `src/app/api/backup/**`, `src/features/backup/**`, `src/app/api/trash/**`, `src/features/recovery/**`
- reached by: P4
- input: uploaded JSON backup files (formats 1–8), import options (preview, mode, fingerprint, confirmReplace, applyTarget, applyJournal), export query options, and Trash ids/actions.
- invariants:
  - I36 Backup transport and schema caps hold: request body at most `BACKUP_MAX_BYTES + 256 KiB`, backup file at most 4 MiB, at most 10,000 attempts, unknown newer versions refused, and CSV export text is rejected by the JSON import schema. Enforced: `src/features/backup/backup-plan.ts` `BACKUP_REQUEST_MAX_BYTES`, `parseBackup`, `parseImportRequest`.
  - I37 Preview performs no writes; commit requires the matching SHA-256 preview fingerprint (stale preview rejected with 409), and Replace additionally requires `confirmReplace: true`. Enforced: `src/features/backup/server/backup-repository.ts` `importBackup`.
  - I38 Journal export requires explicit `includeJournal=true` (absent from CSV and capped at 4 MiB), journal import requires separate `applyJournal: true`, and tracker Replace leaves planner and journal data intact. Enforced: `src/app/api/backup/route.ts` `GET`, `src/features/backup/backup-plan.ts` `parseImportRequest`, `src/features/backup/server/backup-repository.ts` `importBackup`.
  - I39 Backups exclude email, owner ids, auth credentials, AI credentials/usage, cloud files, device-local conversations, and Trash; imports write into the signed-in account and never reassign ownership or provider account tables. Enforced: `src/features/backup/server/backup-repository.ts` `exportBackup`, `importBackup`.
  - I40 Trash operations are owner-scoped by `userId`, retention derives from `deletedAt + TRASH_RETENTION_MS` (15 days), and expired records are hidden from Trash and refused on restore. Enforced: `src/features/recovery/trash-service.ts` `listTrash`, `restoreTrash`, `src/features/recovery/retention.ts` `isTrashExpired`.
- sinks: backup JSON export, database import/Replace/deletes, Trash restore/purge, storage object cleanup.

### S9 Public and operational routes

- paths: `src/app/api/health/**`, `src/app/api/cron/**`, `src/app/api/status/**`, `src/app/api/*path*/route.ts`
- reached by: P1, P4
- input: health query parameters, cron bearer secret guesses, status sweep requests, and unknown API paths/methods.
- invariants:
  - I41 `/api/health` is public and never rate-limited; it reports reachability and environment variable names/statuses only, never environment values. Enforced: `src/app/api/health/route.ts` `GET`.
  - I42 `/api/cron/trash-cleanup` fails closed with 503 when `CRON_SECRET` is unset, compares the bearer secret with `timingSafeEqual`, and bounds cleanup by batch count and time budget. Enforced: `src/app/api/cron/trash-cleanup/route.ts` `GET`, `secretMatches`.
  - I43 The status sweep is session-guarded and read-rate-limited, caches per account, and issues only non-mutating probes (GET, 405 method checks, anonymous auth-gate checks). Enforced: `src/app/api/status/check/route.ts` `GET`, `src/features/status/sweep.ts` `runSweep`.
  - I44 Unknown `/api/*` requests pass through `defineRoute` and return the normalized JSON 404 envelope rather than an HTML page. Enforced: `src/app/api/[...path]/route.ts` `GET`.
- sinks: health metadata, cleanup deletion/storage reclaim, probe self-requests, JSON error responses.

### S10 Configuration, headers, and legacy identity import

- paths: `src/platform/env*.ts`, `scripts/migrate-neon-auth.mjs`, `next.config.ts`
- reached by: P6
- input: deployment environment variables, build phase configuration, and legacy `neon_auth` rows read during the one-time import.
- invariants:
  - I45 Environment variables are declared in one contract with validation; reports and health output carry names and statuses, never values; dev bypass cannot activate in production. Enforced: `src/platform/env-core.ts` `validateEnv`, `formatEnvReport`, `src/features/auth/server.ts` `createAuthServer`.
  - I46 Production responses carry HSTS, `X-Frame-Options: DENY`, CSP with `frame-ancestors 'none'`, `object-src 'none'`, and `base-uri 'none'`, adding storage host directives only when storage is configured. Enforced: `next.config.ts` `productionHeaders`, `headers`.
  - I47 Legacy import is dry-run by default; `--apply` runs in one transaction with `ON CONFLICT DO NOTHING` inserts and before/after count assertions, reads `neon_auth` with SELECT only, normalizes emails (trim, lowercase, NFC), and aborts on target email collisions or source/target drift (reports carry ids and field names only, never emails, hashes, or tokens). Enforced: `scripts/migrate-neon-auth.mjs` `parseArgs`, `runImport`, `src/features/auth/neon-import-core.ts` `buildImportPlan`, `emailCollisions`, `driftMismatches`.
  - I48 Legacy import never copies sessions, verification tokens, or TOTP/backup rows and prints no emails, password hashes, tokens, or connection strings. Enforced: `scripts/migrate-neon-auth.mjs` `printPlanReport`, `main`, `src/features/auth/neon-import-core.ts` `buildImportPlan`.
- sinks: process environment and validated config, HTTP security headers, app-owned auth table inserts.

### S11 Pages and client shell

- paths: `src/app/(workspace)/**`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/(auth)/**`, `src/app/maintenance/page.tsx`
- reached by: P1, P4
- input: page URLs and dynamic route/search parameters, cookies, stored theme preference, and client-component interactions.
- invariants:
  - I49 The workspace layout and every workspace page call `requireUser()` on the server before rendering, and public auth pages redirect already signed-in visitors to the workspace. Enforced: `src/app/(workspace)/layout.tsx` `WorkspaceLayout`, `src/app/(workspace)/journal/page.tsx` `JournalPage`, `src/app/(auth)/sign-in/page.tsx` `SignInPage`.
  - I50 AI answer Markdown renders through `react-markdown` without raw HTML, filters link schemes to http(s), mailto, root-relative, or fragment, and isolates external links with `noopener noreferrer`. Enforced: `src/app/(workspace)/ask/_ask/ask-markdown.tsx` `AskMarkdown`, `SAFE_HREF`.
  - I51 The root layout injects only the constant `THEME_PREFS_SCRIPT`, and the workspace layout sets `robots: noindex, nofollow`. Enforced: `src/app/layout.tsx` `RootLayout`, `src/platform/theme-style.ts` `THEME_PREFS_SCRIPT`.
- sinks: server-rendered account data in HTML/RSC payloads, client fetches to account APIs, AI Markdown DOM, stored appearance preferences.

## Global invariants

- G1 Ownership identity comes from a verified session (`requireUser`) or an MCP token row, never from a body, query, tool argument, or backup field. Enforced: `src/features/auth/require-user.ts` `requireUser`, `src/features/mcp/auth.ts` `resolveMcpToken`.
- G2 Account-owned lookups include the session `userId` in their filters; foreign and missing record ids share the same 404 response. Enforced: `src/features/storage/server/prisma-file-repository.ts` `getOwnedFile`, `src/app/api/files/[id]/route.ts` `PATCH`.
- G3 Route handlers authenticate independently of the proxy's cookie-existence pre-check; public routes are explicitly declared `auth: "public"` or token-authenticated. Enforced: `src/platform/route-handler.ts` `defineRoute`, `src/features/auth/require-user.ts` `requireUser`.
- G4 Cross-origin `Origin` values are rejected on API requests, whatever the method, by the proxy or the route/body guard; responses set `Vary: Origin` and no CORS allow header grants a third-party browser access. Enforced: `src/platform/origin-core.ts` `isSameOrigin`, `src/platform/http/server-http.ts` `apiError`.
- G5 Account API responses are marked private (`private, no-store` by default, or a private `max-age` only where a route declares it); environment reports, access logs, audit entries, and health output omit secrets, environment values, and journal content. Enforced: `src/platform/http/server-http.ts` `ok`, `okCached`, `src/platform/env-core.ts` `formatEnvReport`, `src/platform/audit.ts` `audit`.
- G6 Journal content and AI credentials are encrypted at rest with server-held keys; decryption stays server-only and key material is never logged. Enforced: `src/features/journal/crypto-core.ts` `parseJournalKeyRing`, `src/features/ai/crypto-core.ts` `credentialKey`.
- G7 Rate limiting uses L1 plus optional L2 with a breaker and daily budget; limiter failure degrades to L1 rather than unconditional allow. Enforced: `src/platform/rate-limit.ts` `consumeRateLimit`, `src/platform/rate-limit-core.ts` `resolveLimiterOutcome`.
- G8 The development auth bypass and misconfigured auth server cannot be active in production builds: production ignores `DEV_AUTH_BYPASS` and missing auth configuration throws. Enforced: `src/platform/env-core.ts` `devBypassActive`, `src/features/auth/server.ts` `createAuthServer`.
