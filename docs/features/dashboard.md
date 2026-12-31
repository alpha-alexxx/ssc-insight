---
title: Dashboard
status: Active
phase-introduced: 7
last-updated: 2026-12-31
last-updated-in: 7b
related: [authentication.md, ../architecture/api-contracts.md]
---

# Dashboard — Feature Documentation

The daily workspace home: today's plan sections (study plan, Schedules,
personal tasks), week strip, recent attempts, outcome cards, and the AI
coach card.

## Data flow (verified)

- Server `page.tsx` authenticates (`requireUser()`), prefetches plan +
  schedules (`planCollectionKeys.current()`) + "all"-scope analytics + attempts
  into the TanStack Query cache via `prefetchInto`/`safely`, and renders the
  client shell inside `HydrationBoundary` — the dashboard paints with data, no
  client fetch waterfall.
- The client view reads only from the query cache; mutations elsewhere
  (logging an attempt, checking plan items) invalidate the feature keys and
  the dashboard re-renders from fresh queries.
- AI coach card: generate → `/api/ai/coach`; open chat → the shell's AI
  drawer (transcript survives navigation by design).

## Widgets and data sources

| Widget                                            | Source                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| Today's plan sections (plan work, revision queue) | study-plan queries (IST-day scoped)                              |
| Schedules panel                                   | plans collection query (prefetched); shared `PlanItemRow` rows   |
| Week strip                                        | `dayUnits` over all four calendar layers; `WeekStripSkeleton`    |
| Recent attempts panel                             | attempts list (truncated flag honored)                           |
| Outcome cards                                     | analytics (active exam/tier scope)                               |
| AI coach card                                     | AI feature (BYO key or deployment key; hidden when unconfigured) |

## States (verified)

- **Loading**: `aria-busy` on the view; per-widget `Skeleton` components;
  route-level `loading.tsx`.
- **Empty (first run)**: `EmptyScopeNotice` (mounted by the workspace
  layout) prompts enabling exam tiers — otherwise every scoped widget would
  show zeros with no way forward.
- **Empty (no attempts)**: recent-attempts panel shows its quiet empty
  reading (responsive-contract test: "one trend with quiet readings, never
  a band").
- **Error**: route `error.tsx` boundary; AI card surfaces its own warning
  alerts and keeps the rest usable.

## Real-data rules

- No synthetic/placeholder metrics anywhere on the dashboard (the landing
  page's demo data is the only synthetic surface, by design).
- Analytics are scoped to the active exam/tier (`ExamScopeProvider`).
- Dates are IST-day keys (Asia/Kolkata), consistent with plan/calendar.
- The Schedules panel reads `planItemEntriesForDate` and `PlanItemRow`;
  ticking writes only the schedule item, and Add row opens `PlanItemEditor`.
- The week band counts the same `dayUnits` as the calendar ring; the lead
  block's Assignments reading and the Next fallback stay plan-only.

## Obligations

1. New widgets read from the query cache (prefetched or invalidated) — no
   independent fetch waterfalls.
2. Every widget provides loading + empty + error presentation consistent
   with the patterns above.
3. Scope-awareness via `useExamScope` is mandatory for any metrics widget.
