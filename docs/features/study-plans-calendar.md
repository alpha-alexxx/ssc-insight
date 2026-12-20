---
title: Study Plans and Calendar
status: Active
phase-introduced: 9
last-updated: 2026-12-20
last-updated-in: 9d
related: [tasks.md, dashboard.md]
---

# Study Plans and Calendar — Feature Documentation

## Built-in 50-day plan (`/plan/[date]`, `/plan/week/[date]`)

- Source: `src/features/study-plan/data/study-plan.json` — static, schema-
  validated (v2.0.0), RBE-derived. **Verified Phase 9: header and rows
  agree at 262 tests across 50 daily targets** (TD-011 closed — the
  273-vs-262 discrepancy was fixed upstream; the legacy doc's stale warning
  is corrected; the schema keeps validating both against each other).
- Date semantics: IST day keys (Asia/Kolkata); `/plan` redirects to the
  current IST date; `not-found` for invalid dates. Day/week boundaries are
  tested (`tests/study-plan.test.ts`, `ist-dates` coverage inside suites).
- Progress: `PlanTaskProgress` (deterministic `d{day}:{taskIndex}` keys) +
  `PlanDayProgress`; completions never rewrite the source schedule or
  duplicate rows.
- Reuse-first: `planProgressStats`, `nextRecommendedAction`,
  `upcomingMocks`, `nextMockDay`, `monthGridDays`, `revisionQueue`.

## Custom schedules (`/plans`)

- `StudyPlan` + `PlanItem` (dates are IST strings; `startMinute` 0–1439).
- Create dialog; AI document import returns a **read-only draft** the user
  reviews and saves (never auto-written).

## Unified calendar (`/calendar`)

- Layers: built-in plan, personal tasks, mock attempts — separate record
  kinds sharing one view, never one store.
- Month grid, week view, year heatmap, day drawer/ledger, layer toggles,
  period navigation, event dialog, personal-task drawer.
- URL-driven state (`tests/calendar-url.test.ts`); month/leap-year and IST
  boundaries tested (`tests/calendar-entries.test.ts`).

## Verified by (Phase 9)

65 tests: study-plan (19), calendar-entries, calendar-url,
plan-attempt-match. Plus MCP calendar/plan tools coverage in the MCP
suites (IST day boundaries explicitly tested there).

## Obligations

1. Date math goes through the IST helpers; never construct dates with
   local-time methods.
2. Plan completions write only progress tables.
3. AI plan import stays read-only until the user confirms.
4. Calendar layers stay separate record kinds.
