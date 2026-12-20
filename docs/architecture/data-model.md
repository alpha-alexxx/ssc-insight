---
title: Data Model
status: Active
phase-introduced: 4
last-updated: 2026-12-20
last-updated-in: 4b
related: [codebase-audit.md, api-contracts.md]
---

# Data Model — SSCINSIGHT

Engine: PostgreSQL (Neon), single schema `ssc_insight`, accessed exclusively
through Prisma 7.10 with a driver-adapter matrix (Neon serverless default,
`pg` for self-hosted dev). Client generated to `src/generated/prisma`,
consumed via the `server-only` singleton in `src/platform/db.ts`.
26 models, 8 enums, 28 migrations (all additive so far). **Correction to
the Phase 1 audit: 26 models, not 25** (grep-verified).

## Ownership model

There is no local `User` model. Identity is external (Neon Auth issues
opaque user ids); every data model carries `userId: String`, and ownership
is enforced by scoping every query in feature repositories
(`where: { …, userId }`), never by client-supplied ids
(`prisma/schema.prisma:419-422`). `PlanItem` and `CloudShare` denormalize
`userId` so reads can scope without a join.

## Model inventory

| Model                 | Line | Purpose                                                                                      |
| --------------------- | ---: | -------------------------------------------------------------------------------------------- |
| MockAttempt           |   60 | One mock-test attempt: scores, marking snapshot, rank/percentile, soft delete (15-day trash) |
| SubjectResult         |  101 | Per-subject scores (questions/correct/incorrect, qualifying flag); composite PK with attempt |
| CustomExam            |  125 | User-defined exam, tier patterns as JSON; soft delete                                        |
| TrackerSettings       |  149 | One row per user (`userId @id`): active exam/tier, targets envelope, preferences             |
| WorkspaceNotification |  168 | Durable outcomes only; idempotent via `(userId, sourceKey)`                                  |
| AiUsage               |  189 | AI audit/quota ledger per feature/day — **no prompts/responses; excluded from backups**      |
| AiCredential          |  218 | Per-user AI provider config; API key AES-256-GCM encrypted + 4-char hint                     |
| ErrorLog              |  252 | Error log deduped by SHA-256 fingerprint; resolved rows purged after 90 days                 |
| PlanTaskProgress      |  290 | Progress on the static 50-day plan, deterministic `taskKey`                                  |
| PlanDayProgress       |  311 | Per-plan-day checklists and notes                                                            |
| PersonalTask          |  328 | User tasks (title/due/category/priority/status, group FK, subtasks JSON, soft delete)        |
| TodoGroup             |  355 | Named task groups with drag order; unique per user                                           |
| TodoMutation          |  373 | Idempotency ledger for task mutations (payload hash + result)                                |
| StudyPlan             |  394 | User-authored/imported multi-day schedule                                                    |
| PlanItem              |  423 | One dated row of a StudyPlan (`startMinute` = minutes after IST midnight)                    |
| CloudFile             |  480 | S3 object index/quota/retention; dedupe per-owner sha256; soft delete                        |
| CloudShare            |  536 | One public read-only share per file (random token, optional expiry)                          |
| CloudFolder           |  564 | Virtual folder tree only — bucket keys stay flat                                             |
| CloudFileUploadIntent |  591 | Presigned large-upload ledger; reaped by storage-cleanup cron                                |
| ApiCheckDay           |  616 | Daily status-check aggregates per (owner, route, IST day)                                    |
| McpToken              |  659 | MCP bearer tokens: SHA-256 digest only, scope, revoke/expiry                                 |
| JournalEntry          |  682 | Encrypted journal entry per (user, collection, date)                                         |
| JournalQuestion       |  697 | Daily journal question assignment                                                            |
| JournalCapsule        |  711 | Time capsule: ciphertext + `opensOn`, `openedAt`                                             |
| JournalCollection     |  727 | Encrypted collection metadata                                                                |
| JournalCheckin        |  737 | Encrypted daily check-in, one per (user, date)                                               |

Enums (8): `MockType`, `SubjectId` (quant/reasoning/english/ga/computer),
`ImportSource`, `AiFeature`, `AiUsageStatus`, `CloudFileSource`,
`CloudFileExtraction`, `McpTokenScope`.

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
   against a disposable PostgreSQL proves every migration replays.

## Rewrite rules (binding for Phases 5–14)

- Additive, reversible migrations only; no destructive change without a
  separate authorization (ADR-2).
- New features add nullable fields or new tables; existing `userId`-scoped
  rows are never reinterpreted.
- Backup format v8 (with legacy 1–7 import) remains the recovery mechanism;
  `AiUsage` stays excluded from exports.
