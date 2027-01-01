---
title: Implementation Roadmap
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related:
  [
    target-architecture.md,
    feature-parity.md,
    ../implementation/phase-reports/phase-01-project-establishment.md,
  ]
---

# Implementation Roadmap (reconciled with the audited repository)

The programme's 14-phase roadmap was reconciled against the audit findings.
Because the existing application already implements most of the target
architecture, phases are re-scoped from "build" to "verify + complete +
extend". Dependencies are acyclic; branch names follow the programme's
branch hierarchy.

| Phase                                 | Branch                                        | Scope (reconciled)                                                                                                                                                                                                                                                                                                                                 | Depends on |
| ------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1 — Project Establishment & Audit     | `chore/project-establishment`                 | ✅ **Complete** (this document set)                                                                                                                                                                                                                                                                                                                | —          |
| 2 — Core Engineering Foundation       | `chore/engineering-foundation`                | Add Stylelint + px gate; pin vite; fix act() env; test-DB provisioning plan; CI workflow verification from clean checkout; document standards (promote `docs/planning/*` → `docs/development/*`)                                                                                                                                                   | 1          |
| 3 — Design System Foundation          | `feature/design-system`                       | Add hairline + type tokens + density axis (compact=no visual change, roomy=new); split `src/styles/` progressively; migrate journal/app px values onto tokens (landing last, documented exceptions); token-resolution tests across 72 combos; component registry; appearance verification                                                          | 2          |
| 4 — Shared Application Infrastructure | `feature/shared-infrastructure`               | Verify db/env/rate-limit/error infra with integration tests (DB-dependent tests blocked without service — recorded); document data model + API contracts + security model from audited code; confirm no new infrastructure is needed                                                                                                               | 2          |
| 5 — Application Shell                 | `feature/application-shell`                   | Add workspace skip-to-content (TD-004); verify sidebar/header/mobile nav/command palette against guarantees; shell regression tests                                                                                                                                                                                                                | 3, 4       |
| 6 — Authentication                    | `auth/better-auth`                            | ✅ **Complete** — Better Auth migration replaced managed Neon Auth (ADR-3 superseded; runbook `docs/auth-migration.md`): self-hosted email/password, passkey, TOTP + backup codes, email OTP, admin roles, sessions, sign-out cache clearing; disposable-PostgreSQL integration suite and real-auth browser journeys (`npm run test:browser:auth`) | 5          |
| 7 — Dashboard                         | `feature/dashboard`                           | Verify existing dashboard against real-data rules; widget/data-source documentation; loading/empty/error state audit                                                                                                                                                                                                                               | 6          |
| 8 — Task Management                   | `feature/task-management`                     | Verify CRUD/ownership/filters/trash journeys; move 4 inline-fetch sites into feature query hooks (TD-014); E2E task journeys                                                                                                                                                                                                                       | 7          |
| 9 — Study Plans & Calendar            | `feature/study-planner`, `feature/calendar`   | Verify date semantics (IST boundaries, month/leap-year); plan-row count fix (TD-011); scheduling E2E                                                                                                                                                                                                                                               | 8          |
| 10 — Journal                          | `feature/journal`                             | Verify encryption/privacy/save-recovery/conflict flows; privacy model documentation                                                                                                                                                                                                                                                                | 9          |
| 11 — Exam Tracker & Performance       | `feature/exam-tracker`, `feature/performance` | Document scoring formulas with independently calculated fixtures; verify compare/history/analytics; chart accessibility                                                                                                                                                                                                                            | 10         |
| 12 — Settings                         | `feature/settings`                            | Add density + appearance controls wired to Phase 3 tokens; verify preference persistence, security panel, backup import/export                                                                                                                                                                                                                     | 11         |
| 13 — Final QA                         | `test/final-quality-assurance`                | Full regression, a11y review, responsive matrix, performance measurement, security review, parity re-check; produce release-candidate report                                                                                                                                                                                                       | 12         |
| 14 — Release Preparation              | `chore/release-preparation`                   | Migration rehearsal (additive only), rollback plan, release-candidate verification, **explicit approval gate before any `main` integration**                                                                                                                                                                                                       | 13         |

## Risk register

| #    | Risk                                                                          | Probability | Impact | Mitigation                                                                                                                       | Phase   | Status    |
| ---- | ----------------------------------------------------------------------------- | ----------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- |
| R-01 | Beta auth dependency breaks on upgrade (`@neondatabase/auth` 0.7.0-beta)      | Medium      | High   | `@neondatabase/auth` removed in the Better Auth migration (TD-003 resolved); `better-auth` 1.7.32 pinned, watch its release line | 4–6, 14 | Closed    |
| R-02 | px→rem migration causes visual regressions in journal/landing                 | Medium      | Medium | Visual regression vs current screenshots; migrate workspace-first; baselined Stylelint exceptions shrink incrementally           | 3       | Open      |
| R-03 | Density axis token re-base breaks component geometry                          | Low         | Medium | Compact values chosen to equal today's shipped values (zero-diff landing); 72-combo token tests                                  | 3       | Open      |
| R-04 | No DB service in dev/CI sandbox → integration & browser suites unrunnable     | High        | Medium | docker-compose/CI services in Phase 2; blocked checks recorded honestly, never skipped silently                                  | 2       | Open      |
| R-05 | Scope creep from "rewrite" framing on an already-mature codebase              | Medium      | High   | ADR-1…R005 lock keep-decisions; parity matrix forbids silent removals; every change is evidence-based                            | all     | Mitigated |
| R-06 | AI features depend on external providers (BYO keys) — unverifiable in sandbox | High        | Low    | Existing 12-file AI test suite covers protocol/crypto/SSRF logic with fakes; live-provider checks recorded as blocked            | 11      | Open      |
| R-07 | Data migration risk at Phase 14                                               | Low         | High   | All migrations additive/reversible; backup format v8 preserved; migration rehearsal on isolated data; rollback plan              | 14      | Open      |
| R-08 | Dual naming (SSC Insight / Orbit Zone) confuses contributors                  | Low         | Low    | Naming decision recorded in design guidelines §7                                                                                 | 3       | Closed    |

## Approval checkpoints

- After Phase 1 (this phase): architecture approval.
- After each phase: phase report + merge to `rewrite/project-rebuild`.
- Phase 14: explicit release authorization before touching `main`.
