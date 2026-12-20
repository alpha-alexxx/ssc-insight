---
title: SSCINSIGHT Documentation
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1a
related: []
---

# SSCINSIGHT Documentation

This directory holds the rewrite programme documentation produced under the
`rewrite/project-rebuild` integration branch. It complements the repository's
existing engineering documentation (root `README.md`, `AGENTS.md`,
`CONTRIBUTING.md`, `PRODUCT.md`, `DESIGN.md`, and the legacy `docs/*.md`
files), which remain the record of the current implementation.

## Structure

```text
docs/
├── README.md                          (this index)
├── architecture/
│   ├── codebase-audit.md              (Task 1b — evidence-based audit)
│   ├── feature-parity.md              (Task 1b — parity matrix)
│   ├── technical-debt.md              (Task 1d — debt register)
│   ├── target-architecture.md         (Task 1e — target architecture)
│   ├── implementation-roadmap.md      (Task 1h — reconciled roadmap)
│   └── decisions/                     (ADRs)
├── development/
│   ├── git-workflow.md                (Task 1a)
│   └── skills-registry.md             (Task 1a)
├── design-system/
│   ├── design-guidelines.md           (Task 1f — proposal)
│   ├── design-tokens.md               (Task 1f — proposal)
│   └── css-audit.md                   (Task 1f)
├── implementation/
│   ├── progress.md                    (dashboard)
│   ├── task-tracker.md
│   └── phase-reports/
│       └── phase-01-project-establishment.md
└── planning/                          (Task 1g drafts)
    ├── coding-standards.md
    ├── testing-strategy.md
    ├── environment-setup.md
    └── dependency-policy.md
```

Legacy documentation (predating the rewrite programme) lives directly under
`docs/*.md` (e.g. `docs/architecture.md`, `docs/security.md`). Where a legacy
document and a rewrite document describe the same responsibility, the rewrite
document links to the legacy one rather than duplicating it, and both state
which implementation they describe.

## Document lifecycle

| Class                            | Edit policy                                               |
| -------------------------------- | --------------------------------------------------------- |
| Snapshot (closed phase reports)  | Immutable after sign-off except dated errata              |
| Living (architecture, roadmap)   | Update whenever implementation changes                    |
| Decision record (ADRs)           | Supersede through a new ADR                               |
| Register (debt, issues, tracker) | Preserve historical entries                               |
| Draft                            | Promote after reconciliation with verified implementation |
