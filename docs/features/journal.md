---
title: Journal
status: Active
phase-introduced: 10
last-updated: 2026-12-20
last-updated-in: 10b
related: [../architecture/security-model.md]
---

# Journal — Feature Documentation

The encrypted journal workspace (`/journal`): writer, overview, timeline,
insights, letters (capsules), collections, check-ins, templates, tags.

## Privacy model (verified by 49 tests + Phase 4 security audit)

- **Encryption at rest**: AES-256-GCM; per-record keys derived via
  HKDF-SHA256 (salt `ssc-insight:journal:v1`, info `[owner, purpose]`);
  AAD binds key id/owner/purpose/record identity (entry/capsule/
  collection/checkin). Envelope `v1.<keyId>.<iv>.<tag>.<ciphertext>`.
- Keyring lives in `JOURNAL_ENCRYPTION_KEYS` (env, ≤32 keys, active +
  rotation; older ids stay decryptable). **The database never sees
  plaintext.**
- Decryption failure → 503, data never modified. Missing keyring → journal
  unavailable, never unencrypted fallback.
- Backup exports preserve ciphertext; `AiUsage` (no prompts) excluded.

## Verified behaviors (49 tests: journal, journal-backup-v8,

journal-client-state, journal-markdown, journal-preview)

- Writer with unsaved-changes guard; markdown rendering; conflict review
  (versions capped at six, oldest-to-newest, regeneration preserves the
  current answer).
- Capsules: ciphertext + `opensOn` (time-locked), `openedAt`.
- Check-ins: one per (user, date) — mood/rating/energy/sleep/gratitude.
- Timeline pagination; client state machine; v8 backup round-trip.
- Rich text via `overtype` (load-bearing dependency — Phase 2 finding).

## Obligations

1. Plaintext exists only transiently server-side; never logged, never
   persisted unencrypted.
2. New record kinds adopt the same envelope + AAD binding pattern.
3. Key rotation adds keys to the ring; never removes while old data exists.
4. The writer's unsaved guard and version cap are contract, not detail.
