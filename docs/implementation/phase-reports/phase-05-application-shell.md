---
title: Phase 05 — Application Shell
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 5
last-updated: 2026-12-20
last-updated-in: 5d
related: [../design-system/design-guidelines.md]
---

# Phase 05 — Application Shell

## 1. Executive Summary

Phase 5 verified the application shell (sidebar, header, mobile navigation,
command palette, AI drawer, page transitions) against the shell guarantees
and closed the one real gap: **TD-004 — a workspace skip-to-content link**.
The link is now the first focusable element of the framed surface
(`AppFrame`), visually hidden until focused, targeting the focusable
scrolling `main#main-content` landmark; styled entirely on workspace tokens
(`--z-overlay`, `--space-*`, `--radius-control`, `--type-base`,
`--elev-pop`, focus ring), density-aware via the token system. A new
contract test locks the pattern in (link present, target focusable, CSS
pattern correct). Shell invariants verified: sidebar/palette/AI drawer
survive route changes by design (WorkspaceChrome), mobile `svh` sizing,
fade-group overlays, breadcrumb back-transition types — all asserted by the
existing test suite, now 1,092 green.

## 2. Objectives

Add skip-to-content; verify shell guarantees (no page-level overflow,
unreachable actions, remount-lost state). **Met** — skip link added; shell
guarantees re-verified by the existing contract tests plus the new one.
Browser-level verification of focus order is queued for Phase 13 (sandbox
lacks Chromium; recorded honestly).

## 3. Implementation Summary

| Change                                                  | File                                          |
| ------------------------------------------------------- | --------------------------------------------- |
| Skip link as first focusable element                    | `src/features/workspace/client/app-shell.tsx` |
| `.workspace-skip` / `:focus` styles on workspace tokens | `src/app/globals.css`                         |
| Contract test (link, target, focusability, CSS pattern) | `tests/ui-quality-contract.test.ts`           |

## 4. Verification Evidence

| Check                   | Command                                                           | Result                                          |
| ----------------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| Types / Lint / CSS lint | typecheck, lint, lint:css                                         | Passed                                          |
| Tests                   | `npm test`                                                        | **1,092 pass / 0 fail** (+1 skip-link contract) |
| Build                   | `npm run build`                                                   | Passed                                          |
| Shell invariants        | existing `ui-quality-contract` tests (svh, overlays, transitions) | Passed                                          |

## 5. Technical Debt Delta

Resolved: **TD-004** (workspace skip link). No new debt.

## 6. Acceptance Criteria

- [x] Skip-to-content present, first focusable, targets focusable main
- [x] Styled on tokens (density/palette aware)
- [x] Contract test added; full suite green
- [x] Shell invariants re-verified
