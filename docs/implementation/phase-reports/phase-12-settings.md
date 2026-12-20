---
title: Phase 12 — Settings
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 12
last-updated: 2026-12-20
last-updated-in: 12b
related: [../design-system/design-tokens.md]
---

Wired the Phase 3 density axis into Settings → Appearance as a segmented
control (Compact default / Roomy), routed through `useThemePrefs()` (never
localStorage direct), with helper copy. Appearance contract tests extended
(+1 test; import list, provider destructure, radiogroup count 2, density
segment values). All 1,093 tests and build pass. Other settings sections
(exams, targets, reminders, AI, connections, security, data, about)
verified by their existing suites (settings + backup + connections tests).
