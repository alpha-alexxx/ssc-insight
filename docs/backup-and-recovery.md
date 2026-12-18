# Backup and recovery

`src/features/backup/backup-plan.ts` is the browser-safe format and import-planning layer.
`src/platform/repository.ts` owns database export/import.
See [journal](journal.md) for encrypted letter envelopes and [data and storage](data-and-storage.md) for object cleanup.

## Format and privacy

The current format is `ssc-insight-backup`, version 8, as declared by `BACKUP_FORMAT_VERSION`.
It contains export time, summary, settings, custom exams, planner work, attempts, and warnings.
Journal content is optional and separately selected.

- Settings include exam/tier scope, enabled tiers, targets, and preferences.
- The planner block includes plan task/day progress, named groups, personal tasks, and custom schedules with dated rows.
- Format 8 journal data includes collections, collection/date entries, shared daily check-ins, and opaque letter envelopes.
- Ordinary opted-in journal fields are readable JSON. Letters remain encrypted and need retained deployment keys.
- Exclude email, owner IDs, auth credentials, AI credentials, AI usage, cloud files, and device-local conversations.
- Export only live records. Trash is not a backup source.
- A backup transfers data into the signed-in destination, not a login identity or ownership relation.

## Legacy imports

Keep formats 1–7 readable. Do not invent absent features when an older file lacks them.

| Version | Compatibility rule                                                              |
| ------- | ------------------------------------------------------------------------------- |
| 1       | Top-level `schemaVersion: 1`, attempts only, without settings or planner.       |
| 2       | One `targetScore` maps to `cgl:tier2`.                                          |
| 3       | Exam-level scope.                                                               |
| 4       | Tier-level scope and legacy `examTargets`, pinned to frozen primary tiers.      |
| 5       | Planner work without custom schedules.                                          |
| 6       | Adds custom schedules and dated rows.                                           |
| 7       | Adds the legacy daily-journal model; migrate it through `migrateLegacyJournal`. |
| 8       | Current collections, entries, check-ins, and independent letter identities.     |

A newer unknown version fails with an update-the-app message.
CSV is export-only; never import it as a backup.
Reuse the schemas and planners in `backup.ts`, not a second parser in a component.

## Preview and commit

1. Parse and validate the file against the transport and schema limits.
2. Preview the destination changes, conflicts, settings choice, and journal choice.
3. Compute the SHA-256 fingerprint over incoming and destination state plus all choices that affect the import.
4. Commit only when the fingerprint still matches. A stale preview returns 409.

Merge skips exact content duplicates, reports coarse-key conflicts, and preserves current work.
Replace hard-deletes current live mock attempts, then imports the deduplicated file.
It leaves existing Trash and planner/journal work intact.

Replace needs all three safeguards:

- a client safety JSON download;
- explicit confirmation naming the signed-in account;
- server `confirmReplace: true`.

This is the deliberate exception to normal soft deletion. Never weaken it for a planner-only or journal-only import.
Those imports can remain actionable without implying mock replacement is harmless.
Writes are transactional and chunked. Generate new IDs and bookkeeping times; preserve attempt date and source.
Apply scope/targets only when `applyTarget` is selected.
The body cap is 4 MB; the attempt schema cap is 10,000. These are separate limits, not an equivalent count.
An opted-in journal export must remain importable within that cap.

## Non-destructive planner and journal merge

Planner restore always merges, including tracker Replace:

- Completed flags never regress to false.
- Scores, percentiles, and notes fill only when absent.
- Checklist and revision IDs union.
- Personal tasks matched on `(title, dueDate)` remain unchanged.
- Custom schedules match on `(title, startDate)` and rows on `(date, title)`.
- Existing schedule completion stays complete; notes and links fill only when absent.

Journal import has its own opt-in, separate from export opt-in.
Match current collection/date and letter identities; preserve existing rows, including trashed identities.
Authenticate letter envelopes, then re-encrypt for the destination owner.
Do not trust plaintext release metadata or let Replace erase journal records.
Old letter envelopes retain their original authenticated binding.

To move accounts, export in the old account, sign out, sign in to the destination, then preview and import.
Do not add owner reassignment, provider-table writes, scheduled backups, or automatic cross-account transfer.

## Trash policy

`src/features/recovery/retention.ts` supplies client-safe policy, kinds, types, and retention calculations.
`src/features/recovery/trash-service.ts` supplies the owner-scoped service.
The seven kinds are `attempt`, `task`, `exam`, `group`, `file`, `journal`, and `capsule`.
`/trash` is the shared recovery surface. My Tasks and the dashboard do not host separate Trash lists.

- Deletion sets `deletedAt`. Do not add a `TrashEntry` table or duplicate retention state.
- Expiry derives from `deletedAt + TRASH_RETENTION_MS`, not a stored database expiry or an IST day boundary.
- Reuse `TRASH_RETENTION_DAYS` everywhere. Its current value is 15 days; components must not restate it.
- Bulk operations use the shared cap, currently 200.
- Live reads filter `deletedAt: null`.
- Restore and purge predicates include `deletedAt: { not: null }` and verified ownership.
- Delete/restore/purge cannot affect a record in the wrong state; use uniform missing/foreign behavior.
- `listTrash` hides expired rows; `restoreTrash` rejects expired rows with 409 before any scheduler runs.
- A cleanup schedule reclaims storage. A missed run does not extend the restore window.

`attemptWhere()` in `attempt-persistence.ts` covers analytics, history, compare, calendar, and plan matching.
The ESLint Prisma-access boundary protects it; reviewed search code applies the same live predicate independently.
The exam-delete attempt count deliberately sees trashed attempts and documents that exception inline.

## Lossless exam and group restore

Deleting a custom exam moves active scope to a live tier but keeps enabled-tier reservations and targets.
`PUT /api/settings` must tolerate keys for trashed exams even though the live catalog cannot resolve them.
Run `pruneTargetsForExam` only at permanent purge.
Keep a structure default while any surviving tier still has that paper.

Exam and group names remain unique across live and trashed rows.
A create/rename collision returns a specific 409 that names Trash, not a raw Prisma error.
Task groups preserve membership while trashed; tasks can appear ungrouped until restoration.
Import can restore a matching trashed exam/group instead of duplicate it.
`clampImportedDeletedAt` prevents old files from introducing already-expired recoverable rows.

`CustomExam.id` is PostgreSQL UUID while other recoverable IDs use text.
Raw `UNION ALL` queries must cast IDs to text, including `"id"::text` for exams.
Otherwise PostgreSQL returns type mismatch 42804, which can appear as a generic dependency failure.
Do not infer physical column types from Prisma `String` alone.

## Cleanup and content boundaries

`GET /api/cron/trash-cleanup` needs bearer `CRON_SECRET` and fails closed when unset.
Keep cron classification and maintenance bypass declarations consistent.
Drain expired records in bounded batches with per-kind failure isolation.
The original Trash migration must precede code that reads `deletedAt`; old code after rollback can expose trashed rows.

Cloud-file cleanup must remove bytes as well as index rows.
Use the storage-aware path, not a row-only purge that strands objects.
Folder restoration matches subtree and deletion timestamp so independently trashed files do not reappear.
Journal/capsule Trash details stay generic and never decrypt future content for a preview.
Restoring a journal entry changes its version; question history remains intact.

## Verification

- `tests/backup.test.ts`: version compatibility, summaries, fingerprints, duplicates, conflicts, ownership stripping, and limits.
- Journal backup tests cover collection/date identities, opt-ins, envelope authentication, and old formats.
- Trash tests cover live/trashed predicates, retention edges, restore, purge, names, and exam target preservation.
- Integration scripts need disposable cookies and an expiring QA branch, never production accounts.
- `scripts/verify-backup-transfer.mjs` additionally needs `ALLOW_DESTRUCTIVE_REPLACE=1`.
- Check a stale preview, merge conflict, planner-only import, journal-only import, and gated Replace before changing the flow.
