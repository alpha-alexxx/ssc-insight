# Study planner and personal tasks

The built-in plan, personal tasks, custom schedules, and tracker attempts are separate record kinds.
They can share a calendar or control without sharing a store.
See [tracker and analytics](tracker-and-analytics.md) for attempt dates and scoring.

## Built-in plan

`src/features/study-plan/data/study-plan.json` is static source data, validated by `src/features/study-plan/schema.ts`.
The header and rows agree: `planned_tests_total` is 262 and the 50 daily targets contain exactly 262 task rows (asserted by `tests/study-plan.test.ts`). The historical 273-vs-262 discrepancy was an upstream data bug, since fixed — the earlier warning to "derive counts from rows, never the header" remains good practice and the schema still validates both against each other.
Completions must not rewrite this schedule or create duplicate schedule rows.

- `src/features/study-plan/plan.ts` is the server-only reader.
- `src/features/study-plan/view-model.ts` is the client-safe view and date layer.
- Reuse `planProgressStats`, `nextRecommendedAction`, `upcomingMocks`, `nextMockDay`, `monthGridDays`, `stepPlanDate`, and `revisionQueue`.
- `src/features/study-plan/progress.ts` merges source rows with progress and owns mutations.
- `PlanTaskProgress` uses deterministic `d{day}:{taskIndex}` keys. `PlanDayProgress` uses the plan day number.
- `GET /api/plan` returns the merged view. `POST /api/plan/progress` validates task, checklist, revision, or notes writes.
- Plan scores, wrong counts, and skipped counts remain distinct from tracker `MockAttempt` results.
- Revision completion is manual. A logged attempt never completes or moves scheduled work.

`usePlanData` reads the merged plan; todo queries use the TanStack cache, not a separate Map cache.
The dashboard keeps today's assignments separate from the selected personal-task date and the calendar selection.
Its overdue preview excludes the selected personal date.
The dashboard day stepper stays inside the plan window; from an outside date (today after the plan ends), stepping back enters on the window's last day and stepping forward from before the window enters on its first day.
The day workspace and dashboard compose **Today's plan** from all three planner stores: the built-in study plan, the visitor's own schedule rows, and personal tasks.
A schedule row is read through `planItemEntriesForDate` in `calendar-entries.ts` and rendered with the shared `PlanItemRow` from `src/features/plans/client/plan-item-row.tsx`, so it keeps the calendar's dashed rule and time gutter.
Ticking a schedule row writes only that row's schedule item; no surface moves work between stores.

## Day and week workspaces

- `/plan` redirects to today's IST `/plan/<date>`.
- `/plan/[date]` renders route-private code under `_plan/`.
- `/plan/week/[date]` renders the seven-day schedule under `_plan-week/`.
- Next.js already decodes the pathname. A second `decodeURIComponent` can throw on a stray percent sign.

The day view composes its masthead, work tree, habits/revision, notes, logged attempts, and context cards.
The work tree holds three ruled blocks in order — the built-in **Study plan**, the visitor's **Schedules**, and personal **Tasks** — and the masthead's work figure counts all three.
`day/work-blocks.tsx` builds the plan and task nodes; `day/schedule-block.tsx` owns the Schedules block; `day/work-tree.tsx` renders the Hyperblur branched-menu adaptation.
Keep connector motion reduced-motion aware, roving `tabIndex`, `aria-checked`, and the role's `aria-selected` state.
Plan assignments expose completion and revision passes; personal tasks expose status and subtasks.

Reuse `dayWorkItems`, `subtaskCounts`, and `subtaskWrite` in the view model.
A subtask write must include the parent's `status`.
Without it, `completionState()` can reduce an in-progress task to `todo`.
The shared masonry grid serves context cards and variable-height attempt cards.

## Unified calendar

`src/features/study-plan/calendar-entries.ts` is the single derived calendar index.
`CALENDAR_LAYERS` is `plan`, `plans`, `tasks`, and `mocks`.

| Layer   | Source                                | Distinction                   |
| ------- | ------------------------------------- | ----------------------------- |
| `plan`  | Built-in tasks and day-level revision | Tinted rows and a solid rule. |
| `plans` | User-owned schedule rows              | Dashed rule and time gutter.  |
| `tasks` | Dated personal tasks                  | Outline and status dot.       |
| `mocks` | Attempts by IST `completedAt`         | Neutral result row and score. |

- `buildCalendarIndex` creates date-keyed, sorted entries once. Surfaces must not scan all attempts for each day.
- Revisions use each day's `revisionTasks`, never the today-relative `revisionQueue`.
- Undated personal tasks stay outside the date index. Any calendar date remains addressable; there is no plan-window clamp.
- `dayUnits` includes subtask-weighted personal units, built-in tasks, revisions, and one unit per custom schedule row.
- `heatmapValues` combines completed units and logged mocks. Every surface reads these shared derivations.
- The dashboard week band runs `dayUnits(entriesFor(index, date, CALENDAR_LAYERS))` over an index built from all four layers, so each cell reconciles with the calendar ring; the lead block's **Assignments** reading stays built-in-plan-only.
- `nextScheduleToday(plans, today, nowMinute)` picks the earliest unfinished timed schedule row for today whose end has not passed; the dashboard lead prefers it for its Next line.
- Custom rows sort after built-in tasks and before revisions, with timed rows first.
- Layer selection mirrors to the URL. Four toggles can fold to two columns below 420 px of toolbar width.

Month and week are the supported calendar modes. Retired day/agenda URL values parse as absent.
The plain DOM order is summary, year heatmap, toolbar, then calendar; do not use CSS order to change it.
The week view uses read-only blocks and an IST now marker, not drag, resize, or implicit creation.

Every day selection opens the same day ledger in `day-drawer.tsx`.
The desktop sheet opens on the right; phones use a bottom sheet.
The ledger supplies the header and full-width body rather than a nested card.
Close the day drawer before opening another editor. Do not nest overlays.
The task editor uses the shared composed dialog and keeps actions outside its body scroller.

## Personal tasks

`/my-tasks` renders the full personal workspace; `PersonalTodos` is the dashboard composition.
Its calendar is todo-only. The built-in plan payload stays on the plan and unified calendar surfaces.

- Preserve groups, subtasks, legacy undated tasks, and the separate Trash route.
- `GET /api/todos/calendar` counts an inclusive maximum of 42 days, excludes Trash, and scopes the verified owner.
- Pagination of the task list must not reduce calendar counts.
- Existing task status writes send `status`, not a boolean derived from it.
- Completing a parent completes its subtasks; reopening a parent clears their ticks.
- Completing all subtasks completes the parent; reopening one reopens the parent.
- `effectiveStatus()` derives overdue. Completed tasks never become overdue.
- Use shared status metadata and semantic tokens rather than a second status-color map.
- The list API rejects a Trash view. Recover deleted tasks from `/trash` only.

Reuse `safeHttpUrlCore` in `view-model.ts` and the server schema wrappers for strict HTTP(S) links.
Empty links normalize to null. External links use `target="_blank"` and `rel="noopener noreferrer nofollow"`.
Show the destination host; never open a resource automatically.
A task can carry a resource name of up to 120 characters. Older backups without it remain valid.

The task editor keeps title, date, priority, and group above Notes, Subtasks, and Resources.
Existing tasks also expose status. Keep Cancel and Save; there is no Save & add another action.
Use the same editor from My Tasks and the calendar.

## Custom schedules

User-facing copy calls these rows **Schedules** and a row **row**, not plan, which denotes the built-in study plan.
The full title **Custom schedules** stays on the `/plans` page and its navigation child.
Routes, models, and cache keys retain their `plans` names.
The navigation row is a compact child of Study calendar when expanded and an icon when folded.

`StudyPlan` and `PlanItem` store user-authored or imported schedules.
A row has a date, optional minutes after IST midnight, duration, kind, subject, URL, notes, and completion.
Kinds are `mock`, `sectional`, `topic`, `revision`, `practice`, `class`, and `other`.
`source` is `manual` or `import`; keep the original `sourceLabel`.

- `src/features/plans/model.ts` owns `comparePlanItems`, `planSummary`, `planRangeFromItems`, `resolveDraftDate`, `partitionNewItems`, and `PLAN_LIMITS`.
- `schema.ts` owns write validation and reuses the shared safe URL policy.
- `store.ts` scopes owner and `deletedAt: null`, enforces 10 plans / 500 rows, and returns uniform missing/foreign 404s. Row updates and deletes require the parent plan to be live (`plan: { deletedAt: null }`), so a stale client cannot write to a soft-deleted plan's rows.
- Row deletes surface failure through a toast in every caller (the shared editor and the `/plans` inline delete button) instead of an unhandled rejection.
- Start and end dates derive from rows in the same write transaction. Users do not enter a second date range.
- `documents-core.ts` owns pure sniffing, HTML rows, text normalization, and base64 helpers.
- `documents.ts` uses `unpdf`, `mammoth`, and `read-excel-file` for PDF, DOCX, and XLSX; CSV/JSON/TXT use UTF-8.
- Keep those parser packages in `serverExternalPackages`. Scanned PDFs and legacy DOC/XLS fail with an actionable message.

`templates.ts` builds the schedule template as JSON, CSV and XLSX plus a paste-ready AI prompt for a chosen format; `/plans` and the import dialog offer a JSON/CSV/XLSX radio picker and a **Copy AI prompt** button (no file downloads).
The JSON template groups plans under `days[].items[]` — one item per plan, a day's `date`/`dayNumber` inherited by its items — because a day usually holds several plans; CSV/XLSX stay flat with the date repeated per row.
`template-import.ts` reads a filled template locally (nested or legacy flat JSON, CSV or XLSX text from `documents.ts`, header synonyms included) and hands it to the same `normalisePlanDraft` the AI answer uses; anything not template-shaped returns null.
`POST /api/ai/plan-import` tries the local template reader first and answers `parsedBy: "template"` with no model call, rate limit or AI quota; other documents fall through to the AI reader (`parsedBy: "ai"`). Files carrying JSON are accepted for the `schedule` upload source.
The import dialog's Cancel (or closing it) while reading aborts the request: the route aborts the provider, settles as aborted, and bills only a first answer that had already completed. Retrying the same file reuses its staged upload instead of uploading a second copy, and a 404 from a swept staging row drops the cached id. A quota refusal while reserving usage, like an unconfigured provider, rate limit or provider failure, marks the staged file `failed`; the status never stays `pending`.

`/plans` manages schedules with a ruled overview band (`PlansOverview`), a hairline schedule list where each row opens into its dated rows under day headings (`plan-detail.tsx`), shared `MetricBand variant="ruled"` readings, and confirmed deletion.
Shared row/import editors and the shared `PlanItemRow` live under the plans feature's `client/` surface because the calendar, `/plan/<date>` and the dashboard also use them.
Key each dialog by its parent identity; do not reset form state from an effect.
`usePlansData` and both server pages use the same `plans` query factory.

## Reviewed imports and AI proposals

`POST /api/ai/plan-import` reads a document and returns a normalized `PlanDraft`.
It uses the shared AI configuration, rate class, usage ledger, and 110-second route deadline inside a 120-second route.
Generation never creates the schedule.

- Explicit dates win. Otherwise `resolveDraftDate` maps a printed day number from the user's chosen start date.
- Do not ask the model to calculate calendar dates.
- Unreadable dates, times, and links become null plus issues, not guesses.
- A blocked row cannot be added until the user fixes or excludes it.
- Explicit Add calls `/api/plans`; append calls `/api/plans/[id]/items` and skips existing `(date, title)` rows.
- Unconfigured AI displays the true state. Do not simulate a successful parse.
- A repair-pass failure charges only the first answer's actual usage (`chargedForAiFailure` with `AiError.partialTokens`), never the full reservation for a call that was never made.

Todo assistance can propose creation and changes to personal tasks only.
The user reviews before/after values and explicitly applies selected changes.
Ownership, versions, and idempotency protect apply and retry.
Mock extraction hands a reviewed draft to the normal mock form; it never saves an attempt itself.
See [AI](ai.md) for the composer, proposal, and privacy contracts.

## Verification

Use `tests/study-plan.test.ts` for deterministic plan identities, day derivations, and status preservation.
Use `tests/calendar-entries.test.ts` for the shared four-layer index and activity math.
Use `tests/plan-templates.test.ts` for template JSON/CSV/XLSX round-trips and local template parsing.
Use [backup and recovery](backup-and-recovery.md) for schedule/task merge rules.
For visible changes, check keyboard actions, date changes, all four layers, phone drawers, and both color modes in the app.
