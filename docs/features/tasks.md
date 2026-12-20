---
title: Tasks (Personal Task Workspace)
status: Active
phase-introduced: 8
last-updated: 2026-12-20
last-updated-in: 8c
related: [dashboard.md, ../architecture/api-contracts.md]
---

# Tasks — Feature Documentation

The personal task workspace (`/my-tasks`): KPI strip, Kanban board, day
list, calendar rail, quick add, bulk actions, groups (rosters), and the AI
todo composer.

## Data flow (verified)

- All server state flows through feature query hooks
  (`src/features/tasks/queries.ts`): `todoStatsQueryOptions`,
  `todoGroupsQueryOptions`, todo list infinite query, per-task mutations
  with key invalidation. `my-tasks-view.tsx` uses `useQuery`/
  `useInfiniteQuery` exclusively — **zero raw `fetch()` calls** (verified
  by Phase 8 audit; the TD-014 register entry was based on stale filenames
  and is closed as invalid).
- `TodoMutation` idempotency ledger makes retries safe (`/api/todos/apply`
  with payload hash).
- Groups: drag-order persistence via `/api/todos/groups`; AI suggestions
  are user-confirmed before apply (never auto-written).

## Journeys (verified by 42 tests: todos, personal-tasks, ai-todos)

- CRUD + status changes, subtasks, due dates, categories, priorities.
- Kanban drag between statuses; day list; calendar rail.
- Quick add bar + command palette quick add (handoff nonce).
- Bulk scope delete with undo window.
- Group CRUD + reorder; per-group color.
- Trash: soft delete → `/trash` restore/purge (15-day retention).
- AI composer: generate suggestions → review → apply (confirmed).

## Obligations

1. Task mutations go through feature query hooks with invalidation; no
   direct API calls from view components.
2. AI-suggested tasks are never applied without explicit user
   confirmation.
3. Trash journeys keep the restore/purge contract.
