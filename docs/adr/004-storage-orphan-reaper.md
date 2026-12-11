# ADR 004 — Persisted presign intents for orphan reaping

**Status:** Accepted (2026-12-10 revamp, Phase 10)

## Context

Large uploads (4–100 MiB) use a 3-step presigned flow: `POST /api/files/presign` mints an S3 PUT
URL, the browser PUTs bytes, `POST /api/files/complete` claims the row. If the client abandons the
flow after the PUT, an object exists in the bucket with **no DB row** — and the existing
`sweepDueFiles` cron walks DB rows only, so nothing ever deletes it. Bounded (quota pre-check, 100
MiB cap) but a slow leak of orphaned objects and cost.

## Decision

Persist the presign intent at mint time: a row carrying the server-minted `objectKey`, the owning
`userId`, `expiresAt` (presign TTL), and the state (`pending` / `completed` / `abandoned`).
`complete` flips it to `completed`. The storage-cleanup cron extends to reap `pending` intents whose
TTL has passed: delete the object (idempotent — 404 = success), then the intent row. The existing
`CloudFile` insert path stays unchanged; the intent ledger is a side table, not a state machine on
the file index.

## Consequences

- Orphaned presigned objects are reaped within one cron cycle (daily) without bucket listing or new
  credentials.
- Small additional write per large upload (one insert) — negligible vs the object PUT.
- The reaper is idempotent and object-first/row-second, matching the existing sweep discipline.

## Implementation notes (as landed, Phase 10)

- **State is derived, not a column**: `CloudFileUploadIntent.completedAt` null ⇔ pending, set ⇔
  claimed. `abandoned` is the reaper's conclusion, not a stored state. Two states instead of three,
  and no enum to keep consistent with the routes.
- **Grace window: 24h past URL expiry** (`INTENT_GRACE_MS`). A slow-but-live upload is never reaped;
  the reaper only takes what is a full day past any possible claim.
- **Claimed-row interlock**: before deleting an object the reaper checks whether a `CloudFile` row
  now owns the key. `complete` marks its intent best-effort _after_ inserting the file row, so a
  completed upload with a pending intent is healed (marked completed), never deleted. This makes
  the mint → claim → reap sequence safe without a distributed lock.
- **Mint refuses without the ledger row**: `presign` inserts the intent _before_ returning the URL,
  so a database too sick to write one row hands out nothing that could leak.
- Decisions are pure and unit-tested (`intents-core.ts`, `tests/storage-intents.test.ts`); the
  database/bucket walking (`intents.ts`) follows the same server-only, idempotent shape as the
  file sweep (`sweep.ts`).
