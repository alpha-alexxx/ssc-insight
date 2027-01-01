---
title: Data Model
status: Active
phase-introduced: 4
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [codebase-audit.md, api-contracts.md, ../data-and-storage.md]
---

# Data Model — SSCINSIGHT

Engine: PostgreSQL (Neon), single schema `ssc_insight`, accessed exclusively
through Prisma 7.10 with a driver-adapter matrix (Neon serverless default,
`pg` for self-hosted dev). Client generated to `src/generated/prisma`,
consumed via the `server-only` singleton in `src/platform/db.ts`.
36 models, 9 enums, 34 migrations (counts grep-verified 2027-01-01, correcting
the Phase 1 audit's 26-model baseline). The Better Auth migration
`20270101130000_better_auth` is additive: it creates the six auth tables and never
touches `neon_auth`.

## Ownership model

The app owns identity in `ssc_insight` through six Better Auth tables added
by migration `20270101130000_better_auth` (`User`, `Session`, `Account`,
`Verification`, `TwoFactor`, `Passkey`). Better Auth's Prisma adapter writes
them; `User.id` is the owner key carried as `userId: String` on every domain
model. Ownership is still enforced by scoping every query in feature
repositories (`where: { …, userId }`), never by client-supplied ids.
`PlanItem` and `CloudShare` denormalize `userId` so reads can scope without a
join; domain tables intentionally carry no foreign keys to the auth tables.

Auth-table details:

- **User**: `id`, `name`, `email` (unique), `emailVerified`, `image`,
  `createdAt`, `updatedAt`, plus Better Auth plugin fields.
  `role`, `banned`, and `twoFactorEnabled` are **nullable with database
  defaults** (`role` default `"user"`, `banned`/`twoFactorEnabled` default
  `false`), and `banReason`/`banExpires` are nullable — mirroring Better
  Auth's declared schema so its runtime schema check stays clean. Missing
  role means least privilege; unknown stored roles are denied.
- **Session**: session rows keyed by unique `token` with `expiresAt`,
  `ipAddress`, `userAgent`, `userId` FK, and optional `impersonatedBy`;
  cascade-deleted with the user.
- **Account**: credential and OAuth linkage per user — `providerId`
  (`credential` or `google`) + `accountId` (for Google this is the OAuth
  subject), optional tokens/expiry/scope, and `password` (credential hash
  only; imported legacy hashes are copied byte-for-byte). Cascade-deleted
  with the user.
- **Verification**: short-lived verification value keyed by `identifier`.
- **TwoFactor**: TOTP `secret`, `backupCodes`, verification/lockout fields,
  `userId` FK.
- **Passkey**: WebAuthn credentials per user — `credentialID`, `publicKey`,
  `counter`, `deviceType`, `backedUp`, optional `transports`, `aaguid`,
  display `name`; `userId` FK.

The retired managed `neon_auth` schema is a **read-only legacy archive**:
never write to, reset, or drop it. The one-time import preserving `User.id`,
credential hashes, and Google linkage is documented in
[docs/auth-migration.md](../auth-migration.md).

## Model inventory

| Model                 | Line | Purpose                                                                                      |
| --------------------- | ---: | -------------------------------------------------------------------------------------------- |
| MockAttempt           |   78 | One mock-test attempt: scores, marking snapshot, rank/percentile, soft delete (15-day trash) |
| SubjectResult         |  119 | Per-subject scores (questions/correct/incorrect, qualifying flag); composite PK with attempt |
| CustomExam            |  143 | User-defined exam, tier patterns as JSON; soft delete                                        |
| TrackerSettings       |  167 | One row per user (`userId @id`): active exam/tier, targets envelope, preferences             |
| UserAppearance        |  186 | Per-user theme, appearance, density, and mode choice (`userId @id`)                          |
| WorkspaceNotification |  205 | Durable outcomes only; idempotent via `(userId, sourceKey)`                                  |
| AiUsage               |  226 | AI audit/quota ledger per feature/day — **no prompts/responses; excluded from backups**      |
| AiRun                 |  254 | Owner-scoped background AI run lifecycle + bounded final result; never prompts/credentials   |
| AiCredential          |  286 | Per-user AI provider config; API key AES-256-GCM encrypted + 4-char hint                     |
| ErrorLog              |  329 | Error log deduped by SHA-256 fingerprint; resolved rows purged after 90 days                 |
| PlanTaskProgress      |  367 | Progress on the static 50-day plan, deterministic `taskKey`                                  |
| PlanDayProgress       |  388 | Per-plan-day checklists and notes                                                            |
| PersonalTask          |  405 | User tasks (title/due/category/priority/status, group FK, subtasks JSON, soft delete)        |
| TodoGroup             |  432 | Named task groups with drag order; unique per user                                           |
| TodoMutation          |  450 | Idempotency ledger for task mutations (payload hash + result)                                |
| StudyPlan             |  471 | User-authored/imported multi-day schedule                                                    |
| PlanItem              |  500 | One dated row of a StudyPlan (`startMinute` = minutes after IST midnight)                    |
| CloudFile             |  557 | S3 object index/quota/retention; dedupe per-owner sha256; soft delete                        |
| CloudShare            |  613 | One public read-only share per file (random token, optional expiry)                          |
| CloudFolder           |  641 | Virtual folder tree only — bucket keys stay flat                                             |
| CloudFileUploadIntent |  668 | Presigned large-upload ledger; reaped by storage-cleanup cron                                |
| ApiCheckDay           |  693 | Daily status-check aggregates per (owner, route, IST day)                                    |
| McpToken              |  736 | MCP bearer tokens: SHA-256 digest only, scope, revoke/expiry                                 |
| JournalEntry          |  759 | Encrypted journal entry per (user, collection, date)                                         |
| JournalQuestion       |  774 | Daily journal question assignment                                                            |
| JournalCapsule        |  788 | Time capsule: ciphertext + `opensOn`, `openedAt`                                             |
| JournalCollection     |  804 | Encrypted collection metadata                                                                |
| JournalCheckin        |  814 | Encrypted daily check-in, one per (user, date)                                               |
| AiKnowledgeSource     |  830 | Owner-scoped RAG source (cloud document or study plan); never journal or credentials         |
| AiKnowledgeChunk      |  848 | Chunked source content + optional embedding, cascade-deleted with its source                 |
| User                  |  868 | Better Auth identity: profile, `role`, ban fields, `twoFactorEnabled`                        |
| Session               |  889 | Better Auth sessions (unique token, expiry, ip/user agent, user FK)                          |
| Account               |  905 | Credential password hash or Google linkage (provider account id, tokens)                     |
| Verification          |  925 | Short-lived verification values by identifier                                                |
| TwoFactor             |  937 | TOTP secret, backup codes, verification/lockout state per user                               |
| Passkey               |  952 | WebAuthn credential records per user (credential id, public key, counter, aaguid)            |

Enums (9): `MockType`, `SubjectId` (quant/reasoning/english/ga/computer),
`ImportSource`, `AiFeature`, `AiUsageStatus`, `AiRunStatus`,
`CloudFileSource`, `CloudFileExtraction`, `McpTokenScope`.

## Conventions and invariants

1. **Soft delete**: non-null `deletedAt` moves a row to Trash (15-day
   retention); normal reads filter `deletedAt: null`; cron purges expired.
2. **IST day boundaries**: plan/calendar/checkin semantics use Asia/Kolkata
   day keys (tested in node tests).
3. **Encryption at rest**: journal content and AI credentials are stored as
   ciphertext only (see security-model.md; the Phase 1 audit's "client-side
   encryption" wording is corrected: plaintext exists only transiently
   server-side, the keyring lives in env, never in the database).
4. **Idempotency**: `TodoMutation` (`@@unique([userId, key])` with payload
   hash) and `WorkspaceNotification` (`sourceKey`) make retries safe.
5. **Search**: trigram (GIN) indexes on attempt name/notes power
   `/api/search`.
6. **Migrations**: chronological, additive; `prisma migrate deploy` in CI
   against a disposable PostgreSQL proves every migration replays. The
   Better Auth migration creates its six tables and constraints without
   touching existing domain rows; `neon_auth` is never modified.

## Rewrite rules (binding for Phases 5–14)

- Additive, reversible migrations only; no destructive change without a
  separate authorization (ADR-2).
- New features add nullable fields or new tables; existing `userId`-scoped
  rows are never reinterpreted.
- Backup format v8 (with legacy 1–7 import) remains the recovery mechanism;
  `AiUsage` stays excluded from exports.
