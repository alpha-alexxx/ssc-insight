# Tracker and analytics

Read [the engineering playbook](engineering-playbook.md) for shared module rules.
Read [the design system](../DESIGN.md) before chart or layout changes.

## Sources and record ownership

- `src/platform/domain.ts` defines subjects, attempts, validation, and score calculations.
- `src/platform/exam-pattern.ts` defines client-safe pattern types, `patternMaxScore`, and `structureSignature`.
- `src/platform/exams.ts` holds the catalog. Keep the catalog on the server.
- `src/platform/mock-entry.ts` owns the new-entry conversion contract.
- `src/platform/repository.ts` owns attempt reads and backup persistence. The saved-attempt command in `src/features/attempts/server.ts` owns creation, replacement, and soft deletion. Its Prisma adapter applies the same owner and live-record predicates as `attemptWhere()` in `src/platform/attempt-persistence.ts`.
- `src/platform/analytics.ts` derives analytics; `src/features/analytics.ts` shares reads between pages and API handlers.

`MockAttempt` stores the attempt type, `completedAt`, overrides, rank, participants, percentile, notes, source, and verified owner.
`SubjectResult` belongs to its parent attempt and is unique on `(attemptId, subjectId)`.
`TrackerSettings` stores the account's exam/tier scope, enabled tiers, targets, and reminder preferences.
New accounts start empty. Do not add a database seed.

## Exam catalog and snapshots

Seven built-in exams exist: CGL, CHSL, MTS, CPO, GD Constable, Stenographer, and Selection Post.
Users can also create custom exams with their own tiers.

- Copy pattern figures from the official notice recorded in `source`: cycle, notice, URL, and retrieval date.
- When an official pattern changes, update `CATALOG_VERSION`.
- Saved attempts retain their marking and per-subject counts. Catalog changes must not rewrite attempt history.
- DEST, typing, dictation, PST/PET, DME, and DV are qualifying, unscored `ExamStage` metadata. They are not attempt tiers.
- `slotFidelity: "approximate"` identifies papers that do not fit the five canonical subject slots.
  Examples include CGL Statistics and Finance & Economics papers.

## Scoring and validation

The canonical subjects are `quant`, `reasoning`, `english`, `ga`, and `computer`.
Counts and maxima come from the selected tier, not global constants.
For example, CGL Tier 2 has 30/30/45/25 merit questions and 20 qualifying Computer questions, with 390 merit marks.

- A subject mock has exactly one subject and custom question counts.
- Tiers with sections define their own pairings. CGL and CHSL Tier 2 pair Quant + Reasoning and English + GA.
- `SectionId` covers `section1` through `section4`. Qualifying Computer Section III never enters merit sectional analytics.
- `subjectStats()` and `totals()` derive scores, accuracy, percentages, skipped counts, and time.
- Scores use the attempt's `marking.correct` and `marking.incorrect` snapshot. Do not persist derived values.
- Preserve legacy `scoreOverride` and `overallTimeSeconds` behavior.
- Reuse `attemptSchemaFor(pattern)` for writes and imports. Do not create a second layout validator.
- `/add` keeps its `useSearchParams` consumer inside Suspense. Planner actions can supply date, name, and a validated `returnTo`.
- The normal form, `MockFormV2`, owns reviewed browser entry saves. AI extraction returns a draft, not a saved attempt.

## Three independent target systems

`src/platform/target-settings.ts` owns these systems:

| System         | Meaning                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `percentiles`  | One reported goal percentile per exam. Never derive it from marks or describe it as selection probability. |
| `tierDefaults` | Marks defaults keyed by `structureSignature()`. Only an identical paper and maximum can inherit a default. |
| `tierTargets`  | Per-tier overrides keyed `examId:tierId`. A missing key means inherit. Explicit `null` means clear.        |

Precedence is override, including explicit `null`, then structure default, then none.
The structure signature covers merit subject/question counts, qualifying flags, and marking.
The shared 200-mark CGL Tier 1, CHSL Tier 1, and Selection Post papers intentionally share a signature.

The target migration pins old `examTargets` values to their frozen primary tiers.
Values above corrected ceilings remain stored and carry `outOfRange`; do not clamp or discard them on read.
Validate new target writes, not stored values on read.

The server resolves `TargetReference`: marks, maximum, percentage, tier label, and `comparable`.
Only draw a target against the same tier's scale.
A combined view with different maxima is incomparable and must not show one target line.
Settings receives resolved targets and ceilings from the server; the editor must not calculate a second maximum.

## Analytical scopes

Dashboard tabs select projections, not saved-record filters.

| Scope       | Point identity                                                                      |
| ----------- | ----------------------------------------------------------------------------------- |
| `full`      | One saved full mock.                                                                |
| `subject`   | One `(attemptId, subjectId)` from full, sectional, or standalone subject mocks.     |
| `sectional` | One explicit sectional, or each of the two merit sections derived from a full mock. |
| `all`       | One saved parent attempt, compared by percentage.                                   |

- Never union the subject and section projections into `all`. Each saved parent counts once.
- An explicit sectional yields one section point. Do not derive a duplicate.
- A full CGL/CHSL Tier 2 mock yields two merit section points, never qualifying Section III.
- Derived sections sum child results. They do not inherit a parent's score override, rank, percentile, or overall time.
- Show all populated subject or section series together. Missing values remain `null`, not zero.
- `whereYouStand` is global across mock types. Scope tabs do not change it; platform, date, and search constraints still apply.
- `AnswerStack` preserves genuine saved-percentile provenance. Do not copy parent percentiles to slices or derived sections.
- Outcome-ring centers show score percentage: marks divided by maximum, not percentile.
- Aggregate cards have no single attempt date. `AttemptRecordCard` shows dates for actual saved attempts.
- Charts use one percentage axis. Keep raw marks in tooltips and accessible View data tables; do not add dual axes.

`/api/analytics?view=full|subject|sectional|all` ignores parent `type` and `subject` filters.
An explicit tier filter selects the target's paper. History and Compare use persisted-record filters separately.

## Filters, refresh, and performance views

`filtersSchema` in `domain.ts` and `src/platform/filters-url.ts` share the filter vocabulary.
Platform, subject and tier are multi-value arrays (`platform`, `subject`, `tierIn`); `typeNot`, `subjectNot`, `platformNot` and `tierNot` carry "is not" chip exclusions. Values within an include filter match with OR; each exclude removes matching records.
A legacy single `tier` still parses and still scopes the switcher views. When a tier chip sets `tierIn` or `tierNot`, `read-attempts.ts` suppresses the active-tier default so the reader's tier choice is not silently narrowed.
Accept scalar, CSV, repeated keys, or arrays; deduplicate values and normalize `all` or empty to absent.
Keep database `attemptWhere` and in-memory `filterAttempts` behavior equal.
Subject multi-check controls belong to History and Compare, not analytical projections.
History's filter band is the shared Hairline `FilterBar` through the pure `filter-bar-adapter.ts`; its `range` field renders the shared `DateRangePicker` and emits a `between` chip over `from`/`to` IST day keys.

Serialize multi-values in sorted CSV order. Query-key serializers must use the same order.
Platform values are free text; a literal comma cannot represent one platform in the CSV form. Tier ids are safe slugs and join raw like subjects.
`history.replaceState` mirrors filters without an RSC navigation. Back changes routes, not filter history.
Compare mirrors at most four selected IDs through `?ids=`.
See [routing](routing.md) for route-specific exclusions and safe return links.

- Analytics starts immediately, then debounces text changes by 350 ms.
- `keepPreviousData` retains the last view during a new fetch.
- `refresh()` invalidates analytics and the unfiltered attempt list, not the whole query cache.
- Keep chart-heavy components memoized and their callbacks/derived props stable.
- Use one headline strip. Do not repeat its metrics in the performance preview.
- `src/platform/performance-metrics.ts` is the shared derivation for measured findings and the dashboard preview.
- `/performance` prefetches analytics and scoped attempts. Its SVG panels use measured trend, radial, distribution, and deep-dive data.
- Dashboard Recharts code stays separate from the `/performance` SVG panels.
- Target gaps and lines respect `TargetReference.comparable`.
- A focused AI Insight recomputes the selected finding on the server. Never trust a client-supplied figure.

## Dates

| Date      | Source and use                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Scheduled | Static plan or schedule date.                                                                                    |
| Attempt   | User-entered `MockAttempt.completedAt`, at IST midnight; filters, ordering, trends, and calendar results use it. |
| Recorded  | `createdAt`; show it only as Logged in attempt details.                                                          |

Logging an attempt never creates, moves, or completes a built-in plan assignment.
Use `shortDate`, `longDate`, `istDateKey`, `istTimeLabel`, `isIsoDate`, and `mockTypeLabel` from `src/platform/format.ts`.
Use `isoWeekdayName` and `isoWeekdayShort` from `src/features/study-plan/view-model.ts` for weekday labels.
Do not construct date formatters inside components. Invalid dates display a neutral dash.
The dashboard clock schedules its next update at the minute boundary.

## Verification

- `tests/domain.test.ts` and `tests/mock-entry.test.ts`: scoring, dates, layouts, overrides, and entry conversion.
- `tests/subject-performance.test.ts`: projections, no double counting, radar, percentile provenance, target comparison, and attempt-date order.
- `tests/attempt-persistence.test.ts`, `tests/ownership.test.ts`, and `tests/api.test.ts`: persistence, owner isolation, and response boundaries.
- Use disposable QA accounts for authenticated integration scripts. Never use production accounts.
