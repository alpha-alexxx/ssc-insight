---
title: Feature Parity Matrix
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [codebase-audit.md, implementation-roadmap.md]
---

# Feature Parity Matrix

Baseline revision: `main` @ `2032079`. Every user-facing feature discovered
in the audit is inventoried below. Migration decisions:
**Preserve** (retain verified behavior) · **Improve** (retain functionality,
improve implementation/UX) · **Replace** (documented successor) ·
**Retire** (explicit approval required) · **Unknown** (investigate first).

The governing rule: nothing working is removed because it is absent from the
roadmap. The audit found the existing feature set to be _larger_ than the
programme's proposed roadmap (e.g. cloud storage, error log, status monitor,
MCP endpoint, public shares, backup export/import) — all are Preserve.

## Workspace features

| Feature               | Existing route      | Current behavior                                                                                                                                                                                         | Data dependencies                                               | Rewrite destination | Decision                                     | Verification                                                                   |
| --------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------- | -------------------------------------------- | ------------------------------------------------------------------------------ |
| Dashboard overview    | `/dashboard`        | Today's plan sections, week strip, outcome cards, AI coach card; server-prefetched                                                                                                                       | Plan progress, analytics, attempts (cache)                      | `/dashboard`        | **Preserve**                                 | Existing tests + Phase 7 review                                                |
| Log a mock (wizard)   | `/add`              | 4-step wizard (details → subject results → extras → review), duplicate detection, edit mode `?id=`, AI extract from screenshot                                                                           | `MockAttempt`, `SubjectResult`, AI extract                      | `/add`              | **Preserve**                                 | `tests/browser/mock-attempts.spec.ts` (blocked in sandbox; re-run in Phase 13) |
| Mock history          | `/history`          | Server-paged list, search, URL-driven filters                                                                                                                                                            | `MockAttempt` + trigram indexes                                 | `/history`          | **Preserve**                                 | Existing node tests                                                            |
| Compare attempts      | `/compare`          | Picker + comparison ledger of up to 4 attempts (`?ids=`), shared-link four-column view                                                                                                                   | `MockAttempt`, `SubjectResult`                                  | `/compare`          | **Preserve**                                 | Phase 11 review                                                                |
| Performance analytics | `/performance`      | Score metrics, trend, radar, distribution, breakdown, subject deep-dive, findings; URL scope                                                                                                             | `MockAttempt`, analytics service                                | `/performance`      | **Preserve** (verify formulas Phase 11)      | Phase 11 calculation fixtures                                                  |
| Personal tasks        | `/my-tasks`         | Kanban board, day list, calendar rail, quick add, bulk actions, groups/rosters + reorder, AI todo composer with confirm-apply                                                                            | `PersonalTask`, `TodoGroup`, `TodoMutation` (idempotency)       | `/my-tasks`         | **Preserve**                                 | Existing tests + Phase 8                                                       |
| Custom schedules      | `/plans`            | List, create dialog, AI document import → draft                                                                                                                                                          | `StudyPlan`, `PlanItem`                                         | `/plans`            | **Preserve**                                 | Phase 9                                                                        |
| Daily plan view       | `/plan/[date]`      | Masthead, context cards, work tree/blocks, attempts band, result editor, filters; `not-found` for bad dates                                                                                              | `PlanTaskProgress`, `PlanDayProgress`, static 50-day plan JSON  | `/plan/[date]`      | **Preserve**                                 | Phase 9 date-boundary tests                                                    |
| Week plan view        | `/plan/week/[date]` | Seven-day schedule around a date                                                                                                                                                                         | Same as daily                                                   | `/plan/week/[date]` | **Preserve**                                 | Phase 9                                                                        |
| Unified calendar      | `/calendar`         | Month grid, week view, year heatmap, day drawer/ledger, layer toggles (plan/personal/attempts), event dialog                                                                                             | Plan + todos + attempts                                         | `/calendar`         | **Preserve**                                 | Phase 9                                                                        |
| Journal               | `/journal`          | Writer, overview, timeline, insights, encrypted letters (capsules), collections, check-ins (mood/rating/energy/sleep/gratitude), templates, tags, conflict review, unsaved guard; client-side encryption | `JournalEntry/Question/Capsule/Collection/Checkin` (ciphertext) | `/journal`          | **Preserve**                                 | `tests/browser/journal-daily.spec.ts` + Phase 10                               |
| Settings              | `/settings`         | 9 sections: exams, targets, reminders, appearance, AI, connections (MCP tokens), security (password/2FA), data (backup export/import), about                                                             | `TrackerSettings`, `CustomExam`, `AiCredential`, `McpToken`     | `/settings`         | **Preserve** (Phase 12 adds density control) | Phase 12                                                                       |
| Trash & recovery      | `/trash`            | Filter toolbar, detail sheet, restore/purge/empty; 15-day retention                                                                                                                                      | `deletedAt` soft-delete fields                                  | `/trash`            | **Preserve**                                 | Existing recovery tests                                                        |
| Cloud storage         | `/storage`          | S3/B2 file manager: folders, filters, upload dock (presign→PUT→complete), move/delete, share links, quota/status                                                                                         | `CloudFile/Folder/Share/UploadIntent`                           | `/storage`          | **Preserve**                                 | Phase 4 storage tests                                                          |
| API status monitor    | `/status`           | History bars, live "Check now" sweep (30s cache)                                                                                                                                                         | `ApiCheckDay`                                                   | `/status`           | **Preserve**                                 | Existing status tests                                                          |
| Error log             | `/error-log`        | Grouped-by-fingerprint table, filters, stats, detail dialog, resolve                                                                                                                                     | `ErrorLog`                                                      | `/error-log`        | **Preserve**                                 | Existing diagnostics tests                                                     |
| AI coach chat         | `/ask`              | Full-page chat, NDJSON streaming, tool panels, action blocks, mock handoff; transcript survives navigation                                                                                               | `AiUsage` ledger, BYO-key providers                             | `/ask`              | **Preserve**                                 | Existing AI test suite (12 files)                                              |
| Command palette (⌘K)  | shell               | Search pill in header, palette over all destinations                                                                                                                                                     | navigation registry                                             | shell               | **Preserve**                                 | Phase 5                                                                        |
| Quick add             | shell               | Quick-add bar + handoff nonce                                                                                                                                                                            | `PersonalTask`                                                  | shell               | **Preserve**                                 | Phase 8                                                                        |

## Public and auth features

| Feature             | Existing route      | Current behavior                                                              | Data dependencies                        | Rewrite destination | Decision                                             | Verification              |
| ------------------- | ------------------- | ----------------------------------------------------------------------------- | ---------------------------------------- | ------------------- | ---------------------------------------------------- | ------------------------- |
| Landing page        | `/`                 | Orbit Zone marketing: fibre story, 9 chapters, interactive demo, five moons   | None (static/synthetic)                  | `/`                 | **Preserve** (px migration candidate, see css-audit) | Phase 3 visual regression |
| Sign in             | `/sign-in`          | Google, email+password, one-time emailed code, TOTP 2FA, passkey              | Better Auth (`User`/`Session`/`Account`) | `/sign-in`          | **Preserve**                                         | Phase 6 (complete)        |
| Sign up             | `/sign-up`          | Email+password registration; session issued immediately, no verification gate | Better Auth tables                       | `/sign-up`          | **Preserve**                                         | Phase 6 (complete)        |
| Forgot password     | `/forgot-password`  | Recovery via emailed 6-digit reset code                                       | Better Auth + Resend OTP                 | `/forgot-password`  | **Preserve**                                         | Phase 6 (complete)        |
| Public share viewer | `/s/[token]`        | Signed-URL file preview with expiry                                           | `CloudShare`                             | `/s/[token]`        | **Preserve**                                         | Phase 4                   |
| Custom 404          | `_errors/not-found` | Dog-artwork not-found view                                                    | None                                     | 404                 | **Preserve**                                         | —                         |
| Maintenance page    | `/maintenance`      | Static maintenance notice                                                     | None                                     | `/maintenance`      | **Preserve**                                         | —                         |

## Platform/API features (not user-visible pages but must survive)

| Feature                              | Current behavior                                                                                        | Decision     | Verification                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------- |
| Uniform API envelope (`defineRoute`) | 82/83 routes: origin check, session, rate limit (L1+L2), error normalization, request-id, Server-Timing | **Preserve** | Existing contract tests             |
| Auth handler (`/api/auth/[...all]`)  | Local Better Auth GET/POST (`toNextJsHandler`), same-origin `readBody` guard, private no-store          | **Preserve** | Phase 6 (complete) + auth suites    |
| MCP endpoint (`/api/mcp`)            | Stateless JSON-RPC, personal bearer tokens (SHA-256 digests), scoped read/write tools                   | **Preserve** | Existing MCP tests                  |
| Backup export/import (format v8)     | Privacy-excluding export; legacy formats 1–7 import                                                     | **Preserve** | Existing backup tests               |
| Cron jobs (3)                        | trash-cleanup, storage-cleanup, error-log-cleanup; bearer secret, fail-closed                           | **Preserve** | Existing cron tests                 |
| Rate limiting                        | Per-identity L1 memory + L2 Upstash, read/write buckets                                                 | **Preserve** | Existing rate-limit tests (4 files) |
| Search                               | `/api/search` with trigram indexes                                                                      | **Preserve** | Existing search tests               |
| AI BYO-key subsystem                 | 8 providers × 4 protocols, AES-256-GCM credential storage, SSRF checks, quotas, fail-closed             | **Preserve** | Existing AI tests (12 files)        |
| Health endpoint                      | `/api/health`                                                                                           | **Preserve** | —                                   |
| JSON 404 catch-all                   | `/api/[...path]` returns error envelope, not HTML                                                       | **Preserve** | —                                   |

## Gaps the rewrite adds (not parity — new requirements from the programme spec)

1. **Density system** (`data-density="compact|roomy"`) — no current equivalent.
2. **Settings→density/appearance controls** wired to the new density axis.
3. **Workspace skip-to-content link** (landing has one; workspace shell does not).
4. **Stylelint unit enforcement** (px prohibition) — no CSS linting today.
5. Any feature the spec's roadmap assumed but the product does not have
   (e.g. the spec's "exam tracker" naming maps to the existing `/add` +
   `/history` + tracker settings; no separate feature is implied).
