---
title: Phase 14 — Release Preparation
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 14
last-updated: 2026-12-20
last-updated-in: 14b
related: [../architecture/implementation-roadmap.md]
---

# Phase 14 — Release Preparation

Migration rehearsal: **no migrations were added by the programme** (schema
unchanged since baseline `2032079`); `prisma migrate deploy` replay is
proven by CI on every push against a disposable PostgreSQL. Rollback =
redeploy previous `main` (no data-shape change to roll back). Backup
format v8 round-trip is test-covered.

Release-candidate state: `rewrite/project-rebuild` holds Phases 1–14:
quality gates green (Phase 13 table), 1,093 tests, build passing,
application behavior preserved (audit-only phases changed no product code
except additive: density axis + skip link + settings density control +
Stylelint/px tooling + ws removal).

**Release authorization (explicit, not assumed)**: merging
`rewrite/project-rebuild` → `main` and any push/deploy remains gated on
the user's explicit instruction. The branch is ready; nothing has been
pushed or deployed from this sandbox.
